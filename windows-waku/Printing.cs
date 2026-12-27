using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Printing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Windows.Data.Pdf;
using Windows.Storage.Streams;

namespace SekizaiWaku
{
    public static class Printing
    {
        const int Dpi = 600;
        static int Hi(double mm) => (int)Math.Round(mm / 25.4 * 100);   /* 1/100 インチ */

        /* ---- 用紙・トレー ---- */
        public static List<PaperSize> Papers(PrinterSettings ps, DocKind k)
        {
            var l = new List<PaperSize>();
            foreach (PaperSize p in ps.PaperSizes)
                if ((int)p.RawKind == k.PaperKind || (Math.Abs(p.Width - Hi(k.W)) <= 8 && Math.Abs(p.Height - Hi(k.H)) <= 8)) l.Add(p);
            /* プリンターに 同じ 大きさの 用紙が 無い ときの ため、寸法での 指定も いつも 選べる */
            l.Add(new PaperSize(k.PaperName + "（寸法で指定 " + k.W + "×" + k.H + "）", Hi(k.W), Hi(k.H)));
            return l;
        }

        static PaperSize FindPaper(PrinterSettings ps, DocKind k, PrintSetting s)
        {
            var l = Papers(ps, k);
            return (s.PaperKind != 0 ? l.FirstOrDefault(p => p.RawKind == s.PaperKind) : null) ?? l[l.Count - 1];
        }

        /* ---- PDF を 絵に（Windows に 入っている しくみ） ---- */
        public static async Task<List<Bitmap>> Render(Stream pdf, int maxPages)
        {
            var ms = new MemoryStream(); await pdf.CopyToAsync(ms); ms.Position = 0;
            var doc = await PdfDocument.LoadFromStreamAsync(ms.AsRandomAccessStream());
            var r = new List<Bitmap>();
            for (uint i = 0; i < doc.PageCount && i < maxPages; i++)
                using (var pg = doc.GetPage(i))
                using (var o = new InMemoryRandomAccessStream())
                {
                    await pg.RenderToStreamAsync(o, new PdfPageRenderOptions
                    {
                        DestinationWidth = (uint)Math.Round(pg.Size.Width / 96 * Dpi),
                        DestinationHeight = (uint)Math.Round(pg.Size.Height / 96 * Dpi)
                    });
                    o.Seek(0);
                    using (var st = o.AsStreamForRead()) using (var b = new Bitmap(st)) r.Add(new Bitmap(b));
                }
            return r;
        }

        /* ---- 刷る（確認の 窓は 出さない） ---- */
        public static void Print(List<Bitmap> pages, DocKind k, PrintSetting s, string toFile = null)
        {
            using (var pd = new PrintDocument())
            {
                pd.DocumentName = k.Name;
                pd.PrintController = new StandardPrintController();
                pd.PrinterSettings.PrinterName = s.Printer;
                if (!pd.PrinterSettings.IsValid)
                    throw new Exception("プリンター「" + s.Printer + "」が 見つかりません。［印刷先の設定］で 選び直してください。");
                DevModes.Apply(pd, s.DevMode);
                pd.PrinterSettings.Copies = 1;
                pd.PrinterSettings.Duplex = Duplex.Simplex;
                if (toFile != null) { pd.PrinterSettings.PrintToFile = true; pd.PrinterSettings.PrintFileName = toFile; }
                var d = pd.DefaultPageSettings;
                d.Landscape = false;
                d.PaperSize = FindPaper(pd.PrinterSettings, k, s);
                if (s.TrayKind >= 0)
                {
                    var t = pd.PrinterSettings.PaperSources.Cast<PaperSource>()
                        .FirstOrDefault(x => x.RawKind == s.TrayKind && x.SourceName == s.TrayName)
                        ?? pd.PrinterSettings.PaperSources.Cast<PaperSource>().FirstOrDefault(x => x.RawKind == s.TrayKind);
                    if (t == null) throw new Exception("トレー「" + s.TrayName + "」が 見つかりません。［印刷先の設定］で 選び直してください。");
                    d.PaperSource = t;
                }
                d.Margins = new Margins(0, 0, 0, 0);
                pd.OriginAtMargins = false;
                int n = 0;
                pd.PrintPage += (o, e) =>
                {
                    var g = e.Graphics;
                    g.PageUnit = GraphicsUnit.Millimeter;
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.PixelOffsetMode = PixelOffsetMode.Half;
                    /* 描く 原点は「刷れる 範囲の 角」なので、紙の 角へ 戻す */
                    g.TranslateTransform((float)(-e.PageSettings.HardMarginX * 0.254 + s.Dx), (float)(-e.PageSettings.HardMarginY * 0.254 + s.Dy));
                    if (s.Flip) { g.TranslateTransform((float)k.W, (float)k.H); g.RotateTransform(180); }
                    g.DrawImage(pages[n], new RectangleF(0, 0, (float)k.W, (float)k.H));
                    e.HasMorePages = ++n < pages.Count;
                };
                pd.Print();
            }
        }

        /* 試し印刷の 絵：紙の 端から 10 mm の 枠と 上の 向き */
        public static Bitmap Sample(DocKind k)
        {
            var b = new Bitmap((int)(k.W / 25.4 * Dpi), (int)(k.H / 25.4 * Dpi)); b.SetResolution(Dpi, Dpi);
            using (var g = Graphics.FromImage(b))
            using (var p = new Pen(Color.Black, 0.3f))
            using (var f = new Font("Yu Gothic UI", 14)) using (var f2 = new Font("Yu Gothic UI", 9))
            using (var c = new StringFormat { Alignment = StringAlignment.Center })
            {
                g.Clear(Color.White); g.PageUnit = GraphicsUnit.Millimeter;
                g.DrawRectangle(p, 10, 10, (float)k.W - 20, (float)k.H - 20);
                g.DrawString("▲ 上", f, Brushes.Black, new RectangleF(0, 14, (float)k.W, 10), c);
                g.DrawString(k.Name + "の試し印刷\n" + k.PaperName + "　" + k.W + " × " + k.H + " mm\n\n枠が紙の端から 10 mm なら合っています",
                    f2, Brushes.Black, new RectangleF(0, (float)k.H / 2 - 15, (float)k.W, 40), c);
            }
            return b;
        }
    }

    /* プリンターの 会社が 作った 設定の 窓（用紙の 種類「封筒」など）と その 中身の 控え */
    public static class DevModes
    {
        [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
        internal static extern bool OpenPrinter(string name, out IntPtr h, IntPtr def);
        [DllImport("winspool.drv", SetLastError = true)] internal static extern bool ClosePrinter(IntPtr h);
        [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
        internal static extern int DocumentProperties(IntPtr hwnd, IntPtr h, string name, IntPtr o, IntPtr i, int mode);
        [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint f, UIntPtr n);
        [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr h);
        [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr h);
        [DllImport("kernel32.dll")] static extern IntPtr GlobalFree(IntPtr h);
        [DllImport("kernel32.dll")] static extern UIntPtr GlobalSize(IntPtr h);

        static IntPtr ToHandle(byte[] b)
        {
            var h = GlobalAlloc(0x42, (UIntPtr)(ulong)b.Length); var p = GlobalLock(h);
            Marshal.Copy(b, 0, p, b.Length); GlobalUnlock(h); return h;
        }

        public static void Apply(PrintDocument pd, string saved)
        {
            if (string.IsNullOrEmpty(saved)) return;
            var h = ToHandle(Convert.FromBase64String(saved));
            try { pd.PrinterSettings.SetHdevmode(h); pd.DefaultPageSettings.SetHdevmode(h); }
            finally { GlobalFree(h); }
        }

        /* 今 選んでいる 用紙・トレーを 入れた 状態で 窓を 開く。キャンセルは null */
        public static string Edit(IntPtr owner, PrintDocument pd)
        {
            var name = pd.PrinterSettings.PrinterName;
            var hin = pd.PrinterSettings.GetHdevmode(pd.DefaultPageSettings);
            if (!OpenPrinter(name, out var hp, IntPtr.Zero)) { GlobalFree(hin); throw new Exception("プリンター「" + name + "」を 開けません。"); }
            var buf = IntPtr.Zero;
            try
            {
                int size = DocumentProperties(owner, hp, name, IntPtr.Zero, IntPtr.Zero, 0);
                if (size <= 0) throw new Exception("プリンターの 設定を 読めません。");
                size = Math.Max(size, (int)GlobalSize(hin));
                buf = Marshal.AllocHGlobal(size);
                var pin = GlobalLock(hin);
                int r = DocumentProperties(owner, hp, name, buf, pin, 2 | 4 | 8);   /* 出す｜窓｜入れる */
                GlobalUnlock(hin);
                if (r != 1) return null;
                var b = new byte[size]; Marshal.Copy(buf, b, 0, size);
                return Convert.ToBase64String(b);
            }
            finally { if (buf != IntPtr.Zero) Marshal.FreeHGlobal(buf); ClosePrinter(hp); GlobalFree(hin); }
        }
    }
}
