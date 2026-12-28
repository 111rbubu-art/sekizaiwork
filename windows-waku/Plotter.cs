using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;

namespace SekizaiWaku
{
    /* プロッターへ 送る 1 枚。線は 紙の 左上からの mm */
    public class PlotJob
    {
        public string Name; public bool Red; public double W, H;
        public readonly List<KeyValuePair<char, double[]>> Path = new List<KeyValuePair<char, double[]>>();

        public static PlotJob From(Dictionary<string, object> m)
        {
            var k = (string)m["kind"];
            if (k != "red" && k != "blk" && k != "test") throw new Exception("知らない 出し方です。");
            return new PlotJob
            {
                Name = k == "red" ? "① 赤" : k == "blk" ? "② 黒" : "試し切り", Red = k == "red",
                W = Convert.ToDouble(m["w"], CultureInfo.InvariantCulture), H = Convert.ToDouble(m["h"], CultureInfo.InvariantCulture)
            }.Add((string)m["d"]);
        }

        /* "M x y L x y C x y x y x y Z …"。半端が あれば 送らない */
        public PlotJob Add(string d)
        {
            var t = d.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            for (int i = 0; i < t.Length;)
            {
                char c = t[i++][0]; int n = c == 'M' || c == 'L' ? 2 : c == 'C' ? 6 : c == 'Z' ? 0 : -1;
                if (n < 0 || i + n > t.Length || (Path.Count == 0 && c != 'M')) throw new Exception("線の データが こわれています。");
                var v = new double[n];
                for (int j = 0; j < n; j++) v[j] = double.Parse(t[i++], NumberStyles.Float, CultureInfo.InvariantCulture);
                Path.Add(new KeyValuePair<char, double[]>(c, v));
            }
            return this;
        }

        /* 設定の 窓の 試し切り：10 mm 角・直径 10 mm の 丸・コの字 */
        public static PlotJob Test() => new PlotJob { Name = "試し切り", W = 90, H = 100 }.Add(
            "M 10 10 L 20 10 L 20 20 L 10 20 Z " +
            "M 30 15 C 30 12.2386 32.2386 10 35 10 C 37.7614 10 40 12.2386 40 15 C 40 17.7614 37.7614 20 35 20 C 32.2386 20 30 17.7614 30 15 Z " +
            "M 50 10 L 50 20 L 60 20 L 60 10");
    }

    /* 線の まま（ベクターで）プロッターの ドライバーへ 送る */
    public static class Plotter
    {
        const double PenMm = 0.12;      /* 彫刻原稿の PEN_MM と 同じ。細すぎると プロッターに 届かない */

        [DllImport("gdi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDC(string drv, string dev, string port, byte[] dm);
        [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr h);
        [DllImport("gdi32.dll")] static extern int GetDeviceCaps(IntPtr h, int i);
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct DOCINFO { public int cb; public string name, output, type; public int fw; }
        [DllImport("gdi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDoc(IntPtr h, ref DOCINFO d);
        [DllImport("gdi32.dll", SetLastError = true)] static extern int StartPage(IntPtr h);
        [DllImport("gdi32.dll", SetLastError = true)] static extern int EndPage(IntPtr h);
        [DllImport("gdi32.dll", SetLastError = true)] static extern int EndDoc(IntPtr h);
        [DllImport("gdi32.dll")] static extern int AbortDoc(IntPtr h);
        [DllImport("gdi32.dll")] static extern int SetMapMode(IntPtr h, int m);
        [DllImport("gdi32.dll")] static extern bool SetWindowExtEx(IntPtr h, int x, int y, IntPtr o);
        [DllImport("gdi32.dll")] static extern bool SetViewportExtEx(IntPtr h, int x, int y, IntPtr o);
        [StructLayout(LayoutKind.Sequential)] struct LOGBRUSH { public uint style, color; public IntPtr hatch; }
        [DllImport("gdi32.dll")] static extern IntPtr ExtCreatePen(uint style, uint w, ref LOGBRUSH b, uint n, IntPtr s);
        [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr h, IntPtr o);
        [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
        [DllImport("gdi32.dll")] static extern bool BeginPath(IntPtr h);
        [DllImport("gdi32.dll")] static extern bool EndPath(IntPtr h);
        [DllImport("gdi32.dll")] static extern bool StrokePath(IntPtr h);
        [DllImport("gdi32.dll")] static extern bool CloseFigure(IntPtr h);
        [DllImport("gdi32.dll")] static extern bool MoveToEx(IntPtr h, int x, int y, IntPtr o);
        [DllImport("gdi32.dll")] static extern bool LineTo(IntPtr h, int x, int y);
        [StructLayout(LayoutKind.Sequential)] struct PT { public int x, y; }
        [DllImport("gdi32.dll")] static extern bool PolyBezierTo(IntPtr h, PT[] p, uint n);

        public static bool Ready() => PrintSetting.Load("plot_red")?.Printer != null && PrintSetting.Load("plot_blk")?.Printer != null;
        public static string Label()
        {
            var s = PrintSetting.Load("plot_blk");
            return s == null ? null : s.Printer + " ／ 用紙は" + (s.FixedPaper ? " Mimaki の設定のまま" : "彫刻原稿アプリの設定に合わせる");
        }

        static void Put(byte[] b, int at, int v) { b[at] = (byte)v; b[at + 1] = (byte)(v >> 8); }

        /* ドライバーの 設定に 用紙の 大きさを 入れ、ドライバー自身に 確かめて もらう。saved なしは プリンターの 今の 設定 */
        static byte[] Merge(string printer, byte[] saved, double w, double h, bool paper, int kind, bool ask)
        {
            if (!DevModes.OpenPrinter(printer, out var hp, IntPtr.Zero))
                throw new Exception("プロッター「" + printer + "」が 見つかりません。［印刷先の設定］で 選び直してください。");
            IntPtr i = IntPtr.Zero, o = IntPtr.Zero;
            try
            {
                int size = DevModes.DocumentProperties(IntPtr.Zero, hp, printer, IntPtr.Zero, IntPtr.Zero, 0);
                if (size <= 0) throw new Exception("プロッターの 設定を 読めません。");
                size = Math.Max(size, saved?.Length ?? 0);
                o = Marshal.AllocHGlobal(size);
                if (saved == null)
                {
                    if (DevModes.DocumentProperties(IntPtr.Zero, hp, printer, o, IntPtr.Zero, 2) != 1) throw new Exception("プロッターの 設定を 読めません。");
                    saved = new byte[size]; Marshal.Copy(o, saved, 0, size);
                }
                var b = (byte[])saved.Clone();
                int f = BitConverter.ToInt32(b, 72);
                Put(b, 84, 100); Put(b, 86, 1); f |= 0x10 | 0x100;                  /* 100%・1 枚 */
                if (paper)
                {
                    Put(b, 76, 1); Put(b, 78, Math.Max(0, kind));                   /* たて・寸法で 指定 */
                    Put(b, 80, (int)Math.Round(h * 10)); Put(b, 82, (int)Math.Round(w * 10));
                    f = (f | 1 | 4 | 8) & ~(2 | 0x10000); if (kind >= 0) f |= 2;     /* 用紙の 名前での 指定は 外す */
                    Array.Clear(b, 102, 64);
                }
                Put(b, 72, f); Put(b, 74, f >> 16);
                if (!ask) return b;
                i = Marshal.AllocHGlobal(b.Length); Marshal.Copy(b, 0, i, b.Length);
                if (DevModes.DocumentProperties(IntPtr.Zero, hp, printer, o, i, 2 | 8) != 1) throw new Exception("プロッターが 用紙の 設定を 受けませんでした。");
                var r = new byte[size]; Marshal.Copy(o, r, 0, size); return r;
            }
            finally { if (i != IntPtr.Zero) Marshal.FreeHGlobal(i); if (o != IntPtr.Zero) Marshal.FreeHGlobal(o); DevModes.ClosePrinter(hp); }
        }

        static IntPtr OpenDc(string printer, byte[] dm, out double w, out double h)
        {
            var dc = CreateDC("WINSPOOL", printer, null, dm);
            if (dc == IntPtr.Zero) throw new Exception("プロッター「" + printer + "」に つながりません。");
            w = GetDeviceCaps(dc, 110) * 25.4 / GetDeviceCaps(dc, 88); h = GetDeviceCaps(dc, 111) * 25.4 / GetDeviceCaps(dc, 90);
            return dc;
        }

        /* 送ったら true。用紙の 大きさが 原稿と 合わない ときは ask で 聞き、いいえなら 送らない */
        public static bool Send(PlotJob j, PrintSetting s, Func<string, bool> ask, string toFile = null)
        {
            if (j.W <= 0 || j.H <= 0 || j.W > 3200 || j.H > 3200) throw new Exception("ゴムシートの 大きさ（" + j.W + " × " + j.H + " mm）を 送れません。");
            var saved = string.IsNullOrEmpty(s.DevMode) ? null : Convert.FromBase64String(s.DevMode);
            double pw = 0, ph = 0; var dc = IntPtr.Zero;
            bool Off() => s.FixedPaper ? pw < j.W - 1 || ph < j.H - 1 : Math.Abs(pw - j.W) > 1 || Math.Abs(ph - j.H) > 1;
            try
            {
                /* 寸法での 指定の しかたは ドライバーで 違う。原稿の 大きさに なる ものを 順に さがす
                   （ユーザー定義 256・0・番号なし。前の 3 つは ドライバーに 確かめて もらい、あとは そのまま 渡す） */
                var ways = s.FixedPaper ? new[] { new[] { 0, 1 } } : new[] { new[] { 256, 1 }, new[] { 0, 1 }, new[] { -1, 1 }, new[] { 256, 0 }, new[] { 0, 0 } };
                foreach (var way in ways)
                {
                    if (dc != IntPtr.Zero) { DeleteDC(dc); dc = IntPtr.Zero; }
                    dc = OpenDc(s.Printer, Merge(s.Printer, saved, j.W, j.H, !s.FixedPaper, way[0], way[1] == 1), out pw, out ph);
                    App.Log("プロッターの 用紙 " + way[0] + "/" + way[1] + ": " + pw.ToString("0.0") + "x" + ph.ToString("0.0"));
                    if (!Off()) break;
                }
                App.Log("プロッター: " + j.Name + " 原稿 " + j.W + "x" + j.H + " 用紙 " + pw.ToString("0.0") + "x" + ph.ToString("0.0") + " dpi " + GetDeviceCaps(dc, 88) + " 線 " + j.Path.Count);
                if (Off() && !ask("用紙の大きさが、ゴムシートと違います。\n\nゴムシート　" + j.W.ToString("0.#") + " × " + j.H.ToString("0.#") + " mm\nプロッターの用紙　" + pw.ToString("0.#") + " × " + ph.ToString("0.#") + " mm\n\nこのまま送りますか？")) return false;
                Draw(dc, j, toFile);
                return true;
            }
            finally { if (dc != IntPtr.Zero) DeleteDC(dc); }
        }

        static void Draw(IntPtr dc, PlotJob j, string toFile)
        {
            int dx = GetDeviceCaps(dc, 88), dy = GetDeviceCaps(dc, 90), ox = GetDeviceCaps(dc, 112), oy = GetDeviceCaps(dc, 113);
            int k = Math.Max(1, (int)Math.Ceiling(1000.0 / Math.Min(dx, dy)));     /* あらい ドライバーでも 0.025 mm より 細かく */
            var d = new DOCINFO { cb = Marshal.SizeOf(typeof(DOCINFO)), name = "彫刻原稿 " + j.Name, output = toFile };
            void Must(bool ok) { if (!ok) throw new Exception("送る とちゅうで 止まりました（" + Marshal.GetLastWin32Error() + "）。"); }
            Must(StartDoc(dc, ref d) > 0);
            IntPtr pen = IntPtr.Zero, old = IntPtr.Zero;
            try
            {
                Must(StartPage(dc) > 0);
                if (k > 1) { SetMapMode(dc, 8); SetWindowExtEx(dc, k, k, IntPtr.Zero); SetViewportExtEx(dc, 1, 1, IntPtr.Zero); }
                var b = new LOGBRUSH { color = j.Red ? 0x0000FFu : 0u };           /* BGR：赤 #FF0000／黒 */
                pen = ExtCreatePen(0x10000 | 0x200, (uint)Math.Max(1, Math.Round(PenMm / 25.4 * dx * k)), ref b, 0, IntPtr.Zero);
                Must(pen != IntPtr.Zero); old = SelectObject(dc, pen);
                PT P(double[] v, int i) => new PT { x = (int)Math.Round((v[i] / 25.4 * dx - ox) * k), y = (int)Math.Round((v[i + 1] / 25.4 * dy - oy) * k) };
                bool open = false;
                foreach (var c in j.Path)
                {
                    if (c.Key == 'M')
                    {
                        if (open) { Must(EndPath(dc)); Must(StrokePath(dc)); }
                        Must(BeginPath(dc)); open = true;
                        var p = P(c.Value, 0); Must(MoveToEx(dc, p.x, p.y, IntPtr.Zero));
                    }
                    else if (c.Key == 'L') { var p = P(c.Value, 0); Must(LineTo(dc, p.x, p.y)); }
                    else if (c.Key == 'C') Must(PolyBezierTo(dc, new[] { P(c.Value, 0), P(c.Value, 2), P(c.Value, 4) }, 3));
                    else Must(CloseFigure(dc));
                }
                if (open) { Must(EndPath(dc)); Must(StrokePath(dc)); }
                Must(EndPage(dc) > 0);
                Must(EndDoc(dc) > 0);
            }
            catch { AbortDoc(dc); throw; }
            finally { if (old != IntPtr.Zero) SelectObject(dc, old); if (pen != IntPtr.Zero) DeleteObject(pen); }
        }
    }
}
