using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace SekizaiWaku
{
    /* PDF を 開ける アプリとして Windows に 名のる（この 利用者だけ・管理者で なくて よい）。
       「いつも これで 開く」は Windows の 決まりで 本人しか 選べない。 */
    static class PdfAssoc
    {
        const string Id = "SekizaiGyomu.pdf", Name = "石材業務アプリ", Cap = @"Software\SekizaiGyomu\Capabilities";
        [DllImport("shell32.dll")] static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);

        static void Set(string key, string name, string v) { using (var k = Registry.CurrentUser.CreateSubKey(key)) k.SetValue(name, v); }

        public static void Add()
        {
            try
            {
                var exe = Application.ExecutablePath; var cmd = "\"" + exe + "\" \"%1\"";
                Set(@"Software\Classes\" + Id, "", "PDF ファイル");
                Set(@"Software\Classes\" + Id + @"\DefaultIcon", "", "\"" + exe + "\",0");
                Set(@"Software\Classes\" + Id + @"\Application", "ApplicationName", Name);
                Set(@"Software\Classes\" + Id + @"\shell\open\command", "", cmd);
                Set(@"Software\Classes\.pdf\OpenWithProgids", Id, "");
                Set(Cap, "ApplicationName", Name);
                Set(Cap, "ApplicationDescription", "業務アプリと PDF の 閲覧・書き込み");
                Set(Cap + @"\FileAssociations", ".pdf", Id);
                Set(@"Software\RegisteredApplications", Name, Cap);
                SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
            }
            catch (Exception e) { App.Log("PDF の 登録: " + e.Message); }
        }

        /* 自分が 足した もの だけ 消す */
        public static void Remove()
        {
            try
            {
                Registry.CurrentUser.DeleteSubKeyTree(@"Software\Classes\" + Id, false);
                Registry.CurrentUser.DeleteSubKeyTree(@"Software\SekizaiGyomu", false);
                using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Classes\.pdf\OpenWithProgids", true)) k?.DeleteValue(Id, false);
                using (var k = Registry.CurrentUser.OpenSubKey(@"Software\RegisteredApplications", true)) k?.DeleteValue(Name, false);
                SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
            }
            catch (Exception e) { App.Log("PDF の 登録を 消す: " + e.Message); }
        }

        public static void Guide(IWin32Window w)
        {
            if (MessageBox.Show(w, "Windows の設定を開きます。\n「.pdf」を押して「石材業務アプリ」を選び、［既定値を設定する］を押してください。", "PDF をいつもこのアプリで開く", MessageBoxButtons.OKCancel) != DialogResult.OK) return;
            try { Process.Start(new ProcessStartInfo("ms-settings:defaultapps?registeredAppUser=" + Uri.EscapeDataString(Name)) { UseShellExecute = true }); }
            catch (Exception e) { App.Log("既定の アプリ: " + e.Message); }
        }
    }
}
