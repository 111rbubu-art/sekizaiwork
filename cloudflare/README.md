# Cloudflare で 並べて 立ち上げる 手順

今の 場所（GitHub Pages：`https://111rbubu-art.github.io/sekizaiwork/`）は そのまま 動かした まま、
Cloudflare Pages に 同じ アプリを 出し、Cloudflare Access で **会社の 人だけ** 開ける ように する。
新しい 場所で 全部 動くのを 確かめてから、最後に GitHub の リポジトリを 非公開に する。

以下の URL は プロジェクト名を `sekizaiwork` に した 場合の 例（`https://sekizaiwork.pages.dev`）。
名前が 取られて いて 別の 名前に なったら、その URL に 読みかえる（アプリの 直しが 要る 所は ①〜⑤ の 中だけ）。

## ① Cloudflare Pages を 作る（5 分）
1. Cloudflare に ログイン →［Workers & Pages］→［作成］→［Pages］→［Git に 接続］
2. GitHub を つなぎ、リポジトリ `111rbubu-art/sekizaiwork` **だけ** を 選ぶ
3. 設定
   - プロジェクト名：`sekizaiwork`
   - 本番の ブランチ：`main`
   - フレームワーク：なし
   - ビルドの コマンド：`bash cloudflare/build.sh`
   - 出力の フォルダー：`_cf`
4.［保存して デプロイ］。できたら `https://sekizaiwork.pages.dev/sekizaiwork/` で 開く

これで main に push する たびに 自動で 出る（今の GitHub Pages にも 今まで どおり 出る）。

## ② Cloudflare Access で 鍵を かける（10 分・無料は 50 人まで）
1. Cloudflare の［Zero Trust］を 開く（初めてなら チーム名を 決め、Free プランを 選ぶ）
2.［設定 › 認証］で ログインの 方法を 足す
   - かんたん：**ワンタイム PIN**（会社の メールに 届く 数字で 入る）
   - あとで：Microsoft Entra ID（会社の Microsoft アカウントで 入る。Azure で アプリ登録が 要る）
3.［Access › アプリケーション］→［追加］→［セルフホスト］
   - ドメイン：`sekizaiwork.pages.dev` と `*.sekizaiwork.pages.dev`（ブランチの 試しの URL も 守る）
   - セッションの 長さ：1 か月
   - ポリシー：許可 ／ 会社の メールの ドメインで 終わる（または 1 人ずつ メールを 入れる）
4. スマホの 別の ブラウザーなど、ログイン して いない 所で 開いて、ログイン画面が 出る ことを 確かめる

## ③ Microsoft（Azure）に 新しい 戻り先を 足す
Azure ポータル › アプリの 登録 › 業務アプリ（クライアント ID `f6d7ca4a-…`。業務アプリ・勤怠・墓地マップ 共通）› 認証 › シングルページ アプリケーションの リダイレクト URI に 足す：
- `https://sekizaiwork.pages.dev/sekizaiwork/`
- `https://sekizaiwork.pages.dev/sekizaiwork/kintai/`

今の github.io の URI は 消さない（並べて 使う 間は 両方 要る）。

## ④ Google カレンダーの 連携に 足す（使って いる 場合）
Google Cloud › API と サービス › 認証情報 › OAuth クライアント：
- 承認済みの JavaScript 生成元：`https://sekizaiwork.pages.dev`
- 承認済みの リダイレクト URI：`https://sekizaiwork.pages.dev/sekizaiwork/index_b` と `https://sekizaiwork.pages.dev/sekizaiwork/index` と `https://sekizaiwork.pages.dev/sekizaiwork/`
  （Cloudflare は `.html` を 付けない URL に する ため）

## ⑤ さくらの 受け口に 新しい 場所を 足す
お客様確認・外注ポータルへ 送る ため。
- `www/kakunin/upload.php` を リポジトリの `kakunin-portal/upload.php` に 差しかえ
- 外注先ごとの `www/gaichu/<外注先>/upload.php` を `gaichu-portal/upload.php`（v19）に 差しかえ
- それぞれ 同じ フォルダーに `.htorigins` を 作り、1 行 `https://sekizaiwork.pages.dev` と 書く
  （`.ht` で 始まる ファイルは 外から 読めない。FTP ソフトは 隠しファイルを 表示に して 確かめる）

AI チャット（Ollama）を 使う なら、Ollama の `OLLAMA_ORIGINS` が `*` で なければ 新しい URL を 足す。

## ⑥ 各端末の 引き継ぎ（1 台 1 分）
1. 新しい 場所の `https://sekizaiwork.pages.dev/sekizaiwork/ikou.html` を 開く（アプリより 先に）
2.［前の 場所から 引き継ぐ］→ 開いた 小さい 窓で［送る］
   - 下書き・設定（localStorage）と、石目の 写真・見本図面・フォントの 写し（IndexedDB）を 写す
   - サインインの 記録と、作り直せる 一覧の 写しは 写さない
   - 窓が 開かない 端末は 前の 場所で［ファイルに 書き出す］→ 新しい 場所で［ファイルから 読む］
3. アプリを 開いて サインイン。ホーム画面の ショートカットを 新しい URL で 作り直す

## ⑦ 試して 良ければ 切り替え
- 全員が 新しい URL で 使える ことを 確かめる（サインイン・SP の 読み書き・お客様確認・外注公開・勤怠・地図・図面）
- GitHub › リポジトリ › Settings › Danger Zone ›［Change visibility］→ Private
  - 無料プランでは この 時点で github.io の 古い 場所は 止まる
  - Cloudflare は GitHub アプリで 読んで いるので、非公開でも 出し続ける
- 落ち着いたら Azure・Google・`.htorigins` から github.io を 外す

## 前の 版に 戻す
- Cloudflare › Workers & Pages › sekizaiwork ›［デプロイ］で 前の 版の［…］→［ロールバック］。1 分ほどで 切り替わる。コードは そのまま
- コードごと 戻す ときは GitHub の 履歴から 戻して main に push
- ブランチに push すると `https://<ブランチ名>.sekizaiwork.pages.dev/sekizaiwork/` に 試しの 版が 出る（Access で 守られる）
