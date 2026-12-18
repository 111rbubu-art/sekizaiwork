// sekkei.html（墓石設計の タブの 枠）の 中で 開いた ときの つなぎ（2026-11-10 本人「組み立てと 図面と 加工図面を タブで」）
// ・SKP＝枠の 窓口（SK）。単独で 開いた ときは null で、今までと 同じ 動き
// v0.3.1：sk= に 数字も（図面2＝sk=zumen2）
// v0.3.4：処理の 時間（skNetMark）も 記録に
// v0.3.5：1 秒 以上 画面が 止まった 所も 記録に（long-animation-frame）
// v0.3.6：保存・エクスポートの 進み具合の バー（skProg・SharePoint へ 送る 間は 自動）
// v0.3.3：SP の 通信を 測って 枠の［📶 通信］に（SPLINK.host() の 包み）・部材の 中身を 端末（IndexedDB）に 覚える（SKFC）
// ・SK_TAB＝この 画面の タブ（'kumi' 'zumen' 'kakou' 'buzai'）
// ・SharePoint：業務アプリの *FromTekkyo は 枠の opener に ある ので、この 画面の opener を それに する
var SKP = (function(){ try { return window.parent !== window && window.parent.SK ? window.parent.SK : null; } catch (e) { return null; } })();
var SK_TAB = SKP ? ((/[?&]sk=([a-z0-9]+)/.exec(location.search) || [])[1] || '') : '';
if (SKP) {
  try { if (!window.opener && window.parent.opener) window.opener = window.parent.opener; } catch (e) {}
  document.documentElement.classList.add('insk');
  if (SK_TAB) document.documentElement.classList.add('sk-' + SK_TAB);
}
// ほかの タブへ（枠の 中なら true。単独なら false を 返すので、呼んだ 側で 今までの window.open を する）
function skGo(tab, hash){ if (!SKP) return false; try { SKP.go(tab, hash || ''); return true; } catch (e) { return false; } }
// 加工図面へ 渡す 部材（zumen.part）：枠の 中なら 枠の 窓口にも 置く（v0.1.1・2026-11-28）
//   本人「マスタータブで 開くと 真っ白」：端末の 保存（localStorage）が いっぱいで zumen.part が 書けず、
//   前に 保存した ときの 印（__back）つきの 古い zumen.part が 残って いて 図面が 何も 開かなかった。枠の 中は 保存に 頼らず 渡す
function skPartPut(d){ if (!SKP) return false; try { SKP.zpart = JSON.stringify(d); return true; } catch (e) { return false; } }
function skPartTake(){ if (!SKP) return null; try { var s = SKP.zpart; SKP.zpart = null; return s ? JSON.parse(s) : null; } catch (e) { return null; } }
// 見えて いない タブの 重い 作り直し（3D・サムネ）は 見えた ときに 1 回（v0.3.2・2026-12-14 本人「マスター部材に 保存を 押すと ページが 応答しません」）
//   枠の タブは 同じ 1 本の 流れで 動く。加工図面で 保存すると、後ろの モデリングが 3D を 何回も 作り直し、部材マスターが サムネを 作って いた
//   skHidden()＝この 画面が 今 見えて いない（枠の 中で 選ばれて いない タブ／ブラウザの タブが 後ろ）
//   skWhenShown(鍵, fn)＝見えて いれば すぐ、見えて いなければ 見えた ときに 1 回（同じ 鍵は 後の fn 1 つ）
function skHidden(){ try { if (document.hidden) return true; var fe = window.frameElement; return !!(SKP && fe && fe.classList && !fe.classList.contains('on')); } catch (e) { return false; } }
var SK_SHOWQ = {};
function skWhenShown(key, fn){ if (!skHidden()) { delete SK_SHOWQ[key]; fn(); return true; } SK_SHOWQ[key] = fn; return false; }
function skShownNow(){ if (skHidden()) return; var q = SK_SHOWQ; SK_SHOWQ = {}; Object.keys(q).forEach(function(k){ try { q[k](); } catch (e) { console.error(e); } }); }
window.addEventListener('focus', function(){ setTimeout(skShownNow, 0); });
document.addEventListener('visibilitychange', function(){ setTimeout(skShownNow, 0); });
// ── 進み具合の バー（v0.3.6・2026-12-17 本人「保存や、エクスポートする ばあい、動いて いるか わからないので、バーで ％を 表示させて」）──
//   skProg(鍵, 文, n, all, nc)＝all > 0 なら n / all の ％、無ければ 流れる 帯（数えられない 処理）。nc＝文に（n / all）を 付けない。skProgEnd(鍵) で 消す
//   枠の 中なら 枠の 処理中の 幕（SK.prog）に、単独で 開いた ときは この 画面に 同じ 形の 幕を 出す。終わると 自動で 消える
//   skStep()＝画面に 描く 時間を あげる（重い 処理の 間に 挟むと ％が 進んで 見える）
//   skProgRun(鍵, 文, fn)＝fn（Promise を 返す）の 間 帯を 出し、終わったら・失敗したら 消す
var SKPG = { own:{}, el:null, t:0 };
function skPgLocal(){ if (SKPG.el) return SKPG.el; var st = document.createElement('style');
  st.textContent = '#skpg{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(246,247,249,.55);cursor:progress;font-family:"Yu Gothic","Meiryo",sans-serif}' +
    '#skpg.on{display:flex}#skpg>div{min-width:min(360px,86vw);max-width:90vw;background:#fff;border:1px solid #d3d9e1;border-radius:10px;padding:16px 20px;font-size:15px;color:#334;box-shadow:0 6px 24px rgba(0,0,0,.18)}' +
    '#skpg b{color:#1e3a5f}#skpg ul{margin:8px 0 4px;padding-left:20px;font-size:14px}#skpg li{margin:2px 0 8px}#skpg .wrow{display:flex;align-items:center;gap:8px;margin-top:4px}' +
    '#skpg .wbar{position:relative;flex:1;height:10px;border-radius:5px;background:#e3e9f1;overflow:hidden}#skpg .wbar>i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:5px;background:#2f7de1;transition:width .25s}' +
    '#skpg .wbar.ind>i{width:35%;transition:none;animation:skpgind 1.2s ease-in-out infinite;will-change:transform}@keyframes skpgind{from{transform:translateX(-100%)}to{transform:translateX(290%)}}' +
    '#skpg .wpc{min-width:3.2em;text-align:right;font-size:13px;font-weight:bold;color:#1e3a5f;font-variant-numeric:tabular-nums}';
  document.head.appendChild(st);
  var el = document.createElement('div'); el.id = 'skpg'; el.innerHTML = '<div><b>処理中です</b>（終わるまで 操作 できません）<ul></ul></div>';
  ['click', 'mousedown', 'keydown', 'wheel', 'contextmenu'].forEach(function(ev){ el.addEventListener(ev, function(e){ e.stopPropagation(); e.preventDefault(); }, { passive:false }); });
  document.body.appendChild(el); SKPG.el = el; return el; }
function skPgDraw(){ var el = skPgLocal(), ul = el.querySelector('ul'), ks = Object.keys(SKPG.own); clearTimeout(SKPG.t);
  if (!ks.length) { SKPG.t = setTimeout(function(){ if (!Object.keys(SKPG.own).length) { el.classList.remove('on'); ul.innerHTML = ''; } }, 400); return; }
  ks.forEach(function(k){ var o = SKPG.own[k], has = o.all > 0, pc = has ? Math.max(0, Math.min(100, Math.round(o.n / o.all * 100))) : 0, li = null;
    for (var i = 0; i < ul.children.length; i++) if (ul.children[i].dataset.k === k) { li = ul.children[i]; break; }
    if (!li) { li = document.createElement('li'); li.dataset.k = k; li.innerHTML = '<span class="wtx"></span><div class="wrow"><div class="wbar"><i></i></div><span class="wpc"></span></div>'; ul.appendChild(li); }
    li.querySelector('.wtx').textContent = o.msg + (has && !o.nc ? '（' + o.n + ' / ' + o.all + '）' : '');
    var bar = li.querySelector('.wbar'); bar.classList.toggle('ind', !has); bar.firstChild.style.width = has ? pc + '%' : ''; li.querySelector('.wpc').textContent = has ? pc + '%' : ''; });
  Array.prototype.slice.call(ul.children).forEach(function(li){ if (!SKPG.own[li.dataset.k]) li.remove(); });
  el.classList.add('on'); }
function skProg(key, msg, n, all, nc){ key = 'pg_' + key; msg = msg || '処理中…'; all = all > 0 ? all : 0; n = all ? Math.min(+n || 0, all) : 0;
  SKPG.own[key] = { msg:msg, n:n, all:all, nc:!!nc };
  if (SKP) { try { if (SKP.prog) { SKP.prog(key, msg, n, all, nc); return; } if (SKP.wait) { SKP.wait(key, msg + (all ? '　' + Math.round(n / all * 100) + '%' : '')); return; } } catch (e) {} }
  try { skPgDraw(); } catch (e) {} }
function skProgEnd(key){ key = 'pg_' + key; if (!SKPG.own[key]) return; delete SKPG.own[key];
  if (SKP) { try { if (SKP.waitEnd) { SKP.waitEnd(key); return; } } catch (e) {} }
  try { skPgDraw(); } catch (e) {} }
function skProgBusy(){ return Object.keys(SKPG.own).some(function(k){ return k !== 'pg_spup'; }); }
function skStep(){ return new Promise(function(res){ var done = false, go = function(){ if (done) return; done = true; setTimeout(res, 0); };
  try { requestAnimationFrame(go); } catch (e) {} setTimeout(go, 50); }); }   // 見えて いない 窓では rAF が 来ない ことが ある ので 50 ms で も 進む
function skProgRun(key, msg, fn){ skProg(key, msg); return skStep().then(function(){ return fn(); }).then(function(r){ skProgEnd(key); return r; }, function(e){ skProgEnd(key); throw e; }); }
// SharePoint の つなぎ（v0.2.0・2026-12-04 本人「SPとつながっていませんとメッセージがありますが、右のメッセージではつながっていると出ています」）
//   前：画面ごとに 判定が 別（枠は opener を 1 段・部材マスターは 開いた ときに 1 回だけ）。業務アプリの 窓を 閉じる・
//       読み直す・ログインし直す と opener の つながりが 切れ、枠は「未接続」、部材マスターの 右上は「つながって います」の まま だった
//   今：判定は ここ 1 つ（SPLINK.host()）。① 開いた 窓を さかのぼる（今まで どおり）
//       ② 切れて いたら、同じ PC で 開いて いる 業務アプリ（ログイン済み）に BroadcastChannel で 頼む（業務アプリ v1.9.690 以降）
//   host() は *FromTekkyo の 関数を 持つ もの（窓 または 代わりの 窓口）を 返す。無ければ null
var SPLINK = (function(){   // v0.3.0：業務アプリの タブが 止まって いても この 画面で 読む（下の LOCAL）
  var NEED = ['listItemsInFolderPassFromTekkyo', 'downloadJsonFromFolderPassFromTekkyo', 'uploadJsonToFolderPassFromTekkyo'];
  function ok(w){ try { return !!(w && !w.closed && NEED.every(function(n){ return typeof w[n] === 'function'; })); } catch (e) { return false; } }
  function direct(){
    var starts = [];
    try { starts.push(window.opener); } catch (e) {}
    try { if (window.parent !== window) starts.push(window.parent.opener); } catch (e) {}
    for (var s = 0; s < starts.length; s++) { var w = starts[s];
      for (var i = 0; i < 4 && w; i++) { if (ok(w)) return w; try { w = w.opener; } catch (e) { w = null; } } }
    return null;
  }
  var bc = null, host = '', seen = 0, fns = [], wait = {}, seq = 0, proxy = null, subs = [];
  try { bc = new BroadcastChannel('sekizai-sp'); } catch (e) { bc = null; }
  function alive(){ return !!(bc && host && Date.now() - seen < 15000); }
  if (bc) {
    bc.onmessage = function(e){ var m = e.data || {};
      if (m.t === 'pong' && m.from) { var was = alive(); if (!alive() || m.from === host) { if (host !== m.from) proxy = null; host = m.from; fns = m.fns || []; seen = Date.now(); } if (!was) fire(); return; }
      if (m.t === 'bye' && m.from === host) { host = ''; seen = 0; proxy = null; fire(); return; }
      if (m.t === 'res' && wait[m.id]) { var p = wait[m.id]; delete wait[m.id]; clearTimeout(p.tm); if (m.ok) p.res(m.r); else p.rej(new Error(m.e || '業務アプリで 失敗しました')); } };
    var ping = function(){ var was = alive(); try { bc.postMessage({ t: 'ping' }); } catch (e) {} setTimeout(function(){ if (was && !alive()) { host = ''; proxy = null; fire(); } }, 1500); };
    ping(); setInterval(ping, 5000);
  }
  function call(fn, args){ return new Promise(function(res, rej){
    if (!alive()) { rej(new Error('業務アプリの 画面が 見つかりません。業務アプリを 開いて ください')); return; }
    var id = 'c' + (++seq) + '_' + Math.random().toString(36).slice(2, 8);
    wait[id] = { res: res, rej: rej, tm: setTimeout(function(){ if (wait[id]) { delete wait[id]; rej(new Error('業務アプリから 返事が ありません（ログインの 画面に なって いないか 見て ください）')); } }, 180000) };
    try { bc.postMessage({ t: 'call', to: host, id: id, fn: fn, args: args }); } catch (e) { delete wait[id]; rej(e); } }); }
  function viaBc(){ if (!alive() || !NEED.every(function(n){ return fns.indexOf(n) >= 0; })) return null;
    if (!proxy) { proxy = { closed: false, __spBc: true }; fns.forEach(function(n){ proxy[n] = function(){ return call(n, Array.prototype.slice.call(arguments)); }; }); }
    return proxy; }
  var last = null;
  function fire(){ var now = !!(direct() || viaBc()); if (now === last) return; last = now; subs.forEach(function(f){ try { f(now); } catch (e) {} }); }
  setInterval(fire, 3000);
  // ── 業務アプリの 窓が 止まって いても 読める ように（v0.3.0・2026-12-07 本人「読み込めず この状態で 止まる ことが 多い」）
  //   スマホでは 業務アプリの タブが 後ろに 回ると 止められ（凍結）、その タブの fetch を 使う *FromTekkyo が いつまでも 返らない
  //   （「案件の 図面ファイルを 読み込み中… 208 秒」）。同じ サイトなので サインインの 札（MSAL の localStorage）は この 画面からも 読める。
  //   札が 生きて いれば、Graph／SharePoint への 呼び出しを この 画面の fetch で する。無い・古い ときだけ 業務アプリに 頼み、20 秒で 打ち切る
  var CFGK = 'sekizai.spcfg', cfg = null;
  function getCfg(w){ try { if (w && !w.__spBc && w.DRIVE_ID) { var c = { drive: w.DRIVE_ID, cid: w.CLIENT_ID || '', tid: w.TENANT_ID || '', stone: w.STONE_PRICE_LIST_ID || '' };
      if (!cfg || cfg.drive !== c.drive || cfg.cid !== c.cid) { cfg = c; try { localStorage.setItem(CFGK, JSON.stringify(c)); } catch (e) {} } } } catch (e) {}
    if (!cfg) { try { cfg = JSON.parse(localStorage.getItem(CFGK) || 'null'); } catch (e) { cfg = null; } }
    return cfg; }
  // 札を 探す：scopes の 名前（/ の 後ろ）が 全部 入って いて、あと 2 分 以上 使える もの
  function cachedTok(scopes){ var now = Date.now() / 1000, best = null;
    var want = (scopes || []).map(function(x){ x = String(x).toLowerCase(); var i = x.lastIndexOf('/'); return { name: i >= 0 ? x.slice(i + 1) : x, res: i >= 0 ? x.slice(0, i) : '' }; });
    var sp = want.some(function(x){ return /sharepoint\.com/.test(x.res); });
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (!k || k.toLowerCase().indexOf('accesstoken') < 0) continue;
      var v; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (!v || !v.secret || !/accesstoken/i.test(v.credentialType || '')) continue;
      if (cfg && cfg.cid && v.clientId && v.clientId !== cfg.cid) continue;
      var tg = String(v.target || '').toLowerCase(), ex = +v.expiresOn || 0; if (ex < now + 120) continue;
      if (sp !== /sharepoint\.com/.test(tg)) continue;
      if (!want.every(function(x){ return tg.indexOf(x.name) >= 0; })) continue;
      if (!best || ex > best.ex) best = { tok: v.secret, ex: ex }; } } catch (e) {}
    return best ? best.tok : null; }
  // 札が 古い とき：この 画面で MSAL を 読み、同じ 札入れ（localStorage）から 静かに 取り直す（業務アプリの タブは 使わない）
  var myMsal = null;
  function ownMsal(){ if (myMsal) return myMsal; var c = cfg; if (!c || !c.cid || !c.tid) return Promise.reject(new Error('no cfg'));
    myMsal = new Promise(function(res, rej){
      var go = function(){ try { var app = new window.msal.PublicClientApplication({ auth: { clientId: c.cid, authority: 'https://login.microsoftonline.com/' + c.tid, redirectUri: location.origin + location.pathname.replace(/[^\/]*$/, '') }, cache: { cacheLocation: 'localStorage' } });
        var acc = app.getAllAccounts(); if (!acc.length) { rej(new Error('サインインが 見つかりません')); return; } app.setActiveAccount(acc[0]); res(app); } catch (e) { rej(e); } };
      if (window.msal && window.msal.PublicClientApplication) { go(); return; }
      var s = document.createElement('script'); s.src = 'https://alcdn.msauth.net/browser/2.38.0/js/msal-browser.min.js'; s.onload = go; s.onerror = function(){ rej(new Error('MSAL を 読めません')); }; document.head.appendChild(s);
      setTimeout(function(){ rej(new Error('MSAL の 読み込みが 時間切れ')); }, 20000); });
    myMsal.catch(function(){ myMsal = null; }); return myMsal; }
  function limit(p, ms, why){ return new Promise(function(res, rej){ var tm = setTimeout(function(){ rej(new Error(why)); }, ms); Promise.resolve(p).then(function(v){ clearTimeout(tm); res(v); }, function(e){ clearTimeout(tm); rej(e); }); }); }
  var STOP = '業務アプリの タブが 止まって いて 返事が ありません。業務アプリの タブを 一度 前に 出して から 戻って ください';
  // 札を 取る：① 札入れ ② この 画面の MSAL ③ 業務アプリ（20 秒で 打ち切り）
  var stopAt = 0;
  function stopErr(){ var e = new Error(STOP); e.spStop = true; return e; }
  function token(base, scopes){ var t = cachedTok(scopes); if (t) return Promise.resolve(t);
    if (Date.now() - stopAt < 30000) return Promise.reject(stopErr());   // 続けて 待たせない
    return ownMsal().then(function(app){ return limit(app.acquireTokenSilent({ scopes: scopes, account: app.getActiveAccount() }), 25000, 'サインインの 取り直しが 時間切れ'); }).then(function(r){ return r.accessToken; })
      .catch(function(){ if (!base || !base.msalApp) { stopAt = Date.now(); throw stopErr(); }
        return limit(base.msalApp.acquireTokenSilent({ scopes: scopes, account: base.msalApp.getActiveAccount() }), 20000, STOP).then(function(r){ return r.accessToken; }, function(e){ if (e && e.message === STOP) { stopAt = Date.now(); throw stopErr(); } throw e; }); }); }
  var GS = ['https://graph.microsoft.com/Sites.Read.All', 'https://graph.microsoft.com/Sites.ReadWrite.All', 'https://graph.microsoft.com/Files.ReadWrite.All'];
  var GRAPH = 'https://graph.microsoft.com/v1.0/', SITE = 'shojisekizai.sharepoint.com,c99bde29-d526-4356-9835-91d935ef69dc,68843c66-a8c6-40d6-8ea5-02505dc86c03';
  function gUrl(fp, fn, tail){ return GRAPH + 'drives/' + cfg.drive + '/root:' + String(fp).split('/').map(encodeURIComponent).join('/') + (fn != null ? '/' + encodeURIComponent(fn) : '') + (tail || ''); }
  function gf(base, url, opt){ return token(base, GS).then(function(t){ opt = opt || {}; opt.headers = Object.assign({ Authorization: 'Bearer ' + t }, opt.headers || {}); return fetch(url, opt); }); }
  function okJ(r){ if (!r.ok) return r.text().then(function(t){ throw new Error(t.substring(0, 200)); }); return r.json(); }
  function needFp(fp){ if (!fp) throw new Error('Folder_Passが未設定です'); }
  var LOCAL = {
    fileExistsInFolderPassFromTekkyo: function(b, fp, fn){ needFp(fp); return gf(b, gUrl(fp, fn, '?$select=name,file')).then(function(r){ if (r.status === 404) return false; if (!r.ok) return r.text().then(function(t){ throw new Error(t.substring(0, 200)); }); return true; }); },
    downloadJsonFromFolderPassFromTekkyo: function(b, fp, fn){ needFp(fp); return gf(b, gUrl(fp, fn, ':/content')).then(function(r){ if (!r.ok) return r.text().then(function(t){ throw new Error(t.substring(0, 200)); }); return r.text(); }); },
    downloadBinaryFromFolderPassFromTekkyo: function(b, fp, fn){ needFp(fp); return gf(b, gUrl(fp, fn, ':/content')).then(function(r){ if (!r.ok) return r.text().then(function(t){ throw new Error(t.substring(0, 200)); }); return r.arrayBuffer(); }); },
    listItemsInFolderPassFromTekkyo: function(b, fp){ needFp(fp); return gf(b, gUrl(fp, null, ':/children?$select=name,file,folder,size,lastModifiedDateTime&$top=500')).then(function(r){ if (r.status === 404) return { value: [] }; return okJ(r); })
      .then(function(d){ return (d.value || []).map(function(it){ return { name: it.name, folder: !!it.folder, size: it.size || 0, modified: it.lastModifiedDateTime }; }); }); },
    listJsonInFolderPassFromTekkyo: function(b, fp){ needFp(fp); return gf(b, gUrl(fp, null, ':/children?$select=name,file,lastModifiedDateTime&$orderby=lastModifiedDateTime desc&$top=200')).then(okJ)
      .then(function(d){ return (d.value || []).filter(function(it){ return it.file && /\.json$/i.test(it.name); }).map(function(it){ return { name: it.name, modified: it.lastModifiedDateTime }; }); }); },
    uploadJsonToFolderPassFromTekkyo: function(b, js, fn, fp){ needFp(fp); return gf(b, gUrl(fp, fn, ':/content'), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: js }).then(okJ); },
    uploadBlobToFolderPassFromTekkyo: function(b, bl, fn, fp, ct){ needFp(fp); return gf(b, gUrl(fp, fn, ':/content'), { method: 'PUT', headers: { 'Content-Type': ct || 'application/octet-stream' }, body: bl }).then(okJ); },
    uploadPdfToFolderPassFromTekkyo: function(b, bl, fn, fp){ needFp(fp); return gf(b, gUrl(fp, fn, ':/content'), { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: bl }).then(okJ); },
    renameInFolderPassFromTekkyo: function(b, fp, on, nn){ needFp(fp); return gf(b, gUrl(fp, on), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nn }) })
      .then(function(r){ if (r.status === 409) throw new Error('同じ 名前の ファイルが もう あります：' + nn); return okJ(r); }); },
    _fetchStonePriceListItems: function(b){ if (!cfg.stone) return null; var all = [];
      var next = function(u){ return gf(b, u).then(function(r){ return r.json(); }).then(function(d){ if (d.error) throw new Error(d.error.message);
        all = all.concat((d.value || []).map(function(it){ var f = it.fields || {}; f.id = it.id || f.id || ''; if (!f.ID) f.ID = it.id || ''; return f; })); return d['@odata.nextLink'] ? next(d['@odata.nextLink']) : all; }); };
      return next(GRAPH + 'sites/' + SITE + '/lists/' + cfg.stone + '/items?$expand=fields&$top=500'); }
  };
  // 業務アプリの 窓（または 代わりの 窓口）を 包む：上の 関数は この 画面で、fetch も この 画面の もの、msalApp は 札入れから
  var wrapped = null, wrapBase = null;
  function wrap(base){ if (!base) return null; if (!getCfg(base) || !cfg.drive || typeof Proxy !== 'function') return base;
    if (wrapped && wrapBase === base) return wrapped;
    var shimMsal = { acquireTokenSilent: function(req){ return token(base, req && req.scopes || GS).then(function(t){ return { accessToken: t }; }); },
      getActiveAccount: function(){ try { return base.msalApp ? base.msalApp.getActiveAccount() : null; } catch (e) { return null; } } };
    wrapBase = base;
    wrapped = new Proxy({}, {
      get: function(t, n){
        if (n === '__spLocal') return true;
        if (n === 'fetch') return function(u, o){ return fetch(u, o); };
        if (n === 'msalApp') return shimMsal;
        if (LOCAL.hasOwnProperty(n) && typeof base[n] === 'function') return function(){ var a = [base].concat(Array.prototype.slice.call(arguments)), p; try { p = LOCAL[n].apply(null, a); } catch (e) { return Promise.reject(e); } return p || base[n].apply(base, arguments); };
        var v; try { v = base[n]; } catch (e) { return undefined; }
        return typeof v === 'function' ? function(){ return v.apply(base, arguments); } : v; },
      has: function(t, n){ try { return n in base; } catch (e) { return false; } }
    });
    return wrapped; }
  // ── 通信の 記録（v0.3.3・2026-12-14 本人「SP との 通信が 遅い」→ 案 F：どの 通信に 何秒・何 KB）──
  //   *FromTekkyo と 石材価格表の 呼び出しを 1 回ずつ 測り、枠（SK.netlog）に ためる。枠の［📶 通信］で 見る
  function netLog(){ try { if (SKP) return SKP.netlog || (SKP.netlog = []); if (window.SK && typeof window.SK === 'object') return window.SK.netlog || (window.SK.netlog = []); } catch (e) {} return window.__netlog || (window.__netlog = []); }
  var PAGE = (String(location.pathname).split('/').pop() || '').replace(/\.html$/, '');
  function nbytes(v){ if (v == null) return 0; if (typeof v === 'string') return v.length; if (v.byteLength != null) return v.byteLength; if (v.size != null) return v.size; if (Array.isArray(v)) return JSON.stringify(v).length; if (typeof v === 'object' && v.value) return JSON.stringify(v.value).length; return 0; }
  // ── 部材の 中身を 端末に 覚える（v0.3.3・案 A）──
  //   部材ライブラリ/部材/〇〇.json を 読んだ・書いた ときに IndexedDB（sekkei-spcache）へ 文字の まま 写す。
  //   使う 側（buzai-lib の spPartFull）は 版と 保存日時が 目次と 同じ ときだけ この 写しを 使う（違えば SP から 読む）
  var FC_DIR = /\/業務アプリ\/部材ライブラリ\/部材$/, fcDb = null;
  function fcOpen(){ return fcDb || (fcDb = new Promise(function(ok, ng){ try { var r = indexedDB.open('sekkei-spcache', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('f'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ng(r.error); }; } catch (e) { ng(e); } })); }
  function fcKey(fp, fn){ return FC_DIR.test(String(fp || '')) && /\.json$/i.test(fn || '') ? String(fn) : ''; }
  function fcPut(k, txt){ if (!k || typeof txt !== 'string') return; fcOpen().then(function(db){ try { db.transaction('f', 'readwrite').objectStore('f').put({ t:txt, at:Date.now() }, k); } catch (e) {} }, function(){}); }
  function fcGet(k){ return fcOpen().then(function(db){ return new Promise(function(ok){ try { var r = db.transaction('f').objectStore('f').get(k); r.onsuccess = function(){ ok(r.result && r.result.t || null); }; r.onerror = function(){ ok(null); }; } catch (e) { ok(null); } }); }, function(){ return null; }); }
  window.SKFC = { get:function(fn){ return fcGet(String(fn)); }, put:function(fn, txt){ fcPut(String(fn), txt); },
    clear:function(){ return fcOpen().then(function(db){ db.transaction('f', 'readwrite').objectStore('f').clear(); }); } };
  function fcHook(n, a, x){ try {
    if (n === 'downloadJsonFromFolderPassFromTekkyo') fcPut(fcKey(a[0], a[1]), x);
    else if (n === 'uploadJsonToFolderPassFromTekkyo') fcPut(fcKey(a[2], a[1]), a[0]); } catch (e) {} }
  // 通信で ない 処理（読んだ あとの 組み立て 等）も 同じ 記録に（v0.3.4・2026-12-14 本人の 記録で 読み終わりから 22 秒 空いた）
  window.skNetMark = function(fn, path, ms, kb){ try { var L = netLog(); L.push({ at:Date.now(), page:PAGE, how:'処理', fn:fn, path:path || '', kb:kb || 0, ms:Math.round(ms || 0), ok:true, up:false, local:true }); if (L.length > 800) L.splice(0, L.length - 800); } catch (e) {} };
  // 画面が 止まった 記録（v0.3.5・2026-12-15 本人「保存すると ページが 応答しません」）：1 秒 以上 止まった 所を 同じ 記録に（どの 画面の どの 処理か）
  try { new PerformanceObserver(function(l){ l.getEntries().forEach(function(e){ if (e.duration < 1000) return;
      var s = (e.scripts || []).slice().sort(function(x, y){ return y.duration - x.duration; })[0];
      window.skNetMark('⚠ 画面が 止まった', s ? ((s.sourceFunctionName || '(無名)') + ' ・ ' + String(s.sourceURL || '').split('/').pop() + ' ・ ' + (s.invoker || '')) : '', e.duration, 0); }); })
    .observe({ type:'long-animation-frame' }); } catch (e) {}
  // SharePoint へ 送る 間は 自動で バー（v0.3.6）：続けて 送る 分は 1 つの まとまりで 数える（送り終わって 1 秒 何も 来なければ 区切る）
  //   ほかの バー（PDF を 作る・まとめて 保存 など）が 出て いる 間は その 行に まかせて 出さない
  var UP = { act:0, done:0, all:0, fn:'', t:0 };
  function upDraw(){ if (skProgBusy()) { skProgEnd('spup'); return; } var nm = UP.fn ? '：' + String(UP.fn).replace(/\.json$/i, '') : '';
    if (UP.all > 1) skProg('spup', 'SharePoint に 保存中' + nm, UP.done, UP.all); else skProg('spup', 'SharePoint に 保存中' + nm); }
  function upStart(fn){ clearTimeout(UP.t); UP.act++; UP.all++; UP.fn = fn || UP.fn; upDraw(); var ended = false;
    return function(){ if (ended) return; ended = true; UP.act--; UP.done++; if (UP.act > 0) { upDraw(); return; }
      skProgEnd('spup'); UP.t = setTimeout(function(){ if (UP.act) return; UP.done = UP.all = 0; UP.fn = ''; }, 1000); }; }   // 幕は 0.5 秒 残る ので 続けて 送る ときも ちらつかない
  var LOGN = /FromTekkyo$|^_fetchStonePriceListItems$/, logged = null, logBase = null;
  function logWrap(base){ if (!base || typeof Proxy !== 'function') return base; if (logged && logBase === base) return logged; logBase = base;
    logged = new Proxy({}, {
      get: function(t, n){ var v; try { v = base[n]; } catch (e) { return undefined; }
        if (typeof v !== 'function') return v;
        if (typeof n !== 'string' || !LOGN.test(n)) return function(){ return v.apply(base, arguments); };
        return function(){ var a = arguments, t0 = performance.now(), up = /^upload|^rename/.test(n), fp = '', fn = '', sz = 0;
          if (/^upload/.test(n)) { sz = nbytes(a[0]); fn = a[1]; fp = a[2]; } else if (/^rename/.test(n)) { fp = a[0]; fn = a[1]; } else { fp = a[0] || ''; fn = a[1] || ''; }
          var L = netLog(), r = { at:Date.now(), page:PAGE, how:direct() ? 'opener' : 'bc', fn:n.replace(/InFolderPassFromTekkyo$|FromFolderPassFromTekkyo$|ToFolderPassFromTekkyo$|FromTekkyo$/, '').replace(/^_fetch/, ''), path:String(fp || '').replace(/^\/業務アプリ\//, '') + (fn ? '/' + fn : ''), kb:0, ms:0, ok:null, up:up };
          L.push(r); if (L.length > 800) L.splice(0, L.length - 800);
          var upEnd = /^upload/.test(n) ? upStart(fn) : null;
          var p; try { p = v.apply(base, a); } catch (e) { if (upEnd) upEnd(); r.ms = Math.round(performance.now() - t0); r.ok = false; r.err = String(e && e.message || e).slice(0, 80); throw e; }
          return Promise.resolve(p).then(function(x){ if (upEnd) upEnd(); r.ms = Math.round(performance.now() - t0); r.ok = true; fcHook(n, a, x); r.kb = Math.round((up ? sz : nbytes(x)) / 102.4) / 10; return x; },
            function(e){ if (upEnd) upEnd(); r.ms = Math.round(performance.now() - t0); r.ok = false; r.err = String(e && e.message || e).slice(0, 80); throw e; }); }; },
      has: function(t, n){ try { return n in base; } catch (e) { return false; } }
    });
    return logged; }
  return {
    host: function(){ return logWrap(wrap(direct() || viaBc())); },
    on: function(){ return !!(direct() || viaBc()); },
    how: function(){ return direct() ? 'opener' : viaBc() ? 'bc' : ''; },
    // つながり が 変わったら 呼ぶ（画面の 表示を 合わせる）
    watch: function(f){ subs.push(f); }
  };
})();
