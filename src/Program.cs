using System;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Reflection;

[assembly: AssemblyTitle("应时")]
[assembly: AssemblyDescription("应时 · 本地事件提醒")]
[assembly: AssemblyProduct("应时")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace Yingshi {
    static class Program {
        [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
        [STAThread] static void Main(string[] args) {
            try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch{}
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException+=(s,e)=>Report(e.Exception);
            try {
#if QA
                using(var form=new Window(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","qa","user"),args)) Application.Run(form);
#else
                string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Yingshi");
                using(var instance=new Mutex(true,@"Local\Yingshi.Desktop.10",out bool first)){
                    if(!first) {
                        try{using(var ev=EventWaitHandle.OpenExisting(@"Local\Yingshi.Show.10"))ev.Set();}catch{}
                        return;
                    }
                    using(var ev=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\Yingshi.Show.10"))
                    using(var form=new Window(root,Array.Empty<string>())){
                        var listen=ThreadPool.RegisterWaitForSingleObject(ev,(o,t)=>{
                            if(form.IsHandleCreated&&!form.IsDisposed)try{form.BeginInvoke((Action)form.Reveal);}catch{}
                        },null,Timeout.Infinite,false);
                        try{Application.Run(form);} finally{listen.Unregister(null);}
                    }
                }
#endif
            }catch(Exception ex){Report(ex);}
        }
        internal static void Report(Exception ex) {
#if QA
            File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","qa","startup.log"),DateTime.Now+" "+ex+"\r\n");
#else
            MessageBox.Show("应时遇到了问题。\n"+ex.GetBaseException().Message+"\n\n请检查程序目录是否完整，以及系统中是否有 WebView2 运行时。","应时",MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
        }
    }
}
