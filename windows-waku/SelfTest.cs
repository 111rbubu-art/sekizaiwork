using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace SekizaiWaku
{
    /* 自動の 確かめ（GitHub の Windows で 回す）。SekizaiGyomu.exe --selftest 出力フォルダー */
    static class SelfTest
    {
        static readonly List<string> L = new List<string>(); static bool _bad;
        static void Ok(string n, bool b, string more = "") { L.Add((b ? "OK   " : "NG   ") + n + "  " + more); if (!b) _bad = true; }

        public static int Run(string dir)
        {
            Directory.CreateDirectory(dir);
            var f = new BrowserForm(true) { Size = new Size(1000, 800) };
            f.Shown += async (o, e) =>
            {
                var work = Go(f, dir);
                if (await Task.WhenAny(work, Task.Delay(90000)) != work) Ok("時間切れ", false);
                else if (work.Exception != null) Ok("例外", false, work.Exception.ToString());
                File.WriteAllLines(Path.Combine(dir, "result.txt"), L);
                Environment.Exit(_bad ? 1 : 0);
            };
            Application.Run(f);
            return 1;
        }

        static Task Load(BrowserForm f)
        {
            var t = new TaskCompletionSource<bool>();
            f.Web.CoreWebView2.NavigationCompleted += (o, e) => t.TrySetResult(e.IsSuccess);
            return t.Task;
        }

        static async Task Go(BrowserForm f, string dir)
        {
            await f.Init();
            var c = f.Web.CoreWebView2;
            var l = Load(f); c.Navigate(App.Home + "envelope.html"); await l;
            Ok("封筒の［印刷］を 枠が 受ける", (await c.ExecuteScriptAsync("String(window.print).indexOf('postMessage')>0")) == "true");

            /* 業務アプリと 同じ 開き方：宛先を sessionStorage に 入れて 別ウィンドウ */
            var ch = new TaskCompletionSource<BrowserForm>(); f.Child += x => ch.TrySetResult(x);
            await c.ExecuteScriptAsync("sessionStorage.setItem('envelopeData',JSON.stringify({zip:'9876543',addr1:'東京都見本区見本町1-2-3',addr2:'見本ビル101',name:'試験 花子'}));window.open('envelope.html','envelope_print','width=960,height=900');0");
            var g = await ch.Task; await Task.Delay(6000);
            var name = await g.Web.CoreWebView2.ExecuteScriptAsync("document.getElementById('nT').textContent");
            Ok("別ウィンドウに 宛先が 渡る", name.Contains("試験 花子"), name);

            var pages = await g.ToPages(DocKind.Futo);
            pages[0].Save(Path.Combine(dir, "futo.png"), ImageFormat.Png);
            Ok("封筒の 絵の 大きさ", Math.Abs(pages[0].Width - 2835) < 8 && Math.Abs(pages[0].Height - 5551) < 8, pages[0].Size.ToString());

            foreach (string p in PrinterSettings.InstalledPrinters)
            {
                var ps = new PrinterSettings { PrinterName = p };
                L.Add("     プリンター " + p + " 用紙 " + ps.PaperSizes.Count + " トレー " + ps.PaperSources.Count);
            }
            const string pdf = "Microsoft Print to PDF";
            if (new PrinterSettings { PrinterName = pdf }.IsValid)
            {
                var s = new PrintSetting { Printer = pdf, PaperKind = 0, PaperName = "長形3号", TrayKind = -1, TrayName = "任せる" };
                using (var pd = new PrintDocument()) { pd.PrinterSettings.PrinterName = pdf; }
                Printing.Print(pages, DocKind.Futo, s, Path.Combine(dir, "print.pdf"));
                s.Flip = true; s.Dx = 3; s.Dy = 5;
                Printing.Print(new List<Bitmap> { Printing.Sample(DocKind.Futo) }, DocKind.Futo, s, Path.Combine(dir, "sample-flip.pdf"));
                await Task.Delay(3000);
                Ok("確認の窓なしで 刷る", File.Exists(Path.Combine(dir, "print.pdf")) && new FileInfo(Path.Combine(dir, "print.pdf")).Length > 1000);
            }
            else L.Add("     PDF プリンターが 無いので 刷る 所は とばした");

            using (var sf = new SettingsForm(DocKind.Futo))
            {
                sf.Show(); await Task.Delay(300);
                using (var b = new Bitmap(sf.Width, sf.Height)) { sf.DrawToBitmap(b, new Rectangle(Point.Empty, b.Size)); b.Save(Path.Combine(dir, "settei.png"), ImageFormat.Png); }
                sf.Close();
            }

            /* 設定の 控えの 往復 */
            var before = PrintSetting.Load("test"); new PrintSetting { Printer = "あ", Dx = 1.5, TrayKind = 4, TrayName = "手差し" }.Save("test");
            var r = PrintSetting.Load("test"); Ok("設定の 保存", r.Printer == "あ" && r.Dx == 1.5 && r.TrayName == "手差し");

            /* ✕ で 閉じる */
            var closed = new TaskCompletionSource<bool>(); g.FormClosed += (o, e) => closed.TrySetResult(true); g.Close();
            Ok("✕ で 閉じる", await Task.WhenAny(closed.Task, Task.Delay(5000)) == closed.Task);
        }
    }
}
