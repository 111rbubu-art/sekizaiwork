# Windows 枠アプリ（石材業務アプリ）

業務アプリ（Web）を そのまま 開く Windows の アプリ。印刷だけ 枠が 受け持つ。

- 中身は `https://111rbubu-art.github.io/sekizaiwork/`。Web を 直せば 枠は そのままで 新しくなる
- 封筒（`envelope.html`）の［印刷］→ 決めた プリンター・用紙・トレーへ 確認の窓なしで 送る（`inject.js` で `window.print` を 置きかえ。ブラウザ・スマホは 今までどおり）
- プロッター（`chokoku-genko.html` の ① 赤・② 黒・試し切り）：`inject.js` が 画面の SVG を mm の 線（M・L・C・Z）に して 渡し、`Plotter.cs` が GDI の 線の まま ドライバーへ（絵に しない）。ドライバーの 設定（DEVMODE）は 1 つ。ツールは ドライバーの 中で 色ごと（赤＝ペン・黒＝カッター）。開いて いなければ Windows の 設定の まま。用紙は 原稿の 大きさ。ドライバーが 受けず 違う 大きさに なる ときは 送る 前に 聞く。読めない 形が あれば 今までの 印刷の 窓に 戻る
- PC の PDF：`SekizaiGyomu.exe ファイル.pdf` で `pdfview.html` を 開き、ファイルを 渡す（`CreateWebFileSystemFileHandle` → `inject.js` の `launchQueue`）。上書き保存は 同じ ファイルへ。Windows への 登録は `PdfAssoc.cs`
- 書類を 足すとき：`inject.js` の `KIND`・`BrowserForm.KindOf`・`PrintSetting.cs` の `DocKind`
- 設定・ログインは PC ごとに `%LocalAppData%\SekizaiGyomuData`（`print.json`・`log.txt`）。本体は `%LocalAppData%\SekizaiGyomu`（更新で 入れ替わる）
- Google の ログインは アプリの 中の 画面では 認められない → ブラウザで 開く
- 更新：起動の 5 秒後と 4 時間ごとに 見て 取っておき、つぎに 開いたとき 入れ替わる（置き場所は `Program.cs` の `UpdateUrl`）
