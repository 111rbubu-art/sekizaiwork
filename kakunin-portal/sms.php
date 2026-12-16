<?php
/*
 * お客様確認 — SMS を 送る 中継（さくら / PHP。CPaaS NOW の SMS API へ）
 * 業務アプリ（index_b.html v1.9.729〜）の［📱 SMS で 送る］から 呼ぶ。
 *
 * 置く もの（同じ kakunin/ フォルダー。.ht で 始まる ファイルは 外から 読めない）
 *   .htsecret … 合言葉（upload.php と 同じ もの。新しく 作らない）
 *   .htcpaas  … CPaaS NOW の 接続先と トークン（下の 形。リポジトリにも チャットにも 書かない）
 *       url=https://（CPaaS NOW から 届いた エンドポイント）
 *       token=（API トークン）
 *       click_tracking=1        ← 省略可。1＝URL を 短縮して クリックを 数える（既定）、0＝短縮しない
 *
 * GET                          → {ok, service, configured, env}（トークンは 出さない）
 * POST（毎回 secret と action）
 *   send   to text [token kind] → CPaaS NOW へ 送る。{ok, id, acceptedAt}
 *          to＝携帯番号（ハイフン 可）。token＝確認ページの 番号（user_reference に 入れ、data/<token>/sms.json に 記録）
 *          同じ 番号へは 3 分 あける（キャリアが 続けての 受信を 止める ため）
 *   log    tokens（カンマ区切り）→ 確認ページごとの 送った 記録 {ok, items:{token:[…]}}
 *   result ids（カンマ区切り）   → 送った 結果 {ok, items:[{id, status, to, carrier, deliveredAt, usage, optedOut, clicks, error}]}
 *
 * 電話番号は さくらに 残さない（sms.json は 下 4 桁、3 分 あける 判定は ハッシュ）。
 * IP 制限は 使って いない（さくら 以外から 送る ことも ある ため）。使う ときは CPaaS NOW の 設定画面で さくらの IP を 登録する。
 */
require __DIR__ . '/lib.php';

define('SMS_GAP_SEC', 180);
define('SMS_DIR', KK_DATA . '/_sms');

$ALLOW_ORIGINS = array(
  'https://111rbubu-art.github.io',
  'http://localhost:8000',
  'http://localhost:8899',
);
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (in_array($origin, $ALLOW_ORIGINS, true)) {
  header('Access-Control-Allow-Origin: ' . $origin);
  header('Vary: Origin');
  header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type');
  header('Access-Control-Max-Age: 86400');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

/* .htcpaas を 読む。key=value の 行。# で 始まる 行は 説明 */
function sms_conf(){
  $f = __DIR__ . '/.htcpaas';
  if (!is_file($f)) return null;
  $c = array('url' => '', 'token' => '', 'click_tracking' => '1');
  foreach (preg_split('/\r\n|\r|\n/', file_get_contents($f)) as $line) {
    $line = trim($line);
    if ($line === '' || $line[0] === '#') continue;
    $p = strpos($line, '=');
    if ($p === false) continue;
    $k = strtolower(trim(substr($line, 0, $p))); $v = trim(substr($line, $p + 1));
    if (isset($c[$k])) $c[$k] = $v;
  }
  // エンドポイントを 丸ごと 貼っても よい（…/api/v1/short_messages まで 入って いても 根に 直す）
  $c['url'] = rtrim(preg_replace('#/api/v1.*$#', '', $c['url']), '/');
  if (!preg_match('#^(https://[^/\s]+|http://(127\.0\.0\.1|localhost)(:\d+)?$)#', $c['url']) || $c['token'] === '') return null;   // http は 試験用の 手元だけ
  return $c;
}
function sms_env($c){ return ($c && stripos($c['url'], 'sandbox') !== false) ? 'sandbox' : 'production'; }

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  $c = sms_conf();
  kk_out(array('ok' => true, 'service' => 'kakunin-sms', 'configured' => !!$c, 'env' => $c ? sms_env($c) : '',
    'secret' => is_file(__DIR__ . '/.htsecret'), 'curl' => function_exists('curl_init')));
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') kk_fail('POST only', 405);

$secretFile = __DIR__ . '/.htsecret';
if (!is_file($secretFile)) kk_fail('server not configured (.htsecret missing)', 500);
$expected = trim(file_get_contents($secretFile));
$given = isset($_POST['secret']) ? trim($_POST['secret']) : '';
if ($expected === '' || !hash_equals($expected, $given)) kk_fail('unauthorized', 401);

$conf = sms_conf();
if (!$conf) kk_fail('さくらに CPaaS NOW の 設定（kakunin/.htcpaas の url と token）が ありません', 500);
if (!function_exists('curl_init')) kk_fail('さくらの PHP で curl が 使えません', 500);

if (!is_dir(SMS_DIR)) mkdir(SMS_DIR, 0755, true);
if (!is_file(KK_DATA . '/.htaccess')) file_put_contents(KK_DATA . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");

/* CPaaS NOW へ。返り値 [HTTP の 番号, JSON] */
function sms_call($conf, $method, $path, $body = null){
  $ch = curl_init($conf['url'] . $path);
  $h = array('Authorization: Bearer ' . $conf['token'], 'Content-Type: application/json', 'Accept: application/json');
  curl_setopt_array($ch, array(
    CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,   // CPaaS NOW は HTTP/1.1 前提
    CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $h,
  ));
  if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
  $raw = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  if ($raw === false) return array(0, array('message' => 'CPaaS NOW に つながりません: ' . $err));
  $j = json_decode($raw, true);
  return array($code, is_array($j) ? $j : array('message' => mb_substr(strip_tags($raw), 0, 200)));
}

/* CPaaS NOW の エラーを 日本語の 1 行に */
function sms_err_text($code, $j){
  $why = array(
    400 => '送る 内容に 誤り', 401 => 'トークンが 違う（.htcpaas の token を 確かめて ください）',
    403 => '許可されて いない（CPaaS NOW の IP 制限など）', 429 => '送る 回数の 上限を 超えました',
    500 => 'CPaaS NOW の システム エラー', 503 => 'CPaaS NOW が 止まって います（開発環境は 平日 9〜24 時 だけ）',
  );
  $msg = isset($why[$code]) ? $why[$code] : ('HTTP ' . $code);
  if (!empty($j['message'])) $msg .= '：' . $j['message'];
  if (!empty($j['details']) && is_array($j['details'])) {
    foreach ($j['details'] as $d) if (is_array($d)) $msg .= ' / ' . (isset($d['parameter']) ? $d['parameter'] . ' ' : '') . (isset($d['message']) ? $d['message'] : '');
  }
  return $msg;
}

function sms_mobile($t){
  $n = preg_replace('/\D/', '', mb_convert_kana((string)$t, 'n'));
  if (preg_match('/^81([6-9]0\d{8})$/', $n, $m)) $n = '0' . $m[1];
  return preg_match('/^0[6-9]0\d{8}$/', $n) && substr($n, 0, 4) !== '0800' ? $n : '';
}
function sms_tail($n){ return '…' . substr($n, -4); }

/* 同じ 番号へは 3 分 あける。番号は ハッシュで 覚える */
function sms_gap_check($to, $secret){
  $path = SMS_DIR . '/last.json';
  $fp = fopen($path, 'c+'); if (!$fp) return 0;
  flock($fp, LOCK_EX);
  $raw = stream_get_contents($fp);
  $m = json_decode($raw ? $raw : '{}', true); if (!is_array($m)) $m = array();
  $now = time();
  foreach ($m as $k => $t) if ($t < $now - 3600) unset($m[$k]);
  $h = hash_hmac('sha256', $to, $secret);
  $wait = isset($m[$h]) ? ($m[$h] + SMS_GAP_SEC - $now) : 0;
  if ($wait <= 0) $m[$h] = $now;
  ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($m)); fflush($fp); flock($fp, LOCK_UN); fclose($fp);
  return max(0, $wait);
}
function sms_gap_undo($to, $secret){
  $path = SMS_DIR . '/last.json';
  $m = kk_read($path, array()); unset($m[hash_hmac('sha256', $to, $secret)]); kk_write($path, $m);
}

/* data/<token>/sms.json に 1 行（確認ページが ある とき だけ） */
function sms_record($token, $row){
  if (!kk_valid_token($token) || !is_dir(kk_dir($token))) return;
  $path = kk_dir($token) . '/sms.json';
  $list = kk_read($path, array());
  $list[] = $row;
  kk_write($path, array_slice($list, -50));
}
function sms_record_update($items){
  if (!is_dir(KK_DATA)) return;
  $by = array(); foreach ($items as $it) $by[$it['id']] = $it;
  foreach ($items as $it) {
    if (empty($it['ref']) || !kk_valid_token($it['ref'])) continue;
    $path = kk_dir($it['ref']) . '/sms.json';
    $list = kk_read($path, null); if (!$list) continue;
    $ch = false;
    foreach ($list as &$r) if (isset($r['id']) && isset($by[$r['id']])) {
      $b = $by[$r['id']]; $r['status'] = $b['status']; $r['deliveredAt'] = $b['deliveredAt'];
      $r['clicks'] = $b['clicks']; if ($b['error']) $r['error'] = $b['error']['code']; $ch = true;
    }
    unset($r);
    if ($ch) kk_write($path, $list);
  }
}

$action = isset($_POST['action']) ? $_POST['action'] : '';

if ($action === 'send') {
  $to = sms_mobile(isset($_POST['to']) ? $_POST['to'] : '');
  if ($to === '') kk_fail('送り先は 携帯の 番号（060・070・080・090 で 始まる 11 桁）に して ください');
  $text = isset($_POST['text']) ? str_replace(array("\r\n", "\r"), "\n", trim($_POST['text'])) : '';
  if ($text === '') kk_fail('本文が 空です');
  // 字数は UTF-16 の 数（改行は 2）。上限 660
  $u16 = strlen(mb_convert_encoding($text, 'UTF-16LE', 'UTF-8')) / 2 + substr_count($text, "\n");
  if ($u16 > 660) kk_fail('本文が 長すぎます（' . $u16 . ' / 660）');
  // URL の 前後に 空白（CPaaS NOW の きまり）
  $text = preg_replace('#(?<=[^\s])(https?://)#u', ' $1', $text);
  $token = isset($_POST['token']) ? $_POST['token'] : '';
  $kind = isset($_POST['kind']) && in_array($_POST['kind'], array('ask', 'done'), true) ? $_POST['kind'] : '';

  $wait = sms_gap_check($to, $expected);
  if ($wait > 0) kk_fail('同じ 番号へは 3 分 あけて ください（あと ' . $wait . ' 秒）', 429);

  $body = array('to' => $to, 'text' => $text, 'click_tracking' => $conf['click_tracking'] !== '0');
  if (kk_valid_token($token)) $body['user_reference'] = $token;
  list($code, $j) = sms_call($conf, 'POST', '/api/v1/short_messages', $body);
  if ($code !== 202 || empty($j['delivery_order_id'])) {
    sms_gap_undo($to, $expected);   // 送れなかった ときは すぐ やり直せる ように
    kk_fail(sms_err_text($code, $j), $code >= 400 ? $code : 502);
  }
  $id = (int)$j['delivery_order_id'];
  $at = isset($j['accepted_at']) ? $j['accepted_at'] : date('c');
  sms_record($token, array('id' => $id, 'kind' => $kind, 'to' => sms_tail($to), 'at' => kk_now(), 'acceptedAt' => $at,
    'env' => sms_env($conf), 'status' => 'accepted', 'ip' => kk_ip()));
  if (kk_valid_token($token) && is_dir(kk_dir($token))) kk_log($token, 'sms', array('id' => $id, 'kind' => $kind));
  kk_out(array('ok' => true, 'id' => $id, 'acceptedAt' => $at, 'env' => sms_env($conf)));
}

if ($action === 'result') {
  $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', isset($_POST['ids']) ? $_POST['ids'] : '')))));
  if (!count($ids)) kk_fail('ids が ありません');
  $ids = array_slice($ids, 0, 100);
  list($code, $j) = sms_call($conf, 'GET', '/api/v1/short_messages?delivery_order_ids=' . implode(',', $ids));
  if ($code !== 200) kk_fail(sms_err_text($code, $j), $code >= 400 ? $code : 502);
  // 例の 形が [ {total, delivery_orders} ] の ことも ある ので どちらも 読む
  if (isset($j[0]) && is_array($j[0]) && isset($j[0]['delivery_orders'])) $j = $j[0];
  $items = array();
  foreach ((isset($j['delivery_orders']) ? $j['delivery_orders'] : array()) as $o) {
    $d = (isset($o['deliveries'][0]) && is_array($o['deliveries'][0])) ? $o['deliveries'][0] : array();
    $clicks = 0; $firstClick = null;
    foreach ((isset($d['click_trackings']) ? $d['click_trackings'] : array()) as $c) {
      $clicks += (int)$c['count'];
      if (!empty($c['first_clicked_at']) && (!$firstClick || $c['first_clicked_at'] < $firstClick)) $firstClick = $c['first_clicked_at'];
    }
    $items[] = array(
      'id' => (int)$o['id'],
      'order' => isset($o['status']) ? $o['status'] : '',
      'status' => isset($d['status']) ? $d['status'] : (isset($o['status']) ? $o['status'] : ''),
      'ref' => isset($o['user_reference']) ? $o['user_reference'] : '',
      'to' => isset($d['to']) ? $d['to'] : '',
      'carrier' => isset($d['carrier']) ? $d['carrier'] : '',
      'deliveredAt' => isset($d['delivered_at']) ? $d['delivered_at'] : null,
      'usage' => isset($d['usage_count']) ? (int)$d['usage_count'] : 0,
      'optedOut' => !empty($d['opted_out']),
      'clicks' => $clicks, 'firstClick' => $firstClick,
      'error' => (isset($d['error']) && is_array($d['error'])) ? array('code' => $d['error']['code'], 'message' => $d['error']['message']) : null,
    );
  }
  sms_record_update($items);
  kk_out(array('ok' => true, 'items' => $items));
}

// 確認ページごとの 送った 記録（data/<token>/sms.json）。アプリの 記録が 無い ときの 予備（v1.9.730）
if ($action === 'log') {
  $out = array();
  foreach (array_slice(explode(',', isset($_POST['tokens']) ? $_POST['tokens'] : ''), 0, 50) as $t) {
    $t = trim($t);
    if (!kk_valid_token($t)) continue;
    $l = kk_read(kk_dir($t) . '/sms.json', array());
    if ($l) $out[$t] = $l;
  }
  kk_out(array('ok' => true, 'items' => $out));
}

kk_fail('unknown action');
