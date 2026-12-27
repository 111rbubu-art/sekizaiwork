using System;
using System.Threading.Tasks;
using Velopack;

namespace SekizaiWaku
{
    /* 起動の あとと 4 時間ごとに 新しい版を 見て、あれば うらで 取っておく。
       入れ替わるのは つぎに 開いた とき（使っている 最中に 止めない）。 */
    static class Updater
    {
        public static void Start()
        {
            Task.Run(async () =>
            {
                await Task.Delay(5000);
                while (true)
                {
                    try
                    {
                        var m = new UpdateManager(App.UpdateUrl);
                        if (!m.IsInstalled) return;          /* 開発中など、入れた ものでない とき */
                        var u = await m.CheckForUpdatesAsync();
                        if (u != null)
                        {
                            await m.DownloadUpdatesAsync(u);
                            App.Log("新しい版を 取りました " + u.TargetFullRelease.Version);
                            return;
                        }
                    }
                    catch (Exception e) { App.Log("更新の 確かめ: " + e.Message); }
                    await Task.Delay(TimeSpan.FromHours(4));
                }
            });
        }
    }
}
