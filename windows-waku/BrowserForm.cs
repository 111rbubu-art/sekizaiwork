using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SekizaiWaku
{
    /* 業務アプリを 開く 窓。アプリの 中で 開く 別ウィンドウ（封筒など）も この 窓 */
    public class BrowserForm : Form
    {
        static Task<CoreWebView2Environment> _env;
        static Task<CoreWebView2Environment> Env() => _env ??
            (_env = CoreWebView2Environment.CreateAsync(null, Path.Combine(App.DataDir, "WebView2")));

        public readonly WebView2 Web = new WebView2 { Dock = DockStyle.Fill };
        public event Action<BrowserForm> Child;              /* テスト用 */
        public Action<string> Got;                           /* テスト用：刷らずに 知らせだけ 受ける */
        readonly bool _popup;
        readonly ToolStrip _bar = new ToolStrip { GripStyle = ToolStripGripStyle.Hidden, Dock = DockStyle.Bottom, Font = new Font("Yu Gothic UI", 9.5f), Padding = new Padding(6, 2, 6, 2), BackColor = Color.FromArgb(238, 242, 247) };
        readonly ToolStripLabel _msg = new ToolStripLabel();
        /* 窓が ぜんぶ 閉じたら 終わり（業務アプリを 先に 閉じても、PDF や 封筒の 窓は 残る） */
        public static event Action AllClosed; static int _open;
        string _pdf;
        DocKind _kind; bool _busy, _mayClose; int _closeTry; DateTime _closeAt;

        public BrowserForm(bool popup = false)
        {
            _popup = popup;
            Text = "石材業務アプリ"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            Controls.Add(Web); Controls.Add(_bar);
            _open++; FormClosed += (o, e) => { if (--_open == 0) AllClosed?.Invoke(); };
            if (popup) { _bar.Visible = false; StartPosition = FormStartPosition.CenterScreen; }
            else
            {
                Size = new Size(1280, 860); WindowState = FormWindowState.Maximized;
                _bar.Items.Add(new ToolStripButton("← 戻る", null, (o, e) => { if (Web.CoreWebView2?.CanGoBack == true) Web.CoreWebView2.GoBack(); }));
                _bar.Items.Add(new ToolStripButton("⟳ 読み直す", null, (o, e) => Web.CoreWebView2?.Reload()));
                _bar.Items.Add(new ToolStripDropDownButton("🖨 印刷先の設定", null,
                    new ToolStripMenuItem("封筒…", null, (o, e) => { using (var f = new SettingsForm(DocKind.Futo)) f.ShowDialog(this); }),
                    new ToolStripMenuItem("プロッター…", null, (o, e) => { using (var f = new PlotForm()) f.ShowDialog(this); })));
                _bar.Items.Add(new ToolStripButton("📄 PC の PDF を開く", null, (o, e) => PickPdf()));
                _bar.Items.Add(new ToolStripButton("PDF をいつもこのアプリで開く…", null, (o, e) => PdfAssoc.Guide(this)));
                _bar.Items.Add(new ToolStripLabel("枠 v" + App.Version) { Alignment = ToolStripItemAlignment.Right, ForeColor = Color.Gray });
                Shown += async (o, e) =>
                {
                    try { await Init(); Web.CoreWebView2.Navigate(App.Home); }
                    catch (WebView2RuntimeNotFoundException)
                    {
                        if (MessageBox.Show(this, "画面を出す部品（Microsoft Edge WebView2）が入っていません。\n入れるページを開きますか？", Text, MessageBoxButtons.YesNo) == DialogResult.Yes)
                            Open("https://developer.microsoft.com/microsoft-edge/webview2/");
                    }
                    catch (Exception x) { App.Log("起動: " + x); MessageBox.Show(this, "開けませんでした。\n" + x.Message, Text); }
                };
            }
        }

        /* PC の PDF を 開く 窓（中身は Web の pdfview.html） */
        public static BrowserForm ForPdf(string path)
        {
            var f = new BrowserForm(true) { _pdf = path, Text = Path.GetFileName(path), WindowState = FormWindowState.Maximized, Size = new Size(1200, 860) };
            f.Shown += async (o, e) =>
            {
                try
                {
                    await f.Init();
                    var c = f.Web.CoreWebView2;
                    c.DOMContentLoaded += (o2, e2) =>
                    {
                        /* ファイルを 渡すのは 業務アプリの PDF の ページ だけ。1 回だけ */
                        if (f._pdf == null || !c.Source.StartsWith(App.Home + "pdfview.html")) return;
                        var h = c.Environment.CreateWebFileSystemFileHandle(f._pdf, CoreWebView2FileSystemHandlePermission.ReadWrite);
                        f._pdf = null;
                        c.PostWebMessageAsJson("{\"t\":\"pdf\"}", new System.Collections.Generic.List<object> { h });
                    };
                    c.Navigate(App.Home + "pdfview.html");
                }
                catch (Exception x) { App.Log("PDF: " + x); MessageBox.Show(f, "PDF を開けませんでした。\n" + x.Message, f.Text); }
            };
            return f;
        }
        void PickPdf()
        {
            using (var d = new OpenFileDialog { Filter = "PDF|*.pdf", Title = "PDF を開く" })
                if (d.ShowDialog(this) == DialogResult.OK) ForPdf(d.FileName).Show();
        }

        static void Open(string url) { try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch (Exception e) { App.Log("開く: " + e.Message); } }

        public async Task Init()
        {
            await Web.EnsureCoreWebView2Async(await Env());
            var c = Web.CoreWebView2;
            using (var r = new StreamReader(typeof(App).Assembly.GetManifestResourceStream("inject.js")))
            {
                var js = r.ReadToEnd();
                await c.AddScriptToExecuteOnDocumentCreatedAsync(js);
                /* 別ウィンドウの 1 回目の ページには 上の しくみが 効かない（WebView2）→ 読み終わりにも 入れる */
                c.DOMContentLoaded += async (o, e) => { try
                    {
                        await c.CallDevToolsProtocolMethodAsync("Runtime.addBinding", "{\"name\":\"__wakuSend\"}");
                        await c.ExecuteScriptAsync(js);
                    }
                    catch (Exception x) { App.Log("しくみを 入れる: " + x.Message); } };
            }
            c.DocumentTitleChanged += (o, e) => { if (!string.IsNullOrEmpty(c.DocumentTitle)) Text = c.DocumentTitle; };
            c.WindowCloseRequested += (o, e) => { _mayClose = true; Close(); };
            c.NavigationStarting += OnNavigate;
            c.SourceChanged += (o, e) => ShowKind();
            c.NewWindowRequested += OnNewWindow;
            c.WebMessageReceived += (o, e) => OnMessage(e.Source, e.WebMessageAsJson);
            c.GetDevToolsProtocolEventReceiver("Runtime.bindingCalled").DevToolsProtocolEventReceived += (o, e) =>
            {
                var b = Json(e.ParameterObjectAsJson);
                if (b != null && "__wakuSend".Equals(b["name"])) OnMessage(c.Source, (string)b["payload"]);
            };
        }

        static bool IsGoogleLogin(string u) =>
            Uri.TryCreate(u, UriKind.Absolute, out var x) && x.Host == "accounts.google.com";

        /* Google は アプリの 中の 画面での ログインを 認めて いない → ブラウザで */
        void OnNavigate(object o, CoreWebView2NavigationStartingEventArgs e)
        {
            if (!IsGoogleLogin(e.Uri)) return;
            e.Cancel = true;
            BeginInvoke((Action)(() =>
            {
                if (MessageBox.Show(this, "Google カレンダーの登録は、ブラウザの業務アプリでお願いします。\nブラウザで開きますか？", "Google カレンダー", MessageBoxButtons.YesNo) == DialogResult.Yes) Open(App.Home);
            }));
        }

        async void OnNewWindow(object o, CoreWebView2NewWindowRequestedEventArgs e)
        {
            var d = e.GetDeferral();
            BrowserForm f = null;
            try
            {
                f = new BrowserForm(true);
                var w = e.WindowFeatures; var area = Screen.FromControl(this).WorkingArea;
                float k = DeviceDpi / 96f;
                f.ClientSize = w.HasSize ? new Size(Math.Min((int)(w.Width * k), area.Width - 40), Math.Min((int)(w.Height * k) + 40, area.Height - 60))
                                         : new Size(area.Width * 8 / 10, area.Height * 9 / 10);
                f.Show();
                await f.Init();
                e.NewWindow = f.Web.CoreWebView2; e.Handled = true;
                Child?.Invoke(f);
            }
            catch (Exception x) { App.Log("別ウィンドウ: " + x); if (f != null) { f._mayClose = true; f.Close(); } }
            finally { d.Complete(); }
        }

        /* ---- 封筒などの 画面：下に 印刷先を 出す ---- */
        static DocKind KindOf(string url)
        {
            if (!url.StartsWith(App.Home)) return null;
            var p = new Uri(url).AbsolutePath;
            return p.EndsWith("/envelope.html") ? DocKind.Futo : p.EndsWith("/chokoku-genko.html") ? DocKind.Plot : null;
        }

        void ShowKind()
        {
            _kind = KindOf(Web.CoreWebView2.Source);
            if (!_popup) return;
            _bar.Visible = _kind != null;
            if (_kind == null || _bar.Items.Count > 0) { Dest(); return; }
            _bar.Items.Add(_msg);
            _bar.Items.Add(new ToolStripButton("🖨 印刷先の設定", null, (o, e) => Setup()) { Alignment = ToolStripItemAlignment.Right });
            Dest();
        }
        void Dest()
        {
            if (_kind == null) return;
            _msg.ForeColor = Color.FromArgb(31, 41, 55);
            _msg.Text = _kind == DocKind.Plot ? "プロッター：" + (Plotter.Label() ?? "まだ決めていません") : "印刷先：" + (PrintSetting.Load(_kind.Id)?.Label() ?? "まだ決めていません");
        }
        bool Setup()
        {
            using (var f = _kind == DocKind.Plot ? (Form)new PlotForm() : new SettingsForm(_kind)) { var r = f.ShowDialog(this) == DialogResult.OK; Dest(); return r; }
        }

        /* まだ 決めて いない ときに 押された：設定だけ して、刷らない（［保存］で 紙や 刃が 動かない ように） */
        void FirstSetup(string button)
        {
            if (Setup()) MessageBox.Show(this, "設定を保存しました。まだ印刷していません。\n\n出すときは、もう一度" + button + "を押してください。", _kind.Name);
        }

        static System.Collections.Generic.Dictionary<string, object> Json(string s)
        {
            try { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.DeserializeObject(s) as System.Collections.Generic.Dictionary<string, object>; }
            catch (Exception x) { App.Log("知らせが 読めません: " + x.Message); return null; }
        }

        void OnMessage(string source, string json)
        {
            /* 業務アプリの ページからの 知らせだけ。種類は ページの 名前で 決める（中身は 信じない） */
            var k = KindOf(source);
            if (k == null) return;
            var m = Json(json);
            if (m == null || !m.TryGetValue("t", out var t) || !(k == DocKind.Plot ? "plot" : "print").Equals(t)) return;
            if (Got != null) { Got(k.Id); return; }
            if (k == DocKind.Plot) BeginInvoke((Action)(() => PlotNow(m)));
            else BeginInvoke((Action)(async () => await PrintNow(k)));
        }

        async Task PrintNow(DocKind k)
        {
            if (_busy) return;
            _busy = true;
            try
            {
                var s = PrintSetting.Load(k.Id);
                if (s == null) { FirstSetup("［印刷］"); return; }
                _msg.ForeColor = Color.FromArgb(31, 41, 55); _msg.Text = "送っています…";
                var pages = await ToPages(k);
                try { Printing.Print(pages, k, s); } finally { pages.ForEach(p => p.Dispose()); }
                _msg.ForeColor = Color.FromArgb(22, 101, 52);
                _msg.Text = "✓ 1 枚 送りました（" + DateTime.Now.ToString("H:mm:ss") + "）　" + s.Label();
            }
            catch (Exception x)
            {
                App.Log("印刷: " + x); Dest();
                MessageBox.Show(this, "印刷できませんでした。\n\n" + x.Message, k.Name, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            finally { _busy = false; }
        }

        /* 彫刻原稿の ① 赤・② 黒・試し切り */
        void PlotNow(System.Collections.Generic.Dictionary<string, object> m)
        {
            if (_busy) return;
            _busy = true;
            try
            {
                var job = PlotJob.From(m);
                if (!Plotter.Ready()) { FirstSetup("出力のボタン"); return; }
                var s = PrintSetting.Load(job.Red ? "plot_red" : "plot_blk");
                if (!Plotter.Send(job, s, ask: q => MessageBox.Show(this, q, job.Name, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes))
                { _msg.ForeColor = Color.FromArgb(180, 83, 9); _msg.Text = job.Name + "は 送っていません"; return; }
                _msg.ForeColor = Color.FromArgb(22, 101, 52);
                _msg.Text = "✓ " + job.Name + "を送りました（" + DateTime.Now.ToString("H:mm:ss") + "）　" + job.W.ToString("0.#") + " × " + job.H.ToString("0.#") + " mm ／ " + s.Printer;
            }
            catch (Exception x)
            {
                App.Log("プロッター: " + x); Dest();
                MessageBox.Show(this, "プロッターへ送れませんでした。\n\n" + x.Message, "プロッター", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            finally { _busy = false; }
        }

        /* 今の 画面を 書類の 大きさの PDF に して 絵に する（ブラウザの 印刷と 同じ 見た目） */
        public async Task<System.Collections.Generic.List<Bitmap>> ToPages(DocKind k)
        {
            var p = Web.CoreWebView2.Environment.CreatePrintSettings();
            p.PageWidth = k.W / 25.4; p.PageHeight = k.H / 25.4;
            p.MarginTop = p.MarginBottom = p.MarginLeft = p.MarginRight = 0;
            p.ShouldPrintHeaderAndFooter = false; p.ShouldPrintBackgrounds = true; p.ScaleFactor = 1;
            using (var st = await Web.CoreWebView2.PrintToPdfStreamAsync(p)) return await Printing.Render(st, 1);
        }

        /* ✕：入力の とちゅうなら、ページの「保存していません」の 確かめを 先に 出す */
        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            base.OnFormClosing(e);
            if (e.Cancel || _mayClose || e.CloseReason != CloseReason.UserClosing || Web.CoreWebView2 == null) return;
            /* ページが 固まって 返事を しない とき：10 秒の 間に 3 回 押したら 閉じる */
            if ((DateTime.Now - _closeAt).TotalSeconds > 10) { _closeTry = 0; _closeAt = DateTime.Now; }
            if (++_closeTry >= 3) return;
            e.Cancel = true;
            try { _ = Web.CoreWebView2.ExecuteScriptAsync("window.close()"); }
            catch { e.Cancel = false; }
        }
    }
}
