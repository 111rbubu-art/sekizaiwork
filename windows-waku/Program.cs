using System;
using System.IO;
using System.Windows.Forms;
using Velopack;

namespace SekizaiWaku
{
    static class App
    {
        /* 開く 所。ここの 下の ページからの 知らせ（印刷）だけ 受ける */
        public const string Home = "https://111rbubu-art.github.io/sekizaiwork/";
        /* 枠アプリの 新しい版を 置く 所（GitHub の いちばん新しい リリース） */
        public const string UpdateUrl = "https://github.com/111rbubu-art/sekizaiwork/releases/latest/download";

        /* 設定・ログインの 控え。アプリ本体の フォルダー（入れ替わる）とは 分ける */
        public static readonly string DataDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SekizaiGyomuData");

        public static string Version => typeof(App).Assembly.GetName().Version.ToString(3);

        [STAThread]
        static int Main(string[] args)
        {
            /* いちばん はじめ：入れる・消す・更新の とちゅうの 呼び出しを 受ける。取ってある 新しい版も ここで 入れ替わる */
            VelopackApp.Build()
                .OnAfterInstallFastCallback(v => PdfAssoc.Add())
                .OnAfterUpdateFastCallback(v => PdfAssoc.Add())
                .OnBeforeUninstallFastCallback(v => PdfAssoc.Remove())
                .Run();

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Directory.CreateDirectory(DataDir);

            if (args.Length >= 2 && args[0] == "--selftest") return SelfTest.Run(args[1]);

            Updater.Start();
            /* PDF を ダブルクリック → その ファイルだけの 窓。ふつうに 開く → 業務アプリ */
            var pdf = args.Length > 0 && args[0].EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) && File.Exists(args[0]) ? Path.GetFullPath(args[0]) : null;
            BrowserForm.AllClosed += Application.Exit;
            (pdf != null ? BrowserForm.ForPdf(pdf) : new BrowserForm()).Show();
            Application.Run();
            return 0;
        }

        public static void Log(string s)
        {
            try
            {
                var f = Path.Combine(DataDir, "log.txt");
                if (File.Exists(f) && new FileInfo(f).Length > 500000) File.Delete(f);
                File.AppendAllText(f, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + s + "\r\n");
            }
            catch { }
        }
    }
}
