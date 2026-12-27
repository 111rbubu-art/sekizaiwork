using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Printing;
using System.Linq;
using System.Windows.Forms;

namespace SekizaiWaku
{
    /* 印刷先の 設定（この PC だけ） */
    public class SettingsForm : Form
    {
        class Item { public string Text; public object V; public override string ToString() => Text; }

        readonly DocKind _k;
        readonly ComboBox _printer = Combo(), _paper = Combo(), _tray = Combo();
        readonly CheckBox _flip = new CheckBox { Text = "上下を逆にする", AutoSize = true };
        readonly NumericUpDown _dx = Num(), _dy = Num();
        readonly Label _dev = new Label { AutoSize = true, ForeColor = Color.DimGray, Margin = new Padding(8, 9, 0, 0) };
        string _devmode;
        bool _loading;

        static ComboBox Combo() => new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Dock = DockStyle.Fill, Margin = new Padding(3, 6, 3, 6) };
        static NumericUpDown Num() => new NumericUpDown { DecimalPlaces = 1, Increment = 0.5m, Minimum = -50, Maximum = 50, Width = 70 };
        static Button Btn(string t, EventHandler h) { var b = new Button { Text = t, AutoSize = true, Padding = new Padding(10, 4, 10, 4) }; b.Click += h; return b; }

        public SettingsForm(DocKind k)
        {
            _k = k;
            Text = "印刷先の設定（" + k.Name + "・この PC）";
            Font = new Font("Yu Gothic UI", 10.5f);
            AutoScaleMode = AutoScaleMode.Font;
            FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false; ShowInTaskbar = false;
            StartPosition = FormStartPosition.CenterParent; ClientSize = new Size(560, 400); BackColor = Color.White;

            var t = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(18, 14, 18, 10), AutoSize = true };
            t.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 110)); t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            void Row(string l, Control c) { t.Controls.Add(new Label { Text = l, AutoSize = true, Margin = new Padding(3, 10, 3, 3) }); t.Controls.Add(c); }
            FlowLayoutPanel Flow(params Control[] c) { var f = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0, 3, 0, 3) }; f.Controls.AddRange(c); return f; }
            Label Lb(string s) => new Label { Text = s, AutoSize = true, Margin = new Padding(3, 6, 3, 3) };
            Row("プリンター", _printer); Row("用紙", _paper); Row("トレー", _tray);
            Row("詳しい設定", Flow(Btn("プリンターの設定を開く…", EditDev), _dev));
            _flip.Margin = new Padding(3, 8, 3, 3);
            Row("向き", _flip);
            Row("位置", Flow(Lb("右へ"), _dx, Lb("mm　　下へ"), _dy, Lb("mm")));
            Controls.Add(t);

            var foot = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, AutoSize = true, Padding = new Padding(12), BackColor = Color.FromArgb(238, 242, 247) };
            var ok = Btn("保存", (o, e) => { if (Save()) { DialogResult = DialogResult.OK; Close(); } });
            ok.BackColor = Color.FromArgb(26, 90, 154); ok.ForeColor = Color.White; ok.FlatStyle = FlatStyle.Flat;
            var no = Btn("やめる", (o, e) => Close()); CancelButton = no;
            foot.Controls.AddRange(new Control[] { ok, no, Btn("試し印刷", TestPrint) });
            Controls.Add(foot);

            _printer.SelectedIndexChanged += (o, e) => { if (_loading) return; _devmode = null; FillPrinter(null); };
            LoadNow();
        }

        void LoadNow()
        {
            _loading = true;
            var s = PrintSetting.Load(_k.Id);
            foreach (string p in PrinterSettings.InstalledPrinters) _printer.Items.Add(p);
            var want = s?.Printer ?? new PrinterSettings().PrinterName;
            _printer.SelectedItem = want;
            if (_printer.SelectedIndex < 0 && s == null && _printer.Items.Count > 0) _printer.SelectedIndex = 0;
            if (s != null) { _devmode = s.DevMode; _flip.Checked = s.Flip; _dx.Value = (decimal)s.Dx; _dy.Value = (decimal)s.Dy; }
            _loading = false;
            FillPrinter(s);
        }

        /* 選んだ プリンターの 用紙・トレーを 並べる */
        void FillPrinter(PrintSetting s)
        {
            _paper.Items.Clear(); _tray.Items.Clear();
            _dev.Text = _devmode == null ? "" : "✓ 設定済み";
            if (_printer.SelectedItem == null) return;
            var ps = new PrinterSettings { PrinterName = (string)_printer.SelectedItem };
            foreach (var p in Printing.Papers(ps, _k)) _paper.Items.Add(new Item { Text = p.PaperName, V = p });
            _tray.Items.Add(new Item { Text = "プリンターに任せる" });
            foreach (PaperSource x in ps.PaperSources) _tray.Items.Add(new Item { Text = x.SourceName, V = x });
            Pick(_paper, i => s != null && ((PaperSize)i.V).RawKind == s.PaperKind);
            if (s != null && s.PaperKind == 0) _paper.SelectedIndex = _paper.Items.Count - 1;
            /* はじめて 決める ときは 手差しを 先に 選んで おく（封筒は 手差し） */
            Pick(_tray, i => i.V is PaperSource t && (s != null ? t.RawKind == s.TrayKind && t.SourceName == s.TrayName : t.SourceName.Contains("手差し")));
        }
        static void Pick(ComboBox c, Func<Item, bool> f)
        {
            var it = c.Items.Cast<Item>().FirstOrDefault(f);
            if (it != null) c.SelectedItem = it; else if (c.Items.Count > 0) c.SelectedIndex = 0;
        }

        PrintSetting Now()
        {
            if (_printer.SelectedItem == null) { MessageBox.Show(this, "プリンターを選んでください。", Text); return null; }
            var p = (PaperSize)((Item)_paper.SelectedItem).V; var t = ((Item)_tray.SelectedItem).V as PaperSource;
            bool custom = _paper.SelectedIndex == _paper.Items.Count - 1;
            return new PrintSetting
            {
                Printer = (string)_printer.SelectedItem, PaperKind = custom ? 0 : p.RawKind, PaperName = custom ? _k.PaperName : p.PaperName,
                TrayKind = t?.RawKind ?? -1, TrayName = t?.SourceName ?? "トレーは任せる",
                Flip = _flip.Checked, Dx = (double)_dx.Value, Dy = (double)_dy.Value, DevMode = _devmode
            };
        }

        void EditDev(object o, EventArgs e)
        {
            var s = Now(); if (s == null) return;
            try
            {
                using (var pd = new PrintDocument())
                {
                    pd.PrinterSettings.PrinterName = s.Printer;
                    DevModes.Apply(pd, _devmode);
                    pd.DefaultPageSettings.PaperSize = (PaperSize)((Item)_paper.SelectedItem).V;
                    if (((Item)_tray.SelectedItem).V is PaperSource ts) pd.DefaultPageSettings.PaperSource = ts;
                    var r = DevModes.Edit(Handle, pd);
                    if (r == null) return;
                    _devmode = r;
                    /* 窓の 中で 用紙・トレーを 変えて いたら 上の 欄も 合わせる */
                    DevModes.Apply(pd, r);
                    var np = pd.DefaultPageSettings.PaperSize; var nt = pd.DefaultPageSettings.PaperSource;
                    var ip = _paper.Items.Cast<Item>().FirstOrDefault(i => ((PaperSize)i.V).RawKind == np.RawKind && np.RawKind != 0); if (ip != null) _paper.SelectedItem = ip;
                    var it = _tray.Items.Cast<Item>().FirstOrDefault(i => i.V is PaperSource x && x.RawKind == nt.RawKind); if (it != null) _tray.SelectedItem = it;
                    _dev.Text = "✓ 設定済み";
                }
            }
            catch (Exception x) { App.Log("詳しい設定: " + x); MessageBox.Show(this, x.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        void TestPrint(object o, EventArgs e)
        {
            var s = Now(); if (s == null) return;
            try { using (var b = Printing.Sample(_k)) Printing.Print(new List<Bitmap> { b }, _k, s); }
            catch (Exception x) { App.Log("試し印刷: " + x); MessageBox.Show(this, x.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        bool Save()
        {
            var s = Now(); if (s == null) return false;
            try { s.Save(_k.Id); return true; }
            catch (Exception x) { MessageBox.Show(this, "保存できませんでした。\n" + x.Message, Text); return false; }
        }
    }
}
