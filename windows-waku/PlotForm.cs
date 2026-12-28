using System;
using System.Drawing;
using System.Drawing.Printing;
using System.Linq;
using System.Windows.Forms;

namespace SekizaiWaku
{
    /* プロッターの 設定（この PC だけ）。Mimaki の 窓の 中で 色ごとに ツールを 選べる ので、設定は 1 つ（赤と 黒は 線の 色で 分かれる） */
    public class PlotForm : Form
    {
        readonly ComboBox _printer = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 330, Margin = new Padding(3, 8, 3, 8) };
        readonly RadioButton _fit = new RadioButton { Text = "彫刻原稿アプリの設定に合わせる", AutoSize = true, Checked = true, Margin = new Padding(3, 8, 3, 0) };
        readonly RadioButton _fix = new RadioButton { Text = "Mimaki の設定で選んだ用紙のまま", AutoSize = true, Margin = new Padding(3, 2, 3, 8) };
        readonly Label _st = St();
        string _dev; bool _loading;

        static Label St() => new Label { AutoSize = true, Margin = new Padding(8, 12, 0, 0) };
        static Button Btn(string t, EventHandler h) { var b = new Button { Text = t, AutoSize = true, Padding = new Padding(10, 4, 10, 4) }; b.Click += h; return b; }

        public PlotForm()
        {
            Text = "印刷先の設定（プロッター・この PC）";
            Font = new Font("Yu Gothic UI", 10.5f); AutoScaleMode = AutoScaleMode.Font;
            FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false; ShowInTaskbar = false;
            StartPosition = FormStartPosition.CenterParent; ClientSize = new Size(600, 370); BackColor = Color.White;

            var t = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(18, 14, 18, 10), AutoSize = true };
            t.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 150)); t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            void Row(string l, Color c, Control x) { t.Controls.Add(new Label { Text = l, ForeColor = c, AutoSize = true, Margin = new Padding(3, 12, 3, 3) }); t.Controls.Add(x); }
            FlowLayoutPanel Flow(FlowDirection d, params Control[] c) { var f = new FlowLayoutPanel { AutoSize = true, WrapContents = false, FlowDirection = d, Margin = new Padding(0, 3, 0, 3) }; f.Controls.AddRange(c); return f; }
            Row("プロッター", ForeColor, _printer);
            Row("Mimaki の設定", ForeColor, Flow(FlowDirection.LeftToRight, Btn("設定を開く…", (o, e) => Edit()), _st));
            Row("ツール", ForeColor, Flow(FlowDirection.TopDown,
                new Label { Text = "① 赤の線 ＝ ペン", ForeColor = Color.FromArgb(198, 40, 40), AutoSize = true, Margin = new Padding(3, 9, 3, 2) },
                new Label { Text = "② 黒の線 ＝ カッター", AutoSize = true, Margin = new Padding(3, 2, 3, 2) },
                new Label { Text = "「設定を開く…」の中で選びます", ForeColor = Color.DimGray, AutoSize = true, Margin = new Padding(3, 2, 3, 6) }));
            Row("用紙", ForeColor, Flow(FlowDirection.TopDown, _fit, _fix));
            Controls.Add(t);

            var foot = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, AutoSize = true, Padding = new Padding(12), BackColor = Color.FromArgb(238, 242, 247) };
            var ok = Btn("保存", (o, e) => { if (Save()) { DialogResult = DialogResult.OK; Close(); } });
            ok.BackColor = Color.FromArgb(26, 90, 154); ok.ForeColor = Color.White; ok.FlatStyle = FlatStyle.Flat;
            var no = Btn("やめる", (o, e) => Close()); CancelButton = no;
            foot.Controls.AddRange(new Control[] { ok, no, Btn("試し切り", TestCut) });
            Controls.Add(foot);

            /* 条件は その 機械の もの なので、プロッターを 変えたら 決め直し */
            _printer.SelectedIndexChanged += (o, e) => { if (_loading) return; _dev = null; Show2(); };
            _loading = true;
            foreach (string p in PrinterSettings.InstalledPrinters) _printer.Items.Add(p);
            var r = PrintSetting.Load("plot_red"); var b = PrintSetting.Load("plot_blk");
            _printer.SelectedItem = b?.Printer ?? _printer.Items.Cast<string>().FirstOrDefault(p => p.IndexOf("MIMAKI", StringComparison.OrdinalIgnoreCase) >= 0);
            /* v1.2.2 までは 赤と 黒で 別に 覚えた。ちがう 中身なら 決め直して もらう */
            if (_printer.SelectedItem != null && b != null) { _dev = r?.DevMode == b.DevMode ? b.DevMode : null; _fix.Checked = b.FixedPaper; }
            _loading = false; Show2();
        }

        void Show2()
        {
            _st.Text = _dev == null ? "Windows の設定のまま" : "✓ このアプリ用に設定済み";
            _st.ForeColor = _dev == null ? Color.DimGray : Color.FromArgb(22, 101, 52);
        }
        void Warn(string s) => MessageBox.Show(this, s, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        PrintSetting Now() => new PrintSetting { Printer = (string)_printer.SelectedItem, DevMode = _dev, FixedPaper = _fix.Checked, TrayKind = -1 };

        void Edit()
        {
            if (_printer.SelectedItem == null) { Warn("プロッターを選んでください。"); return; }
            try
            {
                using (var pd = new PrintDocument())
                {
                    pd.PrinterSettings.PrinterName = (string)_printer.SelectedItem;
                    DevModes.Apply(pd, _dev);
                    var v = DevModes.Edit(Handle, pd); if (v == null) return;
                    _dev = v; Show2();
                }
            }
            catch (Exception x) { App.Log("プロッターの設定: " + x); Warn(x.Message); }
        }

        void TestCut(object o, EventArgs e)
        {
            if (_printer.SelectedItem == null) { Warn("プロッターを選んでください。"); return; }
            if (MessageBox.Show(this, "黒の線（カッター）で、10 mm の四角・丸・コの字を切ります。\nいらないシートを入れましたか？", "試し切り", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
            try { Plotter.Send(PlotJob.Test(), Now(), q => MessageBox.Show(this, q, "試し切り", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes); }
            catch (Exception x) { App.Log("試し切り: " + x); Warn(x.Message); }
        }

        bool Save()
        {
            if (_printer.SelectedItem == null) { Warn("プロッターを選んでください。"); return false; }
            try { Now().Save("plot_red"); Now().Save("plot_blk"); return true; }
            catch (Exception x) { Warn("保存できませんでした。\n" + x.Message); return false; }
        }
    }
}
