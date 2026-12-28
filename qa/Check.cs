using System;
using System.Text;
using System.Linq;
using System.IO;
using System.Diagnostics;
using Yingshi;
class Check {
    [STAThread] static int Main(string[] args) {
        Console.OutputEncoding=Encoding.UTF8; Console.InputEncoding=Encoding.UTF8;
        try{return Execute(args);}catch(Exception err){
          for(var x=err;x!=null;x=x.InnerException) {
              Console.WriteLine("TYPE "+x.GetType().FullName);
              try{Console.WriteLine("MESSAGE "+x.Message);}catch{}
              try{Console.WriteLine("SOURCE "+x.Source);}catch{}
              try{Console.WriteLine("TRACE "+x.StackTrace);}catch{}
          }
          return 7;
        }
    }
    static int Execute(string[] args){
        var sw=Stopwatch.StartNew();
        if(args.Length>0&&args[0]=="--input"){
            Console.WriteLine("OCR "+ Input.OcrLanguage());
            foreach(var f in args.Skip(1))Console.WriteLine(Input.Extract(f,File.ReadAllBytes(f)).GetAwaiter().GetResult());
            var vault=new Vault(Path.GetFullPath("qa/vault"));
            vault.Save("{\"test\":\"你好，明天\"}"); vault.Save("{\"test\":\"你好，后天\"}");
            if(vault.Load()!="{\"test\":\"你好，后天\"}")return 1;
            Console.WriteLine("CurrentUser/DPAPI + atomic overwrite OK");
            return 0;
        }
        using(var m=new Models(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"models"))){
            Console.WriteLine("Models ready {0} ms",sw.ElapsedMilliseconds); sw.Restart();
            var s="客户刚回了：第一版可以了，按这个走。"; var c="客户确认初稿";
            Console.WriteLine(string.Join(",",m.words.Encode(s)));
            Console.WriteLine(string.Join(",",m.pieces.Encode(s,c)));
            Console.WriteLine("{0:0.000} {1}",m.Similarity(c,s),string.Join(" ",m.Infer(s,c).Select(x=>x.ToString("0.000"))));
            Console.WriteLine("First pair {0} ms",sw.ElapsedMilliseconds);
            var engine=new Matcher(m);
            if(args.Length>0){
                sw.Restart();int count=0,ok=0,fp=0,miss=0,partial=0;
                Console.WriteLine("Checking "+args[0]+" Exists "+File.Exists(args[0]));
                foreach(var line in File.ReadAllLines(args[0],Encoding.UTF8)) {
                    var cells=line.Split('|'); if(cells.Length<3||line.StartsWith("#"))continue;
                    var cue=new Cue{id="test",when=cells[1],anchor=cells.Length>3?cells[3]:"",aliases=cells.Length>4?new[]{cells[4]}:null};
                    var res=engine.Evaluate(cells[2],new[]{cue}).FirstOrDefault();
                    var state=res==null?"held":res.state;
                    bool pass=cells[0].Split(',').Contains(state);
                    if(pass)ok++;else if(state=="ready")fp++;else if(state=="held")miss++;else partial++;
                    if(!pass||args.Length>1)Console.WriteLine("{0} {1,-6} {2:0.000} {3:0.00} {4:0.00} {5} {6} / {7} | {8}",pass?"ok":"!!",state,res?.similarity,res?.entailment,res?.contradiction,cells[0],cells[1],cells[2],res?.why);
                    count++;
                }
                Console.WriteLine("Cases {0}/{1}, extra triggers {2}, suppressed {3}, reviews {4} ({5} ms)",ok,count,fp,miss,partial,sw.ElapsedMilliseconds);
                if(ok<count)return 2;
            }
        }
        return 0;
    }
}

