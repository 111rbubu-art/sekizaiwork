<?php
/*
 * 外注ポータル 受信スクリプト（さくら / PHP）— Phase 2 片方向Push
 * ------------------------------------------------------------------
 * 内部アプリ（index_b.html）から案件データを受け取り、
 *   cases/<id>/case.json ＋ 地図/図面/写真 … を作成・差し替え・削除します。
 *
 * 合言葉は同じフォルダーの「.htsecret」に1行で書いておきます
 *   （Apache は既定で .ht* を配信拒否するので外からは読めません）。
 *   例:  echo -n 'ここに長いランダム文字列' > .htsecret
 *
 * 呼び出し（multipart/form-data, POST）:
 *   secret : 合言葉（.htsecret と一致）
 *   action : push | unpublish | list
 *   id     : 案件ID（英数・_-のみ）  ※push/unpublish で必須
 *   case   : case.json の中身（JSON文字列） ※push で必須
 *   files[]: アップロードするファイル       ※push（0個でも可）
 *   paths[]: 各ファイルの相対パス（例 "地図/現場図.jpg"） files[] と同順
 *
 * 応答: JSON  { ok:true, ... } / { ok:false, error:"..." }
 */

mb_internal_encoding('UTF-8');

// ---- CORS（内部アプリの配信元を許可）----
$ALLOW_ORIGINS = array(
  'https://111rbubu-art.github.io',
  'http://localhost:8000',
);
// 追加の 配信元（Cloudflare など）：同じ フォルダーの .htorigins に 1 行 1 つ（例 https://sekizaiwork.pages.dev）
if (is_file(__DIR__ . '/.htorigins')) {
  foreach (file(__DIR__ . '/.htorigins', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $o) {
    $o = rtrim(trim($o), '/');
    if (preg_match('#^https://[A-Za-z0-9.-]+$#', $o)) $ALLOW_ORIGINS[] = $o;
  }
}
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (in_array($origin, $ALLOW_ORIGINS, true)) {
  header('Access-Control-Allow-Origin: ' . $origin);
  header('Vary: Origin');
  header('Access-Control-Allow-Methods: POST, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type');
  header('Access-Control-Max-Age: 86400');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

header('Content-Type: application/json; charset=UTF-8');
function out($arr){ echo json_encode($arr, JSON_UNESCAPED_UNICODE); exit; }
function fail($msg, $code=400){ http_response_code($code); out(array('ok'=>false,'error'=>$msg)); }

// php.ini の "8M" 表記をバイト数へ
function _ini_bytes($v){
  $v = trim((string)$v); if ($v === '') return 0;
  $n = (float)$v; $u = strtolower(substr($v, -1));
  if ($u === 'g') $n *= 1073741824; else if ($u === 'm') $n *= 1048576; else if ($u === 'k') $n *= 1024;
  return (int)$n;
}
// 1ファイルあたりの実効上限（upload_max_filesize と post_max_size の小さい方に余裕を見る）
function max_upload_bytes(){
  $a = _ini_bytes(ini_get('upload_max_filesize'));
  $b = _ini_bytes(ini_get('post_max_size'));
  $m = ($a && $b) ? min($a, $b) : ($a ? $a : $b);
  return $m ? (int)($m * 0.95) : 0;
}
// アップロード失敗コードを日本語に
function up_err_msg($e){
  switch (intval($e)) {
    case 1: return 'ファイルが大きすぎます（サーバー上限 '.ini_get('upload_max_filesize').'）';
    case 2: return 'ファイルが大きすぎます';
    case 3: return '通信が途中で切れました。もう一度お試しください';
    case 4: return 'ファイルが選択されていません';
    case 6: case 7: return 'サーバー側で保存できませんでした';
    case 8: return 'サーバーの設定により中断されました';
  }
  return 'アップロードに失敗しました（コード '.$e.'）';
}

// GETでアクセスされたら版情報＋サーバーの上限を返す（設置確認・不具合調査用・合言葉不要）
if ($_SERVER['REQUEST_METHOD'] === 'GET') out(array('ok'=>true, 'service'=>'gaichu-upload', 'version'=>19,
  'limits'=>array(
    'upload_max_filesize' => ini_get('upload_max_filesize'),
    'post_max_size'       => ini_get('post_max_size'),
    'max_per_file_bytes'  => max_upload_bytes(),
    'max_per_file_mb'     => round(max_upload_bytes()/1048576, 1)
  ),
  'actions'=>array('push','addfile','updatecase','delfile','getfile','status','comments','addcomment','editcomment','delcomment','summary','listall','unpublish','list')));
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('POST only', 405);

// post_max_size を超えると PHP は $_POST/$_FILES を丸ごと捨てる。
// そのままだと合言葉が空になり「unauthorized」という無関係なエラーになるので、先に返す。
if (!count($_POST) && !count($_FILES) && isset($_SERVER['CONTENT_LENGTH']) && intval($_SERVER['CONTENT_LENGTH']) > 0) {
  fail('ファイルが大きすぎます（サーバーの受信上限 '.ini_get('post_max_size').'／1ファイル約'.round(max_upload_bytes()/1048576,1).'MBまで）', 413);
}

$BASE      = __DIR__;
$CASES_DIR = $BASE . '/cases';

// ---- 認証 ----
$secretFile = $BASE . '/.htsecret';
if (!is_file($secretFile)) fail('server not configured (.htsecret missing)', 500);
$expected = trim(file_get_contents($secretFile));
$given    = isset($_POST['secret']) ? trim($_POST['secret']) : '';
if ($expected === '' || !hash_equals($expected, $given)) fail('unauthorized', 401);

$action = isset($_POST['action']) ? $_POST['action'] : '';

// ---- list: 公開中の案件ID一覧 ----
if ($action === 'list') {
  $ids = array();
  if (is_dir($CASES_DIR)) {
    foreach (scandir($CASES_DIR) as $d) {
      if ($d === '.' || $d === '..' || substr($d,0,1)==='.') continue;
      if (is_file($CASES_DIR.'/'.$d.'/case.json')) {
        $c = json_decode(file_get_contents($CASES_DIR.'/'.$d.'/case.json'), true);
        $ids[] = array('id'=>$d, 'updated'=>(is_array($c)&&isset($c['updated']))?$c['updated']:'');
      }
    }
  }
  out(array('ok'=>true, 'cases'=>$ids));
}

// ---- listall: 公開中の全案件の詳細（case/ファイル/コメント/完了）をまとめて返す（アプリの公開まとめ用）----
if ($action === 'listall') {
  $out = array();
  if (is_dir($CASES_DIR)) {
    foreach (scandir($CASES_DIR) as $d) {
      if ($d === '.' || $d === '..' || substr($d,0,1)==='.') continue;
      $cd = $CASES_DIR.'/'.$d;
      if (!is_file($cd.'/case.json')) continue;
      $c  = json_decode(file_get_contents($cd.'/case.json'), true);
      if (!is_array($c)) continue;
      $cm = is_file($cd.'/comments.json') ? json_decode(file_get_contents($cd.'/comments.json'), true) : array();
      $pg = is_file($cd.'/progress.json') ? json_decode(file_get_contents($cd.'/progress.json'), true) : null;
      $out[] = array(
        'id'=>$d, 'case'=>$c,
        'files'=>list_case_files($cd),
        'ftimes'=>list_case_times($cd),
        'comments'=>comments_with_ts($cm),
        'progress'=>(is_array($pg)?$pg:null)
      );
    }
  }
  out(array('ok'=>true, 'cases'=>$out));
}

// ---- summary: 公開中の全案件の報告件数（報告写真＋コメント）一覧（一覧リストの新着表示用）----
if ($action === 'summary') {
  $out = array();
  if (is_dir($CASES_DIR)) {
    foreach (scandir($CASES_DIR) as $d) {
      if ($d === '.' || $d === '..' || substr($d,0,1)==='.') continue;
      $cd = $CASES_DIR.'/'.$d;
      if (!is_file($cd.'/case.json')) continue;
      $rep = 0;
      $rdir = $cd.'/報告';
      if (is_dir($rdir)) foreach (scandir($rdir) as $f) {
        if ($f !== '.' && $f !== '..' && substr($f,0,1) !== '.' && is_file($rdir.'/'.$f)) $rep++;
      }
      // 報告に数えるのは外注先の投稿だけ（庄司石材＝side:shoji の返信は数えない）
      $cm = is_file($cd.'/comments.json') ? json_decode(file_get_contents($cd.'/comments.json'), true) : array();
      if (is_array($cm)) foreach ($cm as $one) {
        if (!is_array($one) || !isset($one['side']) || $one['side'] !== 'shoji') $rep++;
      }
      // 完了報告（progress.json）: 完了フラグと完了日（アプリの🏁完了報告バッジ用）
      $pg = is_file($cd.'/progress.json') ? json_decode(file_get_contents($cd.'/progress.json'), true) : null;
      $done = ($pg && !empty($pg['done']));
      $cdate = ($done && isset($pg['date'])) ? $pg['date'] : '';
      $out[] = array('id'=>$d, 'rep'=>$rep, 'done'=>$done, 'cdate'=>$cdate);
    }
  }
  out(array('ok'=>true, 'cases'=>$out));
}

// ---- id 検証 ----
function valid_id($id){ return $id !== '' && preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id); }
$id = isset($_POST['id']) ? $_POST['id'] : '';
if (!valid_id($id)) fail('invalid id');
$caseDir = $CASES_DIR . '/' . $id;

// フォルダーを再帰削除
function rrmdir($dir){
  if (!is_dir($dir)) return;
  foreach (scandir($dir) as $f) {
    if ($f === '.' || $f === '..') continue;
    $p = $dir.'/'.$f;
    is_dir($p) ? rrmdir($p) : @unlink($p);
  }
  @rmdir($dir);
}
// 案件フォルダー内のファイル相対パス一覧（case.json除く）
function list_case_files($dir, $base=''){
  $out = array();
  if (!is_dir($dir)) return $out;
  foreach (scandir($dir) as $f) {
    if ($f === '.' || $f === '..' || $f === 'case.json' || $f === 'comments.json' || $f === 'progress.json' || substr($f,0,1)==='.') continue;
    $p = $dir.'/'.$f; $rel = ($base==='') ? $f : $base.'/'.$f;
    if (is_dir($p)) $out = array_merge($out, list_case_files($p, $rel));
    else $out[] = $rel;
  }
  return $out;
}
// 同じ一覧の「相対パス => 更新時刻(UNIX秒)」。アプリ側で“まとめて送られた分”を
// 時系列のかたまりとして表示するために使う（files とは別項目なので既存処理に影響しない）。
function list_case_times($dir, $base=''){
  $out = array();
  if (!is_dir($dir)) return $out;
  foreach (scandir($dir) as $f) {
    if ($f === '.' || $f === '..' || $f === 'case.json' || $f === 'comments.json' || $f === 'progress.json' || substr($f,0,1)==='.') continue;
    $p = $dir.'/'.$f; $rel = ($base==='') ? $f : $base.'/'.$f;
    if (is_dir($p)) $out = $out + list_case_times($p, $rel);
    else $out[$rel] = @filemtime($p);
  }
  return $out;
}
// コメントに送信時刻(UNIX秒)を付ける（'at' は "Y-m-d H:i"、末尾に"（編集）"が付く場合あり）
function comments_with_ts($cm){
  if (!is_array($cm)) return array();
  foreach ($cm as $i => $c) {
    $at = isset($c['at']) ? $c['at'] : '';
    $s  = trim(preg_replace('/（.*$/u', '', $at));
    $t  = $s ? strtotime($s) : 0;
    $cm[$i]['ts'] = $t ? $t : 0;
  }
  return $cm;
}

// メモ系フィールドの署名（変化検知用）。note/伝言/蓋/目地/理由 が対象
function _memo_sig($c){
  if (!is_array($c)) return '';
  $p = array();
  foreach (array('note','message','futa','meji','reason') as $k) $p[] = isset($c[$k]) ? $c[$k] : '';
  return implode("\x1f", $p);
}
// 状態系フィールドの署名（変化検知用）。state（納骨）/workStatus（工事・彫刻）
function _state_sig($c){
  if (!is_array($c)) return '';
  return (isset($c['state'])?$c['state']:'') . "\x1f" . (isset($c['workStatus'])?$c['workStatus']:'');
}

// 許可する拡張子（実行系は拒否）
$ALLOW_EXT = array('jpg','jpeg','png','gif','webp','bmp','heic','heif','pdf','txt','csv',
                   'doc','docx','xls','xlsx','ppt','pptx','dwg','dxf');

// パスの各セグメントを安全化
function safe_seg($s){
  $s = str_replace(array("\0","\\"), '', $s);
  $s = str_replace('..', '', $s);
  return trim($s);
}
function safe_relpath($rel){
  $parts = array();
  foreach (explode('/', str_replace('\\','/',$rel)) as $seg) {
    $seg = safe_seg($seg);
    if ($seg === '' || $seg === '.' ) continue;
    $parts[] = $seg;
  }
  return $parts; // 配列（最後がファイル名）
}

// ---- unpublish: 案件フォルダーを削除（公開を外す）----
if ($action === 'unpublish') {
  rrmdir($caseDir);
  out(array('ok'=>true, 'unpublished'=>$id));
}

// ---- addfile: 既存の案件フォルダーへ1ファイル追加（大きい工事写真対策・分割送信）----
if ($action === 'addfile') {
  if (!is_dir($caseDir)) fail('case not initialized (push first)');
  if (!isset($_FILES['file']) || !isset($_FILES['file']['error']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK
      || !is_uploaded_file($_FILES['file']['tmp_name'])) {
    $e = isset($_FILES['file']['error']) ? $_FILES['file']['error'] : 4;
    fail(up_err_msg($e));
  }
  $rel  = (isset($_POST['path']) && $_POST['path'] !== '') ? $_POST['path'] : $_FILES['file']['name'];
  $segs = safe_relpath($rel);
  if (!count($segs)) fail('invalid path');
  $fname = array_pop($segs);
  $ext = strtolower(pathinfo($fname, PATHINFO_EXTENSION));
  if (!in_array($ext, $ALLOW_EXT, true)) fail('extension not allowed: '.$ext);
  $destDir = $caseDir . (count($segs) ? '/'.implode('/', $segs) : '');
  if (!is_dir($destDir) && !@mkdir($destDir, 0755, true)) fail('cannot create dir', 500);
  if (!@move_uploaded_file($_FILES['file']['tmp_name'], $destDir.'/'.$fname)) fail('cannot save file', 500);
  @chmod($destDir.'/'.$fname, 0644); // 一時ファイルの権限を引き継ぐとWebで表示できない場合があるため
  out(array('ok'=>true, 'saved'=>$fname));
}

// ---- status: この案件の登録状況（公開中か／case.json／ファイル一覧）----
if ($action === 'status') {
  if (!is_dir($caseDir)) out(array('ok'=>true, 'published'=>false));
  $c = json_decode(@file_get_contents($caseDir.'/case.json'), true);
  $cm = is_file($caseDir.'/comments.json') ? json_decode(file_get_contents($caseDir.'/comments.json'), true) : array();
  $pg = is_file($caseDir.'/progress.json') ? json_decode(file_get_contents($caseDir.'/progress.json'), true) : null;
  out(array('ok'=>true, 'published'=>true, 'case'=>(is_array($c)?$c:null),
            'files'=>list_case_files($caseDir), 'ftimes'=>list_case_times($caseDir),
            'comments'=>comments_with_ts($cm),
            'progress'=>(is_array($pg)?$pg:null)));
}

// ---- getfile: 合言葉付きでファイル本体を返す（アプリのサムネ表示用）----
if ($action === 'getfile') {
  if (!is_dir($caseDir)) fail('case not found', 404);
  $rel  = isset($_POST['path']) ? $_POST['path'] : '';
  $segs = safe_relpath($rel);
  if (!count($segs)) fail('invalid path');
  $target = $caseDir . '/' . implode('/', $segs);
  if (!is_file($target)) fail('file not found', 404);
  $ext = strtolower(pathinfo($target, PATHINFO_EXTENSION));
  $types = array('jpg'=>'image/jpeg','jpeg'=>'image/jpeg','png'=>'image/png','gif'=>'image/gif',
                 'webp'=>'image/webp','bmp'=>'image/bmp','heic'=>'image/heic','heif'=>'image/heif','pdf'=>'application/pdf');
  header('Content-Type: '.(isset($types[$ext]) ? $types[$ext] : 'application/octet-stream'));
  header('Content-Length: '.filesize($target));
  readfile($target);
  exit;
}

// ---- comments: 外注先コメント(comments.json)を返す（内部アプリの閲覧用）----
if ($action === 'comments') {
  $p = $caseDir.'/comments.json';
  $c = is_file($p) ? json_decode(file_get_contents($p), true) : array();
  out(array('ok'=>true, 'comments'=>is_array($c)?$c:array()));
}

// ---- 庄司側チャット：comments.json への投稿/編集/削除（side=shoji のみ操作可）----
function _gp_load_comments($caseDir){ $p=$caseDir.'/comments.json'; $j=is_file($p)?json_decode(file_get_contents($p),true):array(); return is_array($j)?$j:array(); }
function _gp_save_comments($caseDir,$c){ file_put_contents($caseDir.'/comments.json', json_encode(array_values($c), JSON_UNESCAPED_UNICODE)); }
if ($action === 'addcomment') {
  if (!is_dir($caseDir)) fail('case not found', 404);
  $text = trim(isset($_POST['text']) ? $_POST['text'] : '');
  if ($text === '') fail('empty text');
  if (mb_strlen($text) > 2000) $text = mb_substr($text, 0, 2000);
  $c = _gp_load_comments($caseDir);
  $c[] = array('name'=>'庄司石材', 'at'=>date('Y-m-d H:i'), 'text'=>$text, 'side'=>'shoji');
  _gp_save_comments($caseDir, $c);
  out(array('ok'=>true, 'comments'=>$c));
}
if ($action === 'editcomment') {
  if (!is_dir($caseDir)) fail('case not found', 404);
  $idx = isset($_POST['idx']) ? intval($_POST['idx']) : -1;
  $text = trim(isset($_POST['text']) ? $_POST['text'] : '');
  $c = _gp_load_comments($caseDir);
  if ($idx < 0 || $idx >= count($c)) fail('index out of range');
  if (!isset($c[$idx]['side']) || $c[$idx]['side'] !== 'shoji') fail('not editable'); // 庄司の投稿のみ
  if ($text === '') fail('empty text');
  if (mb_strlen($text) > 2000) $text = mb_substr($text, 0, 2000);
  $c[$idx]['text'] = $text;
  $c[$idx]['at']   = date('Y-m-d H:i') . '（編集）';
  _gp_save_comments($caseDir, $c);
  out(array('ok'=>true, 'comments'=>$c));
}
if ($action === 'delcomment') {
  if (!is_dir($caseDir)) fail('case not found', 404);
  $idx = isset($_POST['idx']) ? intval($_POST['idx']) : -1;
  $c = _gp_load_comments($caseDir);
  if ($idx < 0 || $idx >= count($c)) fail('index out of range');
  if (!isset($c[$idx]['side']) || $c[$idx]['side'] !== 'shoji') fail('not deletable'); // 庄司の投稿のみ
  array_splice($c, $idx, 1);
  _gp_save_comments($caseDir, $c);
  out(array('ok'=>true, 'comments'=>$c));
}

// ---- updatecase: 既存案件の case.json だけ差し替え（ファイルは触らない）----
if ($action === 'updatecase') {
  if (!is_dir($caseDir)) out(array('ok'=>true, 'notPublished'=>true));
  $caseJson = isset($_POST['case']) ? $_POST['case'] : '';
  $caseData = json_decode($caseJson, true);
  if (!is_array($caseData)) fail('invalid case json');
  $oldCase = is_file($caseDir.'/case.json') ? json_decode(@file_get_contents($caseDir.'/case.json'), true) : null;
  $oldSig  = _memo_sig($oldCase);
  $oldStSig= _state_sig($oldCase);
  $preMtime = is_file($caseDir.'/case.json') ? @filemtime($caseDir.'/case.json') : 0; // 上書き前の時刻（.created 補完用）
  file_put_contents($caseDir.'/case.json', json_encode($caseData, JSON_UNESCAPED_UNICODE));
  // メモ／状態が変わっていれば時刻を更新（ポータルの New 判定用）
  if (_memo_sig($caseData)  !== $oldSig)   file_put_contents($caseDir.'/.memotime',  (string)time());
  if (_state_sig($caseData) !== $oldStSig) file_put_contents($caseDir.'/.statetime', (string)time());
  // .created が無い旧案件は、上書き前の時刻で補完（🆕NEWがupdatecodeで再点灯しないように固定）
  if (!is_file($caseDir.'/.created')) file_put_contents($caseDir.'/.created', (string)($preMtime ? $preMtime : time()));
  out(array('ok'=>true, 'updated'=>$id));
}

// ---- delfile: 公開中の案件から1ファイルだけ削除（写真の取り下げ等）----
if ($action === 'delfile') {
  if (!is_dir($caseDir)) fail('case not found');
  $rel  = isset($_POST['path']) ? $_POST['path'] : '';
  $segs = safe_relpath($rel);
  if (!count($segs)) fail('invalid path');
  $target = $caseDir . '/' . implode('/', $segs);
  if (!is_file($target)) fail('file not found');
  @unlink($target);
  // 空になったサブフォルダーを掃除
  $sub = dirname($target);
  if ($sub !== $caseDir && is_dir($sub)) {
    $rest = array_diff(scandir($sub), array('.','..'));
    if (count($rest) === 0) @rmdir($sub);
  }
  out(array('ok'=>true, 'deleted'=>$rel, 'files'=>list_case_files($caseDir)));
}

// ---- push: 案件を作成・差し替え（case.json＋任意でまとめてファイル）----
if ($action !== 'push') fail('unknown action');

$caseJson = isset($_POST['case']) ? $_POST['case'] : '';
$caseData = json_decode($caseJson, true);
if (!is_array($caseData)) fail('invalid case json');

if (!is_dir($CASES_DIR) && !@mkdir($CASES_DIR, 0755, true)) fail('cannot create cases dir', 500);

// 初回登録日時（NEWラベル用）は再公開でも引き継ぐ。既存の .created を退避。
$createdTs = '';
if (is_file($caseDir.'/.created')) $createdTs = trim(file_get_contents($caseDir.'/.created'));
// メモ／状態 変化検知用：旧case.jsonの署名と既存の時刻ファイルを退避（全消し前）
$oldCasePush = is_file($caseDir.'/case.json') ? json_decode(@file_get_contents($caseDir.'/case.json'), true) : null;
$oldMemoSig = ($oldCasePush !== null) ? _memo_sig($oldCasePush) : null;
$oldStSig   = ($oldCasePush !== null) ? _state_sig($oldCasePush) : null;
$memoTs  = (is_file($caseDir.'/.memotime'))  ? trim(file_get_contents($caseDir.'/.memotime'))  : '';
$stateTs = (is_file($caseDir.'/.statetime')) ? trim(file_get_contents($caseDir.'/.statetime')) : '';

// いったん全消し → 作り直し（片方向なので毎回まるごと差し替え）
rrmdir($caseDir);
clearstatcache();
if (!is_dir($caseDir)) @mkdir($caseDir, 0755, true);
clearstatcache();
if (!is_dir($caseDir)) fail('cannot create case dir', 500);
// 削除が一部残っていても再公開できるよう、中身を空にする
foreach (glob($caseDir.'/*') as $g) { is_dir($g) ? rrmdir($g) : @unlink($g); }

// case.json 書き込み
file_put_contents($caseDir.'/case.json', json_encode($caseData, JSON_UNESCAPED_UNICODE));

// 初回登録日時を記録（既存を引き継ぎ、無ければ現在時刻）
if ($createdTs === '' || !ctype_digit($createdTs)) $createdTs = (string)time();
file_put_contents($caseDir.'/.created', $createdTs);

// メモ更新日時：メモが変わった（または初回でメモあり）なら現在時刻、変化なしなら引き継ぎ
$newMemoSig = _memo_sig($caseData);
if ($oldMemoSig === null) {
  if ($newMemoSig !== _memo_sig(array())) $memoTs = (string)time(); // 初回公開でメモがあれば新着
} else if ($newMemoSig !== $oldMemoSig) {
  $memoTs = (string)time();
}
if ($memoTs !== '' && ctype_digit($memoTs)) file_put_contents($caseDir.'/.memotime', $memoTs);

// 状態更新日時：状態が変わった（または初回で状態あり）なら現在時刻、変化なしなら引き継ぎ
$newStSig = _state_sig($caseData);
if ($oldStSig === null) {
  if ($newStSig !== _state_sig(array())) $stateTs = (string)time();
} else if ($newStSig !== $oldStSig) {
  $stateTs = (string)time();
}
if ($stateTs !== '' && ctype_digit($stateTs)) file_put_contents($caseDir.'/.statetime', $stateTs);

// ファイル保存
$saved = 0; $skipped = array();
if (isset($_FILES['files']) && is_array($_FILES['files']['tmp_name'])) {
  $paths = isset($_POST['paths']) && is_array($_POST['paths']) ? $_POST['paths'] : array();
  $n = count($_FILES['files']['tmp_name']);
  for ($i=0; $i<$n; $i++) {
    if ($_FILES['files']['error'][$i] !== UPLOAD_ERR_OK) continue;
    $tmp = $_FILES['files']['tmp_name'][$i];
    if (!is_uploaded_file($tmp)) continue;
    $rel  = isset($paths[$i]) && $paths[$i] !== '' ? $paths[$i] : $_FILES['files']['name'][$i];
    $segs = safe_relpath($rel);
    if (!count($segs)) { $skipped[] = $rel; continue; }
    $fname = array_pop($segs);
    $ext = strtolower(pathinfo($fname, PATHINFO_EXTENSION));
    if (!in_array($ext, $ALLOW_EXT, true)) { $skipped[] = $rel; continue; }
    $destDir = $caseDir . (count($segs) ? '/'.implode('/', $segs) : '');
    if (!is_dir($destDir) && !@mkdir($destDir, 0755, true)) { $skipped[] = $rel; continue; }
    if (@move_uploaded_file($tmp, $destDir.'/'.$fname)) { @chmod($destDir.'/'.$fname, 0644); $saved++; } else $skipped[] = $rel;
  }
}

out(array('ok'=>true, 'id'=>$id, 'saved'=>$saved, 'skipped'=>$skipped));
