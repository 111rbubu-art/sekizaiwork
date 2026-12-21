<?php
/*
 * 戒名・法名彫刻のご確認 — 店側の受け口（さくら / PHP）
 * 業務アプリから 確認ページを 作る・回答を 読む・消す。
 * 合言葉は 同じフォルダーの「.htsecret」に 1 行（外注ポータルと 同じ しくみ。.ht* は 外から 読めない）
 *
 * POST multipart/form-data（毎回 secret と action）
 *   create  case(JSON) grave place proof(画像)
 *           case = {ref, cemetery, graveName, sesyu, phones:[{label, number}], rev, shopTel, shopHours, days, expiresDate, noukotsu, noukotsuTime, placeNote, proofNote}
 *           phones が 空なら 本人確認（電話番号の 下4桁）なし。お客様は 最後に お名前を 書く（v2）
 *           expiresDate（YYYY-MM-DD）が あれば その日の 23:59 まで。無ければ days 日
 *           電話番号は 保存しない（伏せ字と 下4桁だけ 残す）。返り値 {token, url, expires}
 *   update  token case(JSON) grave place proof(画像) remove[]  … 回答前の 確認ページを 直す（URL は そのまま。v2.3）
 *           case の cemetery graveName sesyu rev expiresDate noukotsu noukotsuTime を 入れ替え。画像は 送った ものだけ 差しかえ、remove[] の 写真は 消す。
 *           原稿（proof）を 差しかえたら「最後まで見た」は 取り消す（新しい 原稿を 見て もらう）
 *   status  token        → case・状態・記録（log）・回答（answer）
 *   list                 → 全件の 状態の 一覧
 *   getfile token f      → 画像（grave place proof mark photo_N）
 *   imported token keepUntil(Y-m-d) → 取り込みずみの 印。お客様は その日まで 見直せる。過ぎたら list で 消える
 *   delete  token        → 消す（SharePoint へ 取り込んだ 後）
 *   clearlog token       → 回答前に 店で 試した 記録（開いた・見はじめた・最後まで見た・番号の 間違い）を 消して、まだ 開いていない 状態に 戻す（v2.11）
 */
require __DIR__ . '/lib.php';

$ALLOW_ORIGINS = array(
  'https://111rbubu-art.github.io',
  'http://localhost:8000',
  'http://localhost:8899',
);
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (in_array($origin, $ALLOW_ORIGINS, true)) {
  header('Access-Control-Allow-Origin: ' . $origin);
  header('Vary: Origin');
  header('Access-Control-Allow-Methods: POST, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type');
  header('Access-Control-Max-Age: 86400');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$action = isset($_POST['action']) ? $_POST['action'] : '';
if ($action !== 'getfile') header('Content-Type: application/json; charset=UTF-8');
if ($_SERVER['REQUEST_METHOD'] === 'GET') kk_out(array('ok' => true, 'service' => 'kakunin-upload', 'version' => KK_VERSION,
  'limits' => array('upload_max_filesize' => ini_get('upload_max_filesize'), 'post_max_size' => ini_get('post_max_size')),
  'actions' => array('create', 'update', 'status', 'list', 'getfile', 'imported', 'delete', 'clearlog')));
if ($_SERVER['REQUEST_METHOD'] !== 'POST') kk_fail('POST only', 405);
if (!count($_POST) && isset($_SERVER['CONTENT_LENGTH']) && intval($_SERVER['CONTENT_LENGTH']) > 0)
  kk_fail('ファイルが大きすぎます（サーバーの受信上限 ' . ini_get('post_max_size') . '）', 413);

$secretFile = __DIR__ . '/.htsecret';
if (!is_file($secretFile)) kk_fail('server not configured (.htsecret missing)', 500);
$expected = trim(file_get_contents($secretFile));
$given = isset($_POST['secret']) ? trim($_POST['secret']) : '';
if ($expected === '' || !hash_equals($expected, $given)) kk_fail('unauthorized', 401);

if (!is_dir(KK_DATA)) mkdir(KK_DATA, 0755, true);
// data/ を 外から 読ませない（.htaccess を 置き忘れても 作る）
if (!is_file(KK_DATA . '/.htaccess')) file_put_contents(KK_DATA . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");

function base_url(){
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
  $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
  return ($https ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'] . $dir . '/';
}
// 費用の 明細（依頼明細・税込）。{items:[{name,amount}], total}。無ければ null（v2.12。本人「納骨の 日時の 確認とともに、費用のお知らせも」）
function kk_fee($in){
  if (!isset($in['fee']) || !is_array($in['fee'])) return null;
  $items = array(); $total = 0;
  foreach ((isset($in['fee']['items']) && is_array($in['fee']['items']) ? $in['fee']['items'] : array()) as $it) {
    if (!is_array($it) || count($items) >= 20) continue;
    $name = mb_substr(trim(isset($it['name']) ? (string)$it['name'] : ''), 0, 40);
    $amt = intval(isset($it['amount']) ? $it['amount'] : 0);
    if ($name === '' || $amt === 0) continue;
    $items[] = array('name' => $name, 'amount' => $amt); $total += $amt;
  }
  return $total > 0 ? array('items' => $items, 'total' => $total) : null;
}
function token_arg(){
  $t = isset($_POST['token']) ? $_POST['token'] : '';
  if (!kk_valid_token($t) || !is_file(kk_dir($t) . '/case.json')) kk_fail('notfound', 404);
  return $t;
}

if ($action === 'create') {
  $in = json_decode(isset($_POST['case']) ? $_POST['case'] : '', true);
  if (!is_array($in)) kk_fail('case が JSON ではありません');
  if (empty($_FILES['proof']) || $_FILES['proof']['error'] !== UPLOAD_ERR_OK) kk_fail('原稿の画像（proof）がありません');
  $phones = array();
  foreach ((isset($in['phones']) ? $in['phones'] : array()) as $p) {
    $h = kk_phone_hint(isset($p['number']) ? $p['number'] : '');
    if ($h) $phones[] = array('label' => mb_substr(isset($p['label']) ? $p['label'] : '電話', 0, 10), 'masked' => $h['masked'], 'tail' => $h['tail']);
  }
  $days = max(1, min(90, intval(isset($in['days']) ? $in['days'] : 30)));
  $expires = date('Y-m-d H:i:s', time() + $days * 86400);
  if (!empty($in['expiresDate']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['expiresDate'])) {
    $ts = strtotime($in['expiresDate'] . ' 23:59:59');
    if ($ts && $ts > time() && $ts < time() + 120 * 86400) $expires = date('Y-m-d H:i:s', $ts);
  }
  $noukotsu = (!empty($in['noukotsu']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['noukotsu'])) ? $in['noukotsu'] : '';
  $t = kk_new_token();
  $dir = kk_dir($t);
  mkdir($dir, 0755, true);
  $case = array(
    'ref' => mb_substr(isset($in['ref']) ? (string)$in['ref'] : '', 0, 64),
    'cemetery' => mb_substr(isset($in['cemetery']) ? $in['cemetery'] : '', 0, 50),
    'graveName' => mb_substr(isset($in['graveName']) ? $in['graveName'] : '', 0, 50),
    'sesyu' => mb_substr(isset($in['sesyu']) ? $in['sesyu'] : '', 0, 50),
    'phones' => $phones,
    'rev' => max(0, intval(isset($in['rev']) ? $in['rev'] : 0)),
    'shopTel' => mb_substr(isset($in['shopTel']) ? $in['shopTel'] : '', 0, 20),
    'shopHours' => mb_substr(isset($in['shopHours']) ? $in['shopHours'] : '', 0, 80),
    'created' => kk_now(),
    'expires' => $expires,
    'noukotsu' => $noukotsu,
    'noukotsuTime' => mb_substr(trim(isset($in['noukotsuTime']) ? (string)$in['noukotsuTime'] : ''), 0, 60),
    // ② 彫刻する場所の 写真が 撮れない ときに ③ 文字の 確認で 出す コメント（v2.10）
    'placeNote' => mb_substr(trim(isset($in['placeNote']) ? (string)$in['placeNote'] : ''), 0, 300),
    // ③ 確認資料の 説明（v2.10）
    'proofNote' => mb_substr(trim(isset($in['proofNote']) ? (string)$in['proofNote'] : ''), 0, 500),
    // PC で 開いたら 2 列で 見せる（v2.12）。前に 作った ページ（この 印 なし）は 今までの 1 列の まま
    'pc' => 1,
    'fee' => kk_fee($in),
  );
  foreach (array('grave', 'place', 'proof') as $f) {
    if (empty($_FILES[$f]) || $_FILES[$f]['error'] !== UPLOAD_ERR_OK) continue;
    if (!kk_save_image($_FILES[$f]['tmp_name'], $dir . '/' . $f)) { kk_rmdir($dir); kk_fail($f . ' が画像ではありません'); }
  }
  kk_write($dir . '/case.json', $case);
  kk_write($dir . '/log.json', array());
  kk_log($t, 'create', array('ref' => $case['ref']));
  kk_out(array('ok' => true, 'token' => $t, 'url' => base_url() . '?t=' . $t, 'expires' => $case['expires']));
}

if ($action === 'update') {
  $t = token_arg(); $dir = kk_dir($t);
  $case = kk_read($dir . '/case.json');
  if (!empty($case['answeredAt'])) kk_fail('回答が 来ているので 直せません。新しく 作ってください');
  $in = json_decode(isset($_POST['case']) ? $_POST['case'] : '', true);
  if (!is_array($in)) kk_fail('case が JSON ではありません');
  foreach (array('cemetery', 'graveName', 'sesyu') as $k) if (isset($in[$k])) $case[$k] = mb_substr((string)$in[$k], 0, 50);
  if (isset($in['rev'])) $case['rev'] = max(0, intval($in['rev']));
  if (!empty($in['expiresDate']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['expiresDate'])) {
    $ts = strtotime($in['expiresDate'] . ' 23:59:59');
    if ($ts && $ts > time() && $ts < time() + 120 * 86400) $case['expires'] = date('Y-m-d H:i:s', $ts);
  }
  if (isset($in['noukotsu'])) $case['noukotsu'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['noukotsu']) ? $in['noukotsu'] : '';
  if (isset($in['noukotsuTime'])) $case['noukotsuTime'] = mb_substr(trim((string)$in['noukotsuTime']), 0, 60);
  if (isset($in['placeNote'])) $case['placeNote'] = mb_substr(trim((string)$in['placeNote']), 0, 300);
  if (isset($in['proofNote'])) $case['proofNote'] = mb_substr(trim((string)$in['proofNote']), 0, 500);
  if (array_key_exists('fee', $in)) $case['fee'] = kk_fee($in);
  $changed = array();
  $rm = isset($_POST['remove']) && is_array($_POST['remove']) ? $_POST['remove'] : array();
  foreach (array('grave', 'place') as $f) if (in_array($f, $rm, true)) { while ($p = kk_find_file($dir, $f)) unlink($p); $changed[] = $f . '-'; }
  foreach (array('grave', 'place', 'proof') as $f) {
    if (empty($_FILES[$f]) || $_FILES[$f]['error'] !== UPLOAD_ERR_OK) continue;
    $tmp = $dir . '/new_' . $f;
    $n = kk_save_image($_FILES[$f]['tmp_name'], $tmp);
    if (!$n) kk_fail($f . ' が画像ではありません');
    while ($p = kk_find_file($dir, $f)) unlink($p);
    rename($dir . '/' . $n, $dir . '/' . $f . '.' . pathinfo($n, PATHINFO_EXTENSION));
    $changed[] = $f;
  }
  if (in_array('proof', $changed, true)) unset($case['seenAt']);
  $case['updated'] = kk_now();
  kk_write($dir . '/case.json', $case);
  kk_log($t, 'update', array('files' => implode(',', $changed)));
  kk_out(array('ok' => true, 'token' => $t, 'url' => base_url() . '?t=' . $t, 'expires' => $case['expires']));
}

if ($action === 'status') {
  $t = token_arg(); $dir = kk_dir($t);
  $case = kk_read($dir . '/case.json');
  foreach ($case['phones'] as &$p) unset($p['tail']);
  kk_out(array('ok' => true, 'token' => $t, 'status' => kk_status($case), 'case' => $case,
    'log' => kk_read($dir . '/log.json', array()), 'answer' => kk_read($dir . '/answer.json')));
}

if ($action === 'list') {
  $rows = array();
  if (is_dir(KK_DATA)) foreach (scandir(KK_DATA) as $t) {
    if (!kk_valid_token($t)) continue;
    $c = kk_read(kk_dir($t) . '/case.json');
    if (!$c) continue;
    // 取り込みずみで 見られる 期限（keepUntil）を 過ぎたものは ここで 消す（v2.8）
    if (!empty($c['imported']) && !empty($c['keepUntil']) && strtotime($c['keepUntil']) < time()) { kk_rmdir(kk_dir($t)); continue; }
    $a = kk_read(kk_dir($t) . '/answer.json');
    $rows[] = array('token' => $t, 'ref' => $c['ref'], 'graveName' => $c['graveName'], 'rev' => $c['rev'],
      'status' => kk_status($c), 'created' => $c['created'], 'expires' => $c['expires'],
      'seenAt' => isset($c['seenAt']) ? $c['seenAt'] : '', 'answeredAt' => isset($c['answeredAt']) ? $c['answeredAt'] : '',
      'result' => $a ? $a['result'] : '',
      'imported' => isset($c['imported']) ? $c['imported'] : '', 'keepUntil' => isset($c['keepUntil']) ? $c['keepUntil'] : '');
  }
  kk_out(array('ok' => true, 'items' => $rows));
}

if ($action === 'getfile') {
  $t = token_arg();
  $f = isset($_POST['f']) ? $_POST['f'] : '';
  if (!preg_match('/^(grave|place|proof|mark|photo_\d{1,2})$/', $f)) { header('Content-Type: application/json; charset=UTF-8'); kk_fail('bad file'); }
  $p = kk_find_file(kk_dir($t), $f);
  if (!$p) { header('Content-Type: application/json; charset=UTF-8'); kk_fail('no file', 404); }
  kk_send_file($p);
}

// 回答を 案件フォルダーへ 取り込んだ 印。お客様は keepUntil まで 回答と 写真を 見直せる（v2.8。本人「念のため、写真などを閲覧することを可能にしてほしい」）。
// 過ぎたら list の ときに 消える
if ($action === 'imported') {
  $t = token_arg(); $dir = kk_dir($t);
  $case = kk_read($dir . '/case.json');
  if (!$case) kk_fail('notfound', 404);
  $ku = isset($_POST['keepUntil']) ? $_POST['keepUntil'] : '';
  if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $ku)) $ku = date('Y-m-d', time() + 30 * 86400);
  $case['imported'] = kk_now(); $case['keepUntil'] = $ku . ' 23:59:59';
  kk_write($dir . '/case.json', $case);
  kk_log($t, 'imported', array('keepUntil' => $ku));
  kk_out(array('ok' => true, 'keepUntil' => $case['keepUntil']));
}

// 店が テストで 開いた 記録を 消す（v2.11。本人「テストで確認したので…見たかどうかわからなくなるのであれば記録を削除したい」）
// 作成・直した・取り込み の 記録は 残す。回答が 来た ものは 消さない
if ($action === 'clearlog') {
  $t = token_arg(); $dir = kk_dir($t);
  $case = kk_read($dir . '/case.json');
  if (!$case) kk_fail('notfound', 404);
  if (!empty($case['answeredAt'])) kk_fail('回答が 来ているので 記録は 消せません');
  $keep = array();
  foreach (kk_read($dir . '/log.json', array()) as $e) if (in_array(isset($e['ev']) ? $e['ev'] : '', array('create', 'update', 'imported'), true)) $keep[] = $e;
  kk_write($dir . '/log.json', $keep);
  unset($case['seenAt'], $case['fails'], $case['locked']);
  kk_write($dir . '/case.json', $case);
  if (is_file($dir . '/sess.json')) unlink($dir . '/sess.json');
  kk_out(array('ok' => true, 'kept' => count($keep)));
}

if ($action === 'delete') {
  $t = token_arg();
  kk_rmdir(kk_dir($t));
  kk_out(array('ok' => true));
}

kk_fail('unknown action');
