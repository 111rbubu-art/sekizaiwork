using System;
using System.Collections.Generic;
using System.IO;
using System.Web.Script.Serialization;

namespace SekizaiWaku
{
    /* 書類の 種類（紙の 大きさは 書類で 決まる） */
    public class DocKind
    {
        public string Id, Name; public double W, H; public string PaperName; public int PaperKind;
        public static readonly DocKind Futo = new DocKind
        { Id = "futo", Name = "封筒", W = 120, H = 235, PaperName = "長形3号", PaperKind = 73 /* DMPAPER_JENV_CHOU3 */ };
        /* プロッター（彫刻原稿）。紙の 大きさは 原稿ごと。設定は 赤（plot_red）と 黒（plot_blk）で 別 */
        public static readonly DocKind Plot = new DocKind { Id = "plot", Name = "プロッター" };
    }

    /* 書類 1 種類ぶんの 印刷先（この PC だけの 設定） */
    public class PrintSetting
    {
        public string Printer { get; set; }
        public int PaperKind { get; set; }        /* 0 ＝ 寸法で 指定 */
        public string PaperName { get; set; }
        public int TrayKind { get; set; }         /* -1 ＝ プリンターに 任せる */
        public string TrayName { get; set; }
        public bool Flip { get; set; }            /* 上下を 逆に */
        public double Dx { get; set; }            /* 右へ mm */
        public double Dy { get; set; }            /* 下へ mm */
        public string DevMode { get; set; }       /* プリンターの 細かい 設定（ドライバーの 窓で 決めた もの） */

        public bool FixedPaper { get; set; }      /* プロッター：ドライバーの 窓で 決めた 用紙の まま 出す */

        static readonly string FilePath = Path.Combine(App.DataDir, "print.json");

        public static Dictionary<string, PrintSetting> LoadAll()
        {
            try
            {
                if (File.Exists(FilePath))
                    return new JavaScriptSerializer().Deserialize<Dictionary<string, PrintSetting>>(File.ReadAllText(FilePath))
                           ?? new Dictionary<string, PrintSetting>();
            }
            catch (Exception e) { App.Log("印刷先の 設定が 読めません: " + e.Message); }
            return new Dictionary<string, PrintSetting>();
        }
        public static PrintSetting Load(string id) => LoadAll().TryGetValue(id, out var s) ? s : null;
        public void Save(string id)
        {
            var all = LoadAll(); all[id] = this;
            var tmp = FilePath + ".tmp";
            File.WriteAllText(tmp, new JavaScriptSerializer().Serialize(all));
            if (File.Exists(FilePath)) File.Replace(tmp, FilePath, null); else File.Move(tmp, FilePath);
        }
        public string Label() => Printer + " ／ " + PaperName + " ／ " + TrayName;
    }
}
