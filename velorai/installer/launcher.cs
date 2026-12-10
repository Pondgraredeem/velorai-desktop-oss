using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
[assembly: System.Reflection.AssemblyProduct("Velorai Desktop")]
[assembly: System.Reflection.AssemblyVersion("0.2.3.4")]
[assembly: System.Reflection.AssemblyFileVersion("0.2.3.4")]
class Velorai {
 [STAThread] static void Main(){
  try {
   string dir=AppDomain.CurrentDomain.BaseDirectory;
   string app=Path.Combine(dir,"app");
   if(!File.Exists(Path.Combine(app,"bootstrap.mjs"))||!File.Exists(Path.Combine(dir,"runtime","runtime.json")))throw new Exception("Velorai Desktop installation is incomplete. Please run Setup again.");
   var p=new ProcessStartInfo(Path.Combine(dir,"engine","electron.exe"),"\""+app+"\"");
   p.WorkingDirectory=app;
   p.UseShellExecute=false;
   foreach(string key in new[]{"ELECTRON_RUN_AS_NODE","NODE_OPTIONS","NODE_PATH","DSH_DESKTOP_DEV_APP"})p.EnvironmentVariables.Remove(key);
   p.EnvironmentVariables["PATH"]=Path.Combine(dir,@"runtime\dependencies\node\bin")+";"+Environment.GetEnvironmentVariable("PATH");
   Process.Start(p);
  } catch(Exception e){MessageBox.Show(e.Message,"Velorai Desktop");}
 }
}
