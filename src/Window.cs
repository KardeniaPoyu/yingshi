using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Yingshi {
    internal sealed class Rpc {
        public int id {get;set;}
        public string cmd {get;set;}
        public string text {get;set;}
        public string data {get;set;}
        public string name {get;set;}
        public Cue[] rules {get;set;}
        public bool inbox {get;set;}
        public bool tray {get;set;}
        public bool hotkey {get;set;}
        public bool notify {get;set;}
        public bool confirmed {get;set;}
    }
    internal sealed class Window : Form {
        const string Home="https://yingshi.invalid/";
        const int HotKey=4151;
        [DllImport("user32.dll",SetLastError=true)]static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint key);
        [DllImport("user32.dll",SetLastError=true)]static extern bool UnregisterHotKey(IntPtr h,int id);
        readonly string[] args;
        readonly Vault vault;
        readonly WebView2 web=new WebView2();
        readonly NotifyIcon tray=new NotifyIcon();
        readonly SemaphoreSlim modelLock=new SemaphoreSlim(1,1);
        readonly SemaphoreSlim saveLock=new SemaphoreSlim(1,1);
        readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=40000000,RecursionLimit=80};
        readonly Dictionary<string,int> waiting=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
        readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer{ Interval=15000 };
        Task<Models> models;
        FileSystemWatcher watcher;
        bool hotkey,trayOn,notify,closing,ready,final,forced,alive=true;
        int seq;
        FormWindowState lastState=FormWindowState.Normal;
        static string Base=> AppDomain.CurrentDomain.BaseDirectory;
        static Stream Resource(string name) => Assembly.GetExecutingAssembly().GetManifestResourceStream(name)??throw new FileNotFoundException("缺少程序资源 "+name);
        public Window(string root,string[] cmd) {
            args=cmd;vault=new Vault(Path.GetFullPath(root));
            Text="应时  ·  本地事件提醒";
            Font=new Font("Microsoft YaHei UI",9);
            BackColor=Color.FromArgb(250,250,246);
            AutoScaleMode=AutoScaleMode.None;
            using(var icon=Resource("app.ico")) Icon=new Icon(icon,64,64);
            float zoom; using(var g=CreateGraphics())zoom=g.DpiX/96;
            var area=Screen.FromControl(this).WorkingArea;
            MinimumSize=new Size(Math.Min((int)(800*zoom),area.Width),Math.Min((int)(570*zoom),area.Height));
            Size=new Size(Math.Min((int)(1216*zoom),area.Width-16),Math.Min((int)(838*zoom),area.Height-14));
            StartPosition=FormStartPosition.Manual;Location=new Point(area.Left+(area.Width-Width)/2,area.Top+(area.Height-Height)/2);
#if QA
            ShowInTaskbar=false; Opacity=0; StartPosition=FormStartPosition.Manual;
            MinimumSize=new Size(450,460);
            ClientSize=new Size((int)(1180*zoom),(int)(778*zoom)); Location=new Point(-12000,50);
#endif
            web.Dock=DockStyle.Fill;web.DefaultBackgroundColor=BackColor;
            web.AllowExternalDrop=true;
            Controls.Add(web);
            tray.Text="应时 · 本地事件提醒";tray.Icon=Icon;
            tray.DoubleClick+=(s,e)=>Reveal();tray.BalloonTipClicked+=(s,e)=>Reveal();
            var menu=new ContextMenuStrip();
            menu.Items.Add("打开应时",null,(s,e)=>Reveal());
            menu.Items.Add("带入剪贴板内容",null,async(s,e)=>await BringIn());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("退出",null,(s,e)=>{forced=true;Close();});tray.ContextMenuStrip=menu;
            Shown+=async(s,e)=>await Start();
            Resize+=(s,e)=>{if(WindowState!=FormWindowState.Minimized)lastState=WindowState;};
            FormClosing+=ClosingApp;
            FormClosed+=(s,e)=>{
                alive=false; timer.Stop();timer.Dispose();if(hotkey)UnregisterHotKey(Handle,HotKey);
                watcher?.Dispose();tray.Visible=false;tray.Dispose();web.Dispose();
                if(models!=null&&models.Status==TaskStatus.RanToCompletion&&modelLock.Wait(0))models.Result.Dispose();
            };
            timer.Tick+=(s,e)=>{if(ready&&!closing)Send(new {evt="clock"});};
        }
        protected override void WndProc(ref Message msg){
            if(msg.Msg==0x312&&msg.WParam.ToInt32()==HotKey){if(hotkey){var t=BringIn();}return;}
            base.WndProc(ref msg);
        }
        public void Reveal(){
            if(!Visible)Show();
            if(WindowState==FormWindowState.Minimized)WindowState=lastState;
            Activate();BringToFront();web.Focus();if(ready)Send(new{evt="clock"});
        }
        void ClosingApp(object sender,FormClosingEventArgs e) {
            if(final||e.CloseReason==CloseReason.WindowsShutDown||!ready)return;
            if(trayOn&&!forced&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();return;}
            e.Cancel=true;
            if(closing)return;
            closing=true;Send(new{evt="closing"});
            var guard=new System.Windows.Forms.Timer{Interval=8000};
            guard.Tick+=(s,ev)=>{
                guard.Stop();guard.Dispose();if(!alive||!closing)return;
                if(MessageBox.Show("还有记录没有写入完成。现在退出可能丢失最后的修改。仍要退出吗？","应时",MessageBoxButtons.YesNo)==DialogResult.Yes){final=true;Close();}
                else{closing=forced=false;Reveal();}
            };guard.Start();
        }
        async Task Start() {
            try{
                models=Task.Run(()=>new Models(Path.Combine(Base,"models")));
                var options=new CoreWebView2EnvironmentOptions("--disable-background-networking --no-first-run --disable-sync --disable-background-timer-throttling");
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(vault.root,"WebView"),options);
                await web.EnsureCoreWebView2Async(env);
                var w=web.CoreWebView2;
                var st=w.Settings;
                st.AreDefaultContextMenusEnabled=false;st.AreDevToolsEnabled=false;
                st.IsZoomControlEnabled=false;st.AreHostObjectsAllowed=false;st.IsStatusBarEnabled=false;
                st.IsPasswordAutosaveEnabled=false;st.IsGeneralAutofillEnabled=false;
                st.AreBrowserAcceleratorKeysEnabled=false;
                w.NavigationStarting+=(s,e)=>{if(e.Uri!=Home||ready)e.Cancel=true;};
                w.NewWindowRequested+=(s,e)=>e.Handled=true;
                w.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
                w.DownloadStarting+=(s,e)=>e.Cancel=true;
                w.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
                w.WebResourceRequested+=(s,e)=>{
                    string name="",mime="";
                    var uri=e.Request.Uri;
                    if(uri==Home){name="index.html";mime="text/html; charset=utf-8";}
                    else if(uri==Home+"app.css"){name="app.css";mime="text/css; charset=utf-8";}
                    else if(uri==Home+"app.js"){name="app.js";mime="text/javascript; charset=utf-8";}
                    
                    else if(uri==Home+"icons.js"){name="icons.js";mime="text/javascript; charset=utf-8";}
                    else if(uri==Home+"logic.js"){name="logic.js";mime="text/javascript; charset=utf-8";}
                    else if(uri==Home+"lake.webp"){name="lake.webp";mime="image/webp";}
                    if(name!=""&&e.Request.Method=="GET") {
                        using(var r=Resource(name)) {
                            var ms=new MemoryStream();r.CopyTo(ms);ms.Position=0;
                            e.Response=env.CreateWebResourceResponse(ms,200,"OK","Content-Type: "+mime+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
                        }
                    } else e.Response=env.CreateWebResourceResponse(null,403,"Forbidden","");
                };
                w.WebMessageReceived+=OnMessage;
                w.ProcessFailed+=(s,e)=>{if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited){ready=false;w.Navigate(Home);}};
                w.Navigate(Home);
#if QA
                await CheckWindow();
#endif
            }catch(Exception e){Program.Report(e);final=true;Close();}
        }
        void Send(object data) {
            if(alive&&web.CoreWebView2!=null) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(data));
        }
        async void OnMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
            if(e.Source!=Home||!alive)return;
            Rpc r=null;
            try{
                r=json.Deserialize<Rpc>(e.WebMessageAsJson);
                if(r==null||r.id<=0)return;
                var value=await Dispatch(r);
                if(alive) Send(new{reply=r.id,ok=true,value});
            }catch(Exception err){
                string errText=err.GetBaseException().Message;
                if(!(err is InvalidDataException||err is ArgumentException||err is InvalidOperationException||err is NotSupportedException)) {
                    if(r?.cmd=="save")errText="写入本机失败，请检查剩余磁盘空间。";
                    else if(r?.cmd=="load")errText="无法读取本机数据，请使用原 Windows 账户打开。已有数据没有被覆盖。";
                    else if(r?.cmd=="extract"||r?.cmd=="clipboard")errText="文件或图片读取失败，请换一份清晰的截图或文字。";
                    else errText="操作没有完成。"+errText;
                }
#if QA
                File.AppendAllText(Path.Combine(Base,"..","qa","startup.log"),DateTime.Now+" "+err+"\r\n");
#endif
                if(alive)Send(new {reply=r?.id??0,ok=false,error=errText});
            }
        }
        async Task<object> Dispatch(Rpc r) {
            switch(r.cmd) {
                case "load":
                    var stored=await Task.Run(vault.Load);
                    return new {state=stored,ocr=Input.OcrLanguage(),inboxPath=vault.inbox,version="1.0.0"};
                case "ready":
                    await models;ready=true;timer.Start(); return true;
                case "save":
                    if(!ready)throw new InvalidOperationException("尚未完成初始化。");
                    await saveLock.WaitAsync();
                    try{await Task.Run(()=>vault.Save(r.text));return true;}finally{saveLock.Release();}
                case "clearCache":
                    await modelLock.WaitAsync();try{(await models).ClearCache();return true;}finally{modelLock.Release();}
                case "analyze":
                    if((r.rules?.Length??0)>250)throw new InvalidDataException("一次最多匹配 250 条等待中的提醒。");
                    await modelLock.WaitAsync();
                    try{
                        var m=await models;
                        return await Task.Run(()=>new Matcher(m).Evaluate(r.text,r.rules??Array.Empty<Cue>()));
                    }finally{modelLock.Release();}
                case "extract":
                    if((r.data?.Length??0)>14100000)throw new InvalidDataException("单个文件上限 10 MB。");
                    return await Task.Run(async()=>await Input.Extract(r.name,Convert.FromBase64String(r.data)));
                case "clipboard":return await ReadClipboard();
                case "copy":
                    if(string.IsNullOrWhiteSpace(r.text))return false;
                    Clipboard.SetText(r.text);return true;
                case "settings":
                    if(r.hotkey!=hotkey) {
                        if(hotkey){UnregisterHotKey(Handle,HotKey);hotkey=false;}
                        else hotkey=RegisterHotKey(Handle,HotKey,0x4003,(uint)Keys.Y);
                    }
                    trayOn=r.tray;notify=r.notify;
                    tray.Visible=trayOn||notify||r.inbox||hotkey;
                    Watch(r.inbox);
                    return new{hotkey,inbox=watcher!=null};
                case "folder":
                    CheckInbox();
                    Process.Start(new ProcessStartInfo{FileName=vault.inbox,UseShellExecute=true});return true;
                case "alert":
                    if(notify&&(!Visible||WindowState==FormWindowState.Minimized||!ContainsFocus)){
                        tray.Visible=true;
                        tray.ShowBalloonTip(6000,"应时",r.confirmed?"有新的待办，请打开应时查看。":"有一条消息需要你确认。",ToolTipIcon.Info);
                    }
                    return true;
                case "backup":
                    if(!ready||string.IsNullOrEmpty(r.text))return false;
                    using(var dialog=new SaveFileDialog {Title="导出可读备份，请妥善保存",Filter="应时备份 (*.json)|*.json",DefaultExt="json",FileName="应时备份-"+DateTime.Now.ToString("yyyyMMdd-HHmm")+".json",AddExtension=true,OverwritePrompt=true}) {
                        if(dialog.ShowDialog(this)!=DialogResult.OK)return false;
                        if(!dialog.FileName.EndsWith(".json",StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("请使用 .json 扩展名。");
                        File.WriteAllText(dialog.FileName,r.text,new UTF8Encoding(false));return true;
                    }
                case "bye":
                    if(closing) {final=true;BeginInvoke((Action)Close);}
                    return true;
                case "cancelBye":closing=forced=false;Reveal();return true;
                case "quit":forced=true;BeginInvoke((Action)Close);return true;
                default:throw new InvalidOperationException("未知操作。");
            }
        }
        async Task<object> ReadClipboard(){
            if(Clipboard.ContainsImage()){
                using(var image=Clipboard.GetImage())
                using(var stream=new MemoryStream()){
                    if(image==null)throw new InvalidDataException("无法读取这张图片。");
                    image.Save(stream,System.Drawing.Imaging.ImageFormat.Png);
                    var bytes=stream.ToArray();
                    var text=await Task.Run(()=>Input.Extract("截图.png",bytes));
                    return new{text,name="剪贴板截图"};
                }
            }
            if(Clipboard.ContainsText()){
                string text=Clipboard.GetText().Trim();
                if(text.Length>14000)throw new InvalidDataException("一次最多 14,000 字，请缩短后再试。");
                if(text.Length>0)return new{text,name="剪贴板"};
            }
            throw new InvalidDataException("剪贴板里还没有文字或图片。");
        }
        async Task BringIn(){
            Reveal();
            if(!ready)return;
            try{Send(new{evt="capture",value=await ReadClipboard()});}
            catch(Exception e){Send(new {evt="notice",message=e is InvalidDataException?e.Message:"剪贴板暂时不可用。"});}
        }
        void CheckInbox() {
            var info=Directory.CreateDirectory(vault.inbox);
            if((info.Attributes&FileAttributes.ReparsePoint)!=0) throw new InvalidDataException("投递箱不能设为链接目录。");
        }
        void Watch(bool on) {
            if(!on){watcher?.Dispose();watcher=null;waiting.Clear();return;}
            if(watcher!=null)return;
            CheckInbox();
            var w=new FileSystemWatcher(vault.inbox);
            w.IncludeSubdirectories=false;w.NotifyFilter=NotifyFilters.FileName;
            w.SynchronizingObject=this;
            w.Created+=(s,e)=>NewFile(w,e.FullPath);w.Renamed+=(s,e)=>NewFile(w,e.FullPath);
            w.Error+=(s,e)=>{if(watcher==w){Watch(false);Send(new{evt="inboxError",message="投递箱已暂停，请在设置里重新开启。"});}};
            watcher=w;w.EnableRaisingEvents=true;
        }
        async void NewFile(FileSystemWatcher sender,string path) {
            if(!ready||sender!=watcher||!Input.Accepts(path)||Path.GetFileName(path).StartsWith("~")||Path.GetFileName(path).StartsWith("."))return;
            int token=++seq;waiting[path]=token;
            try {
                byte[] bytes=null;
                for(int i=0;i<6;i++){
                    await Task.Delay(i==0?850:600);
                    if(!alive||sender!=watcher||!waiting.TryGetValue(path,out int t)||t!=token)return;
                    try{
                        CheckInbox();
                        var fi=new FileInfo(path);
                        if(!fi.Exists||(fi.Attributes&(FileAttributes.ReparsePoint|FileAttributes.Hidden|FileAttributes.System|FileAttributes.Directory))!=0)return;
                        if(fi.Length>Input.FileLimit)throw new InvalidDataException("文件大于 10 MB。");
                        if(fi.Length==0)continue;
                        using(var f=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
                            if(f.Length>Input.FileLimit)throw new InvalidDataException("文件大于 10 MB。");
                            using(var reader=new BinaryReader(f))bytes=reader.ReadBytes((int)f.Length);
                        }
                        break;
                    }catch(IOException) when(i<5){ }
                }
                if(bytes==null)throw new InvalidDataException("文件仍在写入，或内容为空。");
                string text=await Task.Run(()=>Input.Extract(path,bytes));
                if(alive&&sender==watcher&&waiting.TryGetValue(path,out int current)&&current==token)
                    Send(new{evt="incoming",text,name=Path.GetFileName(path)});
            }catch(Exception ex){
                if(alive&&sender==watcher) Send(new{evt="notice",message="投递箱无法读取 "+Path.GetFileName(path)+"。"+(ex is InvalidDataException?ex.Message:"请检查文件格式。")});
            }finally{if(waiting.TryGetValue(path,out int current)&&current==token)waiting.Remove(path);}
        }
#if QA
        async Task CheckWindow(){
            string qa=Path.GetFullPath(Path.Combine(Base,"..","qa"));
            string log=Path.Combine(qa,"qa.log");
            var w=web.CoreWebView2;
            try{
                for(int i=0;i<320&&!ready;i++)await Task.Delay(100);
                await Task.Delay(800);
                File.AppendAllText(log,"ready="+ready+"\n"+await w.ExecuteScriptAsync("document.body?.innerText")+"\n");
                foreach(var arg in args) {
                    if(arg.StartsWith("snap-")){
                        await Task.Delay(600);
                        using(var fs=File.Create(Path.Combine(qa,arg.Substring(5)+".png")))await w.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
                    }else if(arg.StartsWith("size-")){
                        var wh=arg.Split('-');ClientSize=new Size((int)(int.Parse(wh[1])*DeviceDpi/96f),(int)(int.Parse(wh[2])*DeviceDpi/96f));await Task.Delay(500);
                    }else if(arg.StartsWith("wait-"))await Task.Delay(int.Parse(arg.Substring(5)));
                    else if(arg.StartsWith("drop-")){
                        string file=arg.Substring(5); File.Copy(Path.Combine(qa,file),Path.Combine(vault.inbox,Guid.NewGuid().ToString("N")+Path.GetExtension(file)));
                    }else{
                        string body=File.ReadAllText(Path.Combine(qa,arg+".js"),Encoding.UTF8);
                        string script="(()=>{window.checkmark=null;(async()=>{"+body+"\n})().then(v=>window.checkmark={ok:true,value:v}).catch(e=>window.checkmark={ok:false,error:String(e.stack||e)});return true})()";
                        var launch=await w.ExecuteScriptAsync(script);
                        string result="null";for(int i=0;i<200;i++){await Task.Delay(70);result=await w.ExecuteScriptAsync("window.checkmark");if(result!="null")break;}
                        File.AppendAllText(log,arg+" "+launch+" "+result+"\n");
                    }
                }
            }finally{if(alive){final=true;Close();}}
        }
#endif
    }
}
