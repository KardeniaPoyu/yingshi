using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Xml;
using System.Xml.Linq;
using Windows.Globalization;
using Windows.Foundation;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

namespace Yingshi {
    internal sealed class Vault {
        public readonly string root, inbox;
        readonly string path; readonly object io=new object();
        public Vault(string folder) {
            root=folder; inbox=Path.Combine(root,"投递箱"); Directory.CreateDirectory(root);
            path=Path.Combine(root,"events.dat");
        }
        public string Load() {
            lock(io) {
                if(!File.Exists(path)) return "";
                var raw=File.ReadAllBytes(path);
                return Encoding.UTF8.GetString(ProtectedData.Unprotect(raw,null,DataProtectionScope.CurrentUser));
            }
        }
        public void Save(string json) {
            if(string.IsNullOrWhiteSpace(json)||json.Length>12500000)
                throw new InvalidOperationException("记录过大，请导出备份并清理部分消息后重试。");
            lock(io) {
                byte[] encrypted=ProtectedData.Protect(Encoding.UTF8.GetBytes(json),null,DataProtectionScope.CurrentUser);
                string temp=path+".new";
                try{
                    using(var f=new FileStream(temp,FileMode.Create,FileAccess.Write,FileShare.None)) {
                        f.Write(encrypted,0,encrypted.Length);f.Flush(true);
                    }
                    if(File.Exists(path)) File.Replace(temp,path,null); else File.Move(temp,path);
                } finally {if(File.Exists(temp))File.Delete(temp);}
            }
        }
    }

    internal static class Input {
        public const int FileLimit=10*1024*1024;
        public static readonly string[] Formats={".txt",".md",".csv",".srt",".log",".docx",".png",".jpg",".jpeg",".bmp",".webp"};
        public static bool Accepts(string path) => Formats.Contains(Path.GetExtension(path).ToLowerInvariant());
        public static string OcrLanguage() {
            try{
                var langs=OcrEngine.AvailableRecognizerLanguages;
                var zh=langs.FirstOrDefault(x=>x.LanguageTag.StartsWith("zh",StringComparison.OrdinalIgnoreCase));
                return (zh??langs.FirstOrDefault())?.LanguageTag??"";
            }catch{return "";}
        }
        static async Task<T> ReadOperation<T>(IAsyncOperation<T> op) {
            try {
                while(op.Status==AsyncStatus.Started) await Task.Delay(7).ConfigureAwait(false);
                return op.GetResults();
            } finally {op.Close();}
        }
        static async Task<string> Image(byte[] data) {
            var lang=OcrLanguage();
            if(lang.Length==0)throw new NotSupportedException("当前 Windows 未安装 OCR 语言包。可在系统语言设置里添加中文的光学字符识别功能。");
            var engine=OcrEngine.TryCreateFromLanguage(new Language(lang));
            if(engine==null)throw new NotSupportedException("本机无法启动文字识别。请检查 Windows 语言包。");
            using(var stream=new InMemoryRandomAccessStream()){
                using(var writer=new DataWriter(stream)) {
                    writer.WriteBytes(data);await ReadOperation<uint>(writer.StoreAsync());await ReadOperation(writer.FlushAsync());writer.DetachStream();
                }
                stream.Seek(0);
                var decoder=await ReadOperation(BitmapDecoder.CreateAsync(stream));
                if((ulong)decoder.PixelWidth*decoder.PixelHeight>42000000)throw new InvalidDataException("图片尺寸过大，请先裁切到消息区域。");
                uint longer=Math.Max(decoder.PixelHeight,decoder.PixelWidth);
                if(longer==0)throw new InvalidDataException("图像为空。");
                double factor=Math.Min(longer<1250?1.6:1.0,Math.Min((double)OcrEngine.MaxImageDimension,3800)/longer);
                var transform=new BitmapTransform {
                    ScaledWidth=Math.Max(1,(uint)(decoder.PixelWidth*factor)),ScaledHeight=Math.Max(1,(uint)(decoder.PixelHeight*factor)),
                    InterpolationMode=BitmapInterpolationMode.Fant
                };
                using(var bitmap=await ReadOperation(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Premultiplied,transform,ExifOrientationMode.RespectExifOrientation,ColorManagementMode.DoNotColorManage))){
                    var result=await ReadOperation(engine.RecognizeAsync(bitmap));
                    var lines=result.Lines.Select(l=>Regex.Replace(l.Text,@"(?<=[\u3000-\u9fff，。！？])\s+(?=[\u3000-\u9fff，。！？])",""));
                    string text=string.Join("\n",lines);
                    if(string.IsNullOrWhiteSpace(text))throw new InvalidDataException("没有识别到文字，请换一张更清晰的截图。");
                    return text;
                }
            }
        }
        static string Document(byte[] bytes) {
            using(var zip=new ZipArchive(new MemoryStream(bytes),ZipArchiveMode.Read)) {
                var main=zip.GetEntry("word/document.xml");
                if(main==null||main.Length>8*1024*1024)throw new InvalidDataException("无法读取此 Word 文档，请改用纯文本。");
                using(var stream=main.Open())
                using(var reader=XmlReader.Create(stream,new XmlReaderSettings{ DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=8*1024*1024L })){
                    XNamespace w="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
                    var doc=XDocument.Load(reader,LoadOptions.None);
                    return string.Join("\n",doc.Descendants(w+"p").Select(p=>string.Concat(p.Descendants(w+"t").Select(t=>t.Value))));
                }
            }
        }
        static string Plain(byte[] data) {
            if(data.Length>1 && ((data[0]==255&&data[1]==254)||(data[0]==254&&data[1]==255))) {
                using(var reader=new StreamReader(new MemoryStream(data),true))return reader.ReadToEnd();
            }
            if(data.Any(b=>b==0))throw new InvalidDataException("没有找到可读文本，请换一个文件。");
            try{return new UTF8Encoding(false,true).GetString(data).TrimStart('\ufeff');}
            catch(DecoderFallbackException){return Encoding.GetEncoding(54936).GetString(data);}
        }
        public static async Task<string> Extract(string name,byte[] bytes){
            if(!Accepts(name))throw new InvalidDataException("支持文字、Word 文档和常见图片，请换一个文件。");
            if(bytes.Length>FileLimit)throw new InvalidDataException("请使用 10 MB 以内的文件。");
            string result;
            switch(Path.GetExtension(name).ToLowerInvariant()){
                case ".docx":result=Document(bytes);break;
                case ".png":case ".jpg":case ".jpeg":case ".bmp":case ".webp":result=await Image(bytes);break;
                default:result=Plain(bytes);break;
            }
            result=result.Replace("\r\n","\n").Replace('\r','\n').Trim();
            if(result.Length==0)throw new InvalidDataException("文件里没有可分析的文字。");
            if(result.Length>14000)throw new InvalidDataException("单次最多 14,000 字，请摘取相关段落再试。");
            return result;
        }
    }
}
