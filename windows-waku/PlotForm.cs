using System;
using System.Drawing;
using System.Drawing.Printing;
using System.Linq;
using System.Windows.Forms;

namespace SekizaiWaku
{
    /* プロッターの 設定（この PC だけ）。赤＝ペン・黒＝カッターの 条件は Mimaki の 窓で 決めて 別々に 覚える */
    public class PlotForm : Form
    {
        readonly ComboBox _printer = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 330, Margin = new Padding(3, 8, 3, 8) };
        readonly RadioButton _fit = new RadioButton { Text = "彫刻原稿アプリの設定に合わせる", AutoSize = true, Checked = true, Margin = new Padding(3, 8, 3, 0) };
        readonly RadioButton _fix = new RadioButton { Text = "Mimaki の設定で選んだ用紙のまま", AutoSize = true, Margin = new Padding(3, 2, 3, 8) };
        readonly Label _redSt = St(), _blkSt = St();
        string _red, _blk; bool _loading;

        static Label St() => new Label { AutoSize = true, Margin = new Padding(8, 12, 0, 0) };
        static Button Btn(string t, EventHandler h) { var b = new Button { Text = t, AutoSize = true, Padding = new Padding(10, 4, 10, 4) }; b.Click += h; return b; }

        public PlotForm()
        {
            Text = "印刷先の設定（プロッター・この PC）";
            Font = new Font("Yu Gothic UI", 10.5f); AutoScaleMode = AutoScaleMode.Font;
            FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false; ShowInTaskbar = false;
            StartPosition = FormStartPosition.CenterParent; ClientSize = new Size(600, 350); BackColor = Color.White;

            var t = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(18, 14, 18, 10), AutoSize = true };
            t.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 150)); t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            void Row(string l, Color c, Control x) { t.Controls.Add(new Label { Text = l, ForeColor = c, AutoSize = true, Margin = new Padding(3, 12, 3, 3) }); t.Controls.Add(x); }
            FlowLayoutPanel Flow(FlowDirection d, params Control[] c) { var f = new FlowLayoutPanel { AutoSize = true, WrapContents = false, FlowDirection = d, Margin = new Padding(0, 3, 0, 3) }; f.Controls.AddRange(c); return f; }
            Row("プロッター", ForeColor, _printer);
            Row("① 赤（ペン）", Color.FromArgb(198, 40, 40), Flow(FlowDirection.LeftToRight, Btn("Mimaki の設定を開く…", (o, e) => Edit(true)), _redSt));
            Row("② 黒（カッター）", ForeColor, Flow(FlowDirection.LeftToRight, Btn("Mimaki の設定を開く…", (o, e) => Edit(false)), _blkSt));
            Row("用紙", ForeColor, Flow(FlowDirection.TopDown, _fit, _fix));
            Controls.Add(t);

            var foot = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, AutoSize = true, Padding = new Padding(12), BackColor = Color.FromArgb(238, 242, 247) };
            var ok = Btn("保存", (o, e) => { if (Save()) { DialogResult = DialogResult.OK; Close(); } });
            ok.BackColor = Color.FromArgb(26, 90, 154); ok.ForeColor = Color.White; ok.FlatStyle = FlatStyle.Flat;
            var no = Btn("やめる", (o, e) => Close()); CancelButton = no;
            foot.Controls.AddRange(new Control[] { ok, no, Btn("試し切り", TestCut) });
            Controls.Add(foot);

            /* 条件は その 機械の もの なので、プロッターを 変えたら 決め直し */
            _printer.SelectedIndexChanged += (o, e) => { if (_loading) return; _red = _blk = null; Show2(); };
            _loading = true;
            foreach (string p in PrinterSettings.InstalledPrinters) _printer.Items.Add(p);
            var r = PrintSetting.Load("plot_red"); var b = PrintSetting.Load("plot_blk");
            _printer.SelectedItem = b?.Printer ?? _printer.Items.Cast<string>().FirstOrDefault(p => p.IndexOf("MIMAKI", StringComparison.OrdinalIgnoreCase) >= 0);
            if (_printer.SelectedItem != null && b != null) { _red = r?.DevMode; _blk = b.DevMode; _fix.Checked = b.FixedPaper; }
            _loading = false; Show2();
        }

        void Show2()
        {
            void One(Label l, string v) { l.Text = v == null ? "まだ決めていません" : "✓ 設定済み"; l.ForeColor = v == null ? Color.FromArgb(180, 83, 9) : Color.FromArgb(22, 101, 52); }
            One(_redSt, _red); One(_blkSt, _blk);
        }
        void Warn(string s) => MessageBox.Show(this, s, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        PrintSetting Now(string dev) => new PrintSetting { Printer = (string)_printer.SelectedItem, DevMode = dev, FixedPaper = _fix.Checked, TrayKind = -1 };

        void Edit(bool red)
        {
            if (_printer.SelectedItem == null) { Warn("プロッターを選んでください。"); return; }
            try
            {
                using (var pd = new PrintDocument())
                {
                    pd.PrinterSettings.PrinterName = (string)_printer.SelectedItem;
                    DevModes.Apply(pd, red ? _red : _blk);
                    var v = DevModes.Edit(Handle, pd); if (v == null) return;
                    if (red) _red = v; else _blk = v;
                    Show2();
                }
            }
            catch (Exception x) { App.Log("プロッターの設定: " + x); Warn(x.Message); }
        }

        void TestCut(object o, EventArgs e)
        {
            if (_blk == null) { Warn("先に ② 黒（カッター）の設定を決めてください。"); return; }
            if (MessageBox.Show(this, "② 黒の設定で、10 mm の四角・丸・コの字を切ります。\nいらないシートを入れましたか？", "試し切り", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
            try { Plotter.Send(PlotJob.Test(), Now(_blk), q => MessageBox.Show(this, q, "試し切り", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes); }
            catch (Exception x) { App.Log("試し切り: " + x); Warn(x.Message); }
        }

        bool Save()
        {
            if (_printer.SelectedItem == null) { Warn("プロッターを選んでください。"); return false; }
            if (_red == null || _blk == null) { Warn("① 赤と ② 黒の両方で「Mimaki の設定を開く…」を押し、ツールなどを決めてください。"); return false; }
            try { Now(_red).Save("plot_red"); Now(_blk).Save("plot_blk"); return true; }
            catch (Exception x) { Warn("保存できませんでした。\n" + x.Message); return false; }
        }
    }
}
