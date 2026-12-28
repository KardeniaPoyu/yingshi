using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

namespace Yingshi {
    // BERT BasicTokenizer + WordPiece. Model outputs are normalized first-token embeddings.
    internal sealed class WordPieces {
        readonly Dictionary<string,int> vocab = new Dictionary<string,int>(StringComparer.Ordinal);
        public WordPieces(string path) {
            var lines = File.ReadAllLines(path, Encoding.UTF8);
            for(int i=0;i<lines.Length;i++) vocab[lines[i]] = i;
            if(vocab["[CLS]"] != 101 || vocab["[SEP]"] != 102) throw new InvalidDataException("BGE 字典不匹配");
        }
        static bool IsCjk(char c) => c >= 0x4e00 && c <= 0x9fff || c>=0x3400 && c<=0x4dbf || c>=0xf900 && c<=0xfaff;
        static bool IsPunctuation(char c) => c>=33 && c<=47 || c>=58 && c<=64 || c>=91 && c<=96 || c>=123 && c<=126 || char.IsPunctuation(c);
        void Split(string word,List<long> list) {
            if(word.Length==0) return;
            if(vocab.TryGetValue(word,out int i)) {list.Add(i); return;}
            if(word.Length>100) {list.Add(100);return;}
            int pos=0,from=list.Count;
            while(pos<word.Length) {
                int end=word.Length, found=-1;
                while(end>pos) {
                    string piece=(pos==0?"":"##")+word.Substring(pos,end-pos);
                    if(vocab.TryGetValue(piece,out int k)){found=k;break;}
                    end--;
                }
                if(found<0){list.RemoveRange(from,list.Count-from);list.Add(100);return;}
                list.Add(found);pos=end;
            }
        }
        public long[] Encode(string s) {
            var ids = new List<long>(128){101}; var word = new StringBuilder();
            foreach(char c in (s+" ").ToLowerInvariant().Normalize(NormalizationForm.FormD)) {
                if(ids.Count>=255) break;
                if(c=='\0'||c=='\ufffd'||char.GetUnicodeCategory(c)==UnicodeCategory.NonSpacingMark) continue;
                if(!char.IsWhiteSpace(c) && (char.IsControl(c)||char.GetUnicodeCategory(c)==UnicodeCategory.Format))continue;
                if(IsCjk(c)||IsPunctuation(c)||char.IsWhiteSpace(c)) {
                    if(word.Length>0) {Split(word.ToString(),ids);word.Clear();}
                    if(!char.IsWhiteSpace(c))Split(c.ToString(),ids);
                } else word.Append(c);
            }
            if(ids.Count>255)ids.RemoveRange(255,ids.Count-255);
            ids.Add(102);return ids.ToArray();
        }
    }

    // SentencePiece unigram Viterbi over a compact lexicon exported from the XLM-R tokenizer.
    internal sealed class Unigram {
        readonly Dictionary<string,int> index;
        readonly float[] scores;
        readonly int[] maxLength = new int[65536];
        public Unigram(string path) {
            using(var r=new BinaryReader(File.OpenRead(path),Encoding.UTF8)) {
                int n=r.ReadInt32(); if(n!=250002) throw new InvalidDataException("MiniLM 字典不匹配");
                index=new Dictionary<string,int>(n,StringComparer.Ordinal); scores=new float[n];
                for(int i=0;i<n;i++) {
                    string t=Encoding.UTF8.GetString(r.ReadBytes(r.ReadUInt16()));
                    scores[i]=r.ReadSingle(); if(i<4||t.Length==0||i==n-1)continue;
                    index[t]=i;maxLength[t[0]]=Math.Max(maxLength[t[0]],t.Length);
                }
            }
        }
        void Part(string piece,List<long> result) {
            var str="\u2581"+piece; int n=str.Length;
            var dp=new double[n+1];var prev=new int[n+1];var token=new int[n+1];
            for(int j=1;j<=n;j++) dp[j]=double.NegativeInfinity;
            for(int i=0;i<n;i++) {
                if(double.IsNegativeInfinity(dp[i]))continue;
                int max=Math.Min(n,i+maxLength[str[i]]);
                bool single=false;
                for(int j=i+1;j<=max;j++) {
                    if(!index.TryGetValue(str.Substring(i,j-i),out int id))continue;
                    if(j==i+1)single=true;
                    double next=dp[i]+scores[id];
                    if(next>dp[j]){dp[j]=next;prev[j]=i;token[j]=id;}
                }
                if(!single) {
                    int j=i+(char.IsSurrogatePair(str,i)?2:1);
                    double next=dp[i]-30.36475;
                    if(next>dp[j]){dp[j]=next;prev[j]=i;token[j]=3;}
                }
            }
            var seq=new List<long>();
            for(int j=n;j>0;j=prev[j]) if(token[j]!=3||seq.Count==0||seq[seq.Count-1]!=3)seq.Add(token[j]);
            seq.Reverse(); result.AddRange(seq);
        }
        void Text(string s,List<long> ids,int limit) {
            string t=s.Normalize(NormalizationForm.FormKC).Replace('\u200b',' ').Trim();
            foreach(var w in Regex.Split(t,@"\s+")) {
                if(w.Length>0)Part(w,ids);
                if(ids.Count>limit){ids.RemoveRange(limit,ids.Count-limit);break;}
            }
        }
        public long[] Encode(string premise,string hypothesis) {
            var ids=new List<long>(){0};Text(premise,ids,200);ids.Add(2);ids.Add(2);
            Text(hypothesis,ids,320);ids.Add(2);return ids.ToArray();
        }
    }

    internal sealed class Models : IDisposable {
        readonly InferenceSession bge,nli;
        internal readonly WordPieces words;
        internal readonly Unigram pieces;
        readonly Dictionary<string,float[]> memo = new Dictionary<string,float[]>(StringComparer.Ordinal);
        readonly Queue<string> fifo=new Queue<string>();
        public Models(string dir) {
            words=new WordPieces(Path.Combine(dir,"vocab.txt")); pieces=new Unigram(Path.Combine(dir,"unigram.dat"));
            using(var opt=new SessionOptions()){
                opt.GraphOptimizationLevel=GraphOptimizationLevel.ORT_ENABLE_ALL;
                opt.IntraOpNumThreads=2; opt.InterOpNumThreads=1;
                opt.AddSessionConfigEntry("session.intra_op.allow_spinning","0");
                opt.AddSessionConfigEntry("session.inter_op.allow_spinning","0");
                bge=new InferenceSession(Path.Combine(dir,"bge.onnx"),opt);
                nli=new InferenceSession(Path.Combine(dir,"minilm.onnx"),opt);
            }
        }
        static float[] Run(InferenceSession model, long[] ids,int size,bool tokenTypes) {
            var dims=new[]{1,ids.Length};
            var inputs=new List<NamedOnnxValue>{
                NamedOnnxValue.CreateFromTensor("input_ids",new DenseTensor<long>(ids,dims)),
                NamedOnnxValue.CreateFromTensor("attention_mask",new DenseTensor<long>(Enumerable.Repeat(1L,ids.Length).ToArray(),dims))
            };
            if(tokenTypes)inputs.Add(NamedOnnxValue.CreateFromTensor("token_type_ids",new DenseTensor<long>(new long[ids.Length],dims)));
            using(var output=model.Run(inputs)){
                var t=output.First().AsTensor<float>();
                var result=new float[size]; for(int j=0;j<size;j++)result[j]=t.GetValue(j);
                return result;
            }
        }
        public float[] Embed(string s) {
            if(memo.TryGetValue(s,out var vector)) return vector;
            var r=Run(bge,words.Encode(s),512,true);double sum=0;foreach(float a in r)sum+=a*a;
            float m=(float)Math.Sqrt(Math.Max(sum,1e-16));for(int i=0;i<r.Length;i++)r[i]/=m;
            if(memo.Count>=1024)memo.Remove(fifo.Dequeue());
            memo[s]=r;fifo.Enqueue(s);
            return r;
        }
        public void ClearCache(){memo.Clear();fifo.Clear();}
        public double[] Infer(string a,string b) {
            var raw=Run(nli,pieces.Encode(a,b),3,false);double max=raw.Max();
            var p=raw.Select(v=>Math.Exp(v-max)).ToArray();var total=p.Sum();
            for(int i=0;i<p.Length;i++)p[i]/=total;return p;
        }
        public static double Cos(float[] a,float[] b) {
            double dot=0;for(int i=0;i<a.Length;i++)dot+=a[i]*b[i];return Math.Min(1,Math.Max(-1,dot));
        }
        public double Similarity(string s,string t) => Cos(Embed(s),Embed(t));
        public void Dispose(){bge?.Dispose(); nli?.Dispose();ClearCache();}
    }
}
