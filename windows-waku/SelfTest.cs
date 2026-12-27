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
                if (await Task.WhenAny(work, Task.Delay(180000)) != work) Ok("時間切れ", false);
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

        /* インクの ある 範囲 左・上・右・下（mm）と 紙の 幅・高さ */
        static double[] Ink(Bitmap src)
        {
            using (var b = new Bitmap(src, new Size(src.Width / 5, src.Height / 5)))
            {
                double m = 25.4 / 120; int x0 = b.Width, y0 = b.Height, x1 = 0, y1 = 0;
                for (int y = 0; y < b.Height; y++) for (int x = 0; x < b.Width; x++)
                    if (b.GetPixel(x, y).GetBrightness() < 0.85f) { x0 = Math.Min(x0, x); x1 = Math.Max(x1, x); y0 = Math.Min(y0, y); y1 = Math.Max(y1, y); }
                return new[] { x0 * m, y0 * m, x1 * m, y1 * m, b.Width * m, b.Height * m };
            }
        }
        static async Task<double[]> Paper(string pdf) { using (var st = File.OpenRead(pdf)) return Ink((await Printing.Render(st, 1))[0]); }
        static bool Near(double[] a, double[] b, double t) { for (int i = 0; i < 4; i++) if (Math.Abs(a[i] - b[i]) > t) return false; return true; }
        static string Txt(double[] a) => string.Join(",", Array.ConvertAll(a, v => v.ToString("0.0")));

        /* PC の PDF：日本語の 名前で 開く → 画面に 出る → 同じ ファイルへ 書く */
        static async Task Pdf(string dir)
        {
            var src = Path.Combine(dir, "print.pdf"); if (!File.Exists(src)) { L.Add("     PDF の 確かめは とばした"); return; }
            var path = Path.Combine(dir, "見本 1.pdf"); File.Copy(src, path, true); long n0 = new FileInfo(path).Length;
            var f = BrowserForm.ForPdf(path); f.Show();
            async Task<string> Wait(string js, int sec)
            {
                for (int i = 0; i < sec * 2; i++)
                {
                    await Task.Delay(500);
                    if (f.Web.CoreWebView2 == null) continue;
                    var v = await f.Web.CoreWebView2.ExecuteScriptAsync("(function(){try{" + js + "}catch(e){return ''}})()");
                    if (v != "null" && v != "\"\"" && v != "false") return v;
                }
                return "（来ない）";
            }
            const string W = "var W=window;";
            var nm = await Wait(W + "return W._PV&&W._PV.local&&W._PV.local.handle&&W._PV.local.handle.name", 30);
            Ok("PC の PDF が 渡る", nm.Contains("見本 1.pdf"), nm);
            var cv = await Wait("return [].some.call(document.querySelectorAll('canvas'),function(c){return c.width>50&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(function(v,i){return i%4==0&&v<100})})&&document.querySelectorAll('canvas').length", 25);
            Ok("PDF が 画面に 出る", !cv.Contains("来ない"), "canvas " + cv);
            await f.Web.CoreWebView2.ExecuteScriptAsync("(function(){" + W + "var h=W._PV.local.handle;W._pvaLocalPerm(h).then(function(){return h.getFile()}).then(function(x){return x.arrayBuffer()}).then(function(b){return W._pvaLocalWrite(h,new Blob([b,'\\n%test']))}).then(function(){window.__r='ok'},function(e){window.__r='NG '+e.message})})();0");
            var r = await Wait("return window.__r", 15); await Task.Delay(500);
            Ok("同じ ファイルへ 上書き保存", r == "\"ok\"" && new FileInfo(path).Length == n0 + 6, r + " " + n0 + " → " + new FileInfo(path).Length);
            f.Dispose();
        }

        /* 彫刻原稿 → 線の まま 刷る。紙の 大きさ・位置・色・絵に なって いない こと */
        static async Task Plot(BrowserForm f, string dir)
        {
            var c = f.Web.CoreWebView2;
            var l = Load(f); c.Navigate(App.Home + "chokoku-genko.html"); await l; await Task.Delay(3000);
            Ok("彫刻原稿の 出力を 枠が 受ける", (await c.ExecuteScriptAsync("String(window.print).indexOf('__wakuPlot')>0")) == "true");
            var js = await c.ExecuteScriptAsync("(function(){try{document.getElementById('stage').innerHTML=testCutSVG().svg;return window.__wakuPlot()}catch(e){return {e:e.message}}})()");
            var m = new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<Dictionary<string, object>>(js);
            if (m.ContainsKey("e")) { Ok("試し切りの 線を 取り出す", false, (string)m["e"]); return; }
            var j = PlotJob.From(m);
            Ok("試し切りの 線を 取り出す", j.Path.Count > 100 && !j.Red, j.W + "x" + j.H + " 線 " + j.Path.Count);
            const string pdf = "Microsoft Print to PDF";
            if (!new PrinterSettings { PrinterName = pdf }.IsValid) { L.Add("     PDF プリンターが 無いので プロッターの 線は とばした"); return; }
            /* PDF プリンターは 決まった 大きさしか 受けない（90×700 は 不可・120×235 は 可）。
               受けない ときに 聞く ことと、受ける 大きさでの 出来の 両方を 見る */
            var s = new PrintSetting { Printer = pdf }; string no = null; var np = Path.Combine(dir, "plot-no.pdf");
            Ok("用紙が 違う ときは 聞いて 止める", !Plotter.Send(j, s, q => { no = q; return false; }, np) && no != null && !File.Exists(np), (no ?? "聞かない").Replace("\n", " "));
            j.W = 120; j.H = 235; var o = Path.Combine(dir, "plot.pdf"); string asked = null;
            bool sent = Plotter.Send(j, s, q => { asked = q; return true; }, o); await Task.Delay(3000);
            foreach (var g in File.ReadAllLines(Path.Combine(App.DataDir, "log.txt"))) if (g.Contains("プロッター")) L.Add("     " + g);
            Ok("原稿の 大きさの 用紙で 送る", sent && asked == null, (asked ?? "").Replace("\n", " "));
            var got = await Paper(o);
            Ok("プロッターの 紙", Math.Abs(got[4] - j.W) < 1 && Math.Abs(got[5] - j.H) < 1, got[4].ToString("0.0") + "x" + got[5].ToString("0.0"));
            double x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
            foreach (var p in j.Path) for (int i = 0; i < p.Value.Length; i += 2) { x0 = Math.Min(x0, p.Value[i]); x1 = Math.Max(x1, p.Value[i]); y0 = Math.Min(y0, p.Value[i + 1]); y1 = Math.Max(y1, p.Value[i + 1]); }
            Ok("線の 位置", Near(new[] { x0, y0, x1, y1 }, got, 0.7), Txt(new[] { x0, y0, x1, y1 }) + " → " + Txt(got));
            Ok("線の まま（絵に して いない）", !System.Text.RegularExpressions.Regex.IsMatch(System.Text.Encoding.ASCII.GetString(File.ReadAllBytes(o)), @"/Subtype\s*/Image\b") && new FileInfo(o).Length < 60000, new FileInfo(o).Length + " バイト");
            var rp = Path.Combine(dir, "plot-red.pdf"); var r = PlotJob.Test(); r.Red = true; r.W = 120; r.H = 235; Plotter.Send(r, s, q => true, rp); await Task.Delay(3000);
            using (var st = File.OpenRead(rp)) using (var b = (await Printing.Render(st, 1))[0])
            {
                int red = 0, black = 0;
                for (int x = 0; x < b.Width; x++) { var q = b.GetPixel(x, (int)(b.Height * 15.0 / 235)); if (q.R > 180 && q.G < 90 && q.B < 90) red++; else if (q.R < 90) black++; }
                Ok("赤は 赤で 出る", red > 5 && black == 0, "赤 " + red + " 黒 " + black);
            }
            s.FixedPaper = true; asked = null; j.H = 400;
            Ok("決まった 用紙に 入らない ときも 聞く", !Plotter.Send(j, s, q => { asked = q; return false; }, np) && asked != null && !File.Exists(np));
            using (var pf = new PlotForm()) { pf.Show(); await Task.Delay(300); pf.Close(); }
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

            /* 本人の 画面で「初回だけ ふつうの 印刷」に なった（v1.2.0）。開いた 直後から 枠が 受けて いるか */
            async Task<string> Press(BrowserForm w, string js)
            {
                var t = new TaskCompletionSource<string>(); w.Got = x => t.TrySetResult(x);
                /* 効いて いない とき ふつうの 印刷の 窓で 止まらない ように、先に 見る */
                if ((await w.Web.CoreWebView2.ExecuteScriptAsync("String(window.print).indexOf('native code')<0")) != "true") return "ふつうの 印刷";
                await w.Web.CoreWebView2.ExecuteScriptAsync(js + ";0");
                var r0 = await Task.WhenAny(t.Task, Task.Delay(4000)) == t.Task ? t.Task.Result : "知らせが 来ない"; w.Got = null; return r0;
            }
            var got1 = await Press(g, "document.querySelector('button.pr').click()");
            Ok("別ウィンドウの 封筒：1 回目の［印刷］を 枠が 受ける", got1 == "futo", got1);
            /*調べ*/ {
                var gc = g.Web.CoreWebView2; gc.WebMessageReceived += (o, e) => L.Add("     直 " + e.Source + " " + e.WebMessageAsJson);
                L.Add("     A " + await gc.ExecuteScriptAsync("(function(){try{chrome.webview.postMessage({t:'x'});return 'sent '+Object.getOwnPropertyNames(chrome.webview)+String(chrome.webview.postMessage)+String(document.querySelector('button.pr').onclick)+window.__wakuPrint+String(window.print)}catch(e){return 'ERR '+e.message}})()")); await Task.Delay(700);
                gc.GetDevToolsProtocolEventReceiver("Runtime.bindingCalled").DevToolsProtocolEventReceived += (o, e) => L.Add("     B " + e.ParameterObjectAsJson);
                await gc.CallDevToolsProtocolMethodAsync("Runtime.enable", "{}"); await gc.CallDevToolsProtocolMethodAsync("Runtime.addBinding", "{\"name\":\"__wakuSend\"}");
                L.Add("     C " + await gc.ExecuteScriptAsync("(function(){try{__wakuSend('hi');return 'ok'}catch(e){return 'ERR '+e.message}})()")); await Task.Delay(700);
                gc.Settings.IsWebMessageEnabled = false; gc.Settings.IsWebMessageEnabled = true;
                L.Add("     D " + await gc.ExecuteScriptAsync("chrome.webview.postMessage({t:'y'});1")); await Task.Delay(700);
            }
            var ch2 = new TaskCompletionSource<BrowserForm>(); f.Child += x => ch2.TrySetResult(x);
            await c.ExecuteScriptAsync("window.open('chokoku-genko.html','ck_test','width=1200,height=900');0");
            var g2 = await ch2.Task; await Task.Delay(6000);
            var got2 = await Press(g2, "printTestCut()");
            Ok("別ウィンドウの 彫刻原稿：1 回目の 出力を 枠が 受ける", got2 == "plot", got2);
            g2.Dispose();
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
                /* 刷った 紙の 上の 位置：もとの 絵と 同じ 所に インクが あるか（mm） */
                var want = Ink(pages[0]);
                var got = await Paper(Path.Combine(dir, "print.pdf"));
                Ok("刷った 紙の 大きさ", Math.Abs(got[4] - 120) < 1 && Math.Abs(got[5] - 235) < 1, got[4].ToString("0.0") + "x" + got[5].ToString("0.0"));
                Ok("刷った 位置", Near(want, got, 0.7), Txt(want) + " → " + Txt(got));
                var fl = await Paper(Path.Combine(dir, "sample-flip.pdf"));
                Ok("右 3・下 5 mm ずらす", Near(new[] { 13d, 15, 113, 230 }, fl, 0.7), Txt(fl));
            }
            else L.Add("     PDF プリンターが 無いので 刷る 所は とばした");

            using (var sf = new SettingsForm(DocKind.Futo))
            {
                sf.Show(); await Task.Delay(300);
                using (var b = new Bitmap(sf.Width, sf.Height)) { sf.DrawToBitmap(b, new Rectangle(Point.Empty, b.Size)); b.Save(Path.Combine(dir, "settei.png"), ImageFormat.Png); }
                sf.Close();
            }

            await Pdf(dir);
            await Plot(f, dir);

            /* 設定の 控えの 往復 */
            var before = PrintSetting.Load("test"); new PrintSetting { Printer = "あ", Dx = 1.5, TrayKind = 4, TrayName = "手差し" }.Save("test");
            var r = PrintSetting.Load("test"); Ok("設定の 保存", r.Printer == "あ" && r.Dx == 1.5 && r.TrayName == "手差し");

            /* ✕ で 閉じる */
            var closed = new TaskCompletionSource<bool>(); g.FormClosed += (o, e) => closed.TrySetResult(true); g.Close();
            Ok("✕ で 閉じる", await Task.WhenAny(closed.Task, Task.Delay(5000)) == closed.Task);
        }
    }
}
