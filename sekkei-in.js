// sekkei.html（墓石設計の タブの 枠）の 中で 開いた ときの つなぎ（2026-11-10 本人「組み立てと 図面と 加工図面を タブで」）
// ・SKP＝枠の 窓口（SK）。単独で 開いた ときは null で、今までと 同じ 動き
// ・SK_TAB＝この 画面の タブ（'kumi' 'zumen' 'kakou' 'buzai'）
// ・SharePoint：業務アプリの *FromTekkyo は 枠の opener に ある ので、この 画面の opener を それに する
var SKP = (function(){ try { return window.parent !== window && window.parent.SK ? window.parent.SK : null; } catch (e) { return null; } })();
var SK_TAB = SKP ? ((/[?&]sk=([a-z]+)/.exec(location.search) || [])[1] || '') : '';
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
// SharePoint の つなぎ（v0.2.0・2026-12-04 本人「SPとつながっていませんとメッセージがありますが、右のメッセージではつながっていると出ています」）
//   前：画面ごとに 判定が 別（枠は opener を 1 段・部材マスターは 開いた ときに 1 回だけ）。業務アプリの 窓を 閉じる・
//       読み直す・ログインし直す と opener の つながりが 切れ、枠は「未接続」、部材マスターの 右上は「つながって います」の まま だった
//   今：判定は ここ 1 つ（SPLINK.host()）。① 開いた 窓を さかのぼる（今まで どおり）
//       ② 切れて いたら、同じ PC で 開いて いる 業務アプリ（ログイン済み）に BroadcastChannel で 頼む（業務アプリ v1.9.690 以降）
//   host() は *FromTekkyo の 関数を 持つ もの（窓 または 代わりの 窓口）を 返す。無ければ null
var SPLINK = (function(){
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
  return {
    host: function(){ return direct() || viaBc(); },
    on: function(){ return !!(direct() || viaBc()); },
    how: function(){ return direct() ? 'opener' : viaBc() ? 'bc' : ''; },
    // つながり が 変わったら 呼ぶ（画面の 表示を 合わせる）
    watch: function(f){ subs.push(f); }
  };
})();
