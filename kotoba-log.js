// 言葉で直す の やりとりの 記録（図面 v0.9.238・モデリング v0.8.327）
//   本人（2026-12-27）「コメントボックスが小さく、入力しずらい。過去のコメントも見れるように。これで決めるを押さないと実行されなかった → 自動実行していい、ダメなら元に戻せるように」
//   zumen-kotoba.js（加工図面）と kumitate.html（モデリング）が 同じ ものを 使う。部材・案件ごとに この 端末に 覚える（ぜんぶで 150 件まで・古い ものから 捨てる）
//   1 件＝{ id, t:時刻, q:本人の 言葉, a:AI の 言葉や できなかった 理由, r:[[どこ, 何, 前, 後]], s:'ok' 直した｜'back' 元に 戻した｜'' 聞き返しなど, e:1 できなかった だけ }
(function(){
  var MAX = 150, SEQ = 0;
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  function brk(v){ return esc(v).replace(/([のを])(?=.)/g, '$1<wbr>'); }   // 数の 途中では 折らない
  function vl(v){ return esc(v).replace(/×/g, '×<wbr>'); }   // 長い 数は × の 後で 折る
  var CSS = '.klg{display:flex;flex-direction:column;gap:6px}.klg.all{max-height:38vh;overflow:auto;overscroll-behavior:contain;padding-right:4px}.klg .kld{text-align:center;color:#778;font-size:12px}.klg .klu{text-align:right}.klg .klu span{display:inline-block;max-width:88%;text-align:left;background:#dfeafb;border-radius:10px;padding:5px 10px;cursor:pointer;white-space:pre-wrap;overflow-wrap:anywhere}.klg .klu span:hover{outline:2px solid #9dbbe8}' +
    '.klg .klc{align-self:flex-start;max-width:94%;box-sizing:border-box;background:#f1f2f5;border-radius:10px;padding:6px 10px}.klg .klc.e{color:#b42020;font-weight:700}.klg table{border-collapse:collapse;max-width:100%}.klg td{padding:1px 8px 1px 0!important;vertical-align:baseline;border:0;word-break:keep-all}.klg .n{font-weight:700}.klg td.a{color:#667;white-space:nowrap}.klg td.z{font-weight:700;color:#b4500a}.klg td.a+td,.klg td.z.w{white-space:nowrap}' +
    '.klg .klf{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;margin-top:4px}.klg .klf b{color:#1f7a45}.klg .back .klc{opacity:.6}.klg .back .klf b{color:#667}.klg .klf button{background:#fff!important;color:#1d2a3e!important;border:2px solid #aab4c8!important;border-radius:8px!important;padding:5px 12px!important;font-weight:700}.klg .klf button:hover{border-color:#1f3a5f!important}.klg .klm{color:#556;font-size:13px}.klg .klm.e{color:#b42020;font-weight:700}';
  function create(app){
    var KEY = 'kotoba.log.' + app, id = null, L = [], T0 = Date.now(), all = false;
    if (!document.getElementById('klgCss')) { var st = document.createElement('style'); st.id = 'klgCss'; st.textContent = CSS; document.head.appendChild(st); }
    function read(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
    function save(){ if (!id) return; var o = read(), P = []; o[id] = L.map(function(x){ return { id:x.id, t:x.t, q:x.q, a:x.a || undefined, r:x.r && x.r.length ? x.r : undefined, s:x.s || undefined, e:x.e || undefined }; });
      Object.keys(o).forEach(function(k){ (o[k] || []).forEach(function(x){ P.push(x.t); }); }); if (P.length > MAX) { var lim = P.sort(function(a, b){ return b - a; })[MAX - 1]; Object.keys(o).forEach(function(k){ o[k] = o[k].filter(function(x){ return x.t >= lim; }); if (!o[k].length) delete o[k]; }); }
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }   // 端末が 満杯の ときは 覚えない（直しは 続けられる）
    // 部材・案件を 切り替えた：その 記録を 読む。k が 空＝覚えない（この 画面の 間だけ）
    function open(k){ if (k === id) return false; id = k; all = false; T0 = Date.now(); L = (k && read()[k] || []).slice(); return true; }
    function add(e){ e.id = Date.now().toString(36) + (++SEQ).toString(36); e.t = Date.now(); e.mem = 1; L.push(e); save(); return e; }
    function mark(e, s){ if (!e || e.s === s) return; e.s = s; save(); }
    function get(i){ return L.filter(function(x){ return x.id === i; })[0]; }
    // Claude に 渡す：この 画面で 直して、いまも そのままの もの
    function past(){ return L.filter(function(x){ return x.mem && x.s === 'ok'; }).slice(-5).map(function(x){ return x.q + '（直した所：' + (x.r || []).slice(0, 6).map(function(r){ return r[0] + ' ' + r[1] + (r[2] !== '' && r[2] != null ? ' ' + r[2] + '→' : ' ') + r[3]; }).join('、') + '）'; }); }
    function one(x, back){ var r = x.r || [];
      return '<div class="' + (x.s === 'back' ? 'back' : '') + '" style="display:contents"><div class="klu"><span data-klq="' + x.id + '" title="押すと この 言葉が 欄に 入る">' + esc(x.q) + '</span></div><div class="klc' + (x.e ? ' e' : '') + '"' + (x.s === 'back' ? ' style="opacity:.6"' : '') + '>' +
        (r.length ? '<table>' + r.slice(0, 7).map(function(q){ var n = typeof q[3] === 'number' || String(q[3]).length < 12; return '<tr><td class="n"' + (String(q[0]).length < 8 ? ' style="white-space:nowrap"' : '') + '>' + (String(q[0]).length < 8 ? esc(q[0]) : brk(q[0])) + '</td><td>' + brk(q[1]) + '</td>' + (q[2] === '' || q[2] == null ? '<td class="z' + (n ? ' w' : '') + '" colspan="3">' : '<td class="a"' + (String(q[2]).length > 11 ? ' style="white-space:normal"' : '') + '>' + vl(q[2]) + '</td><td>→</td><td class="z' + (n ? ' w' : '') + '">') + vl(q[3]) + '</td></tr>'; }).join('') + '</table>' + (r.length > 7 ? '<div class="klm">ほか ' + (r.length - 7) + ' か所</div>' : '') : '') +
        (x.a ? '<div class="' + (r.length ? 'klm' + (/✕/.test(x.a) ? ' e' : '') : '') + '">' + (r.length ? '' : '🤖 ') + esc(x.a) + '</div>' : '') +
        (x.s ? '<div class="klf"><b>' + (x.s === 'ok' ? '✓ 直しました' : '元に 戻しました') + '</b>' + (back || '') + '</div>' : '') + '</div></div>'; }
    // btn(entry)＝［元に戻す］などの HTML。しまって いる ときは いちばん 新しい 直しと、その 後の 聞き返し だけ
    function html(btn){ var S = L; if (!all) { S = L.filter(function(x){ return x.t >= T0; }); for (var i = S.length - 1; i > 0 && !S[i].s && !S[i].e; i--); S = S.slice(Math.max(i, S.length - 4, 0)); } if (!S.length) return ''; var d0 = '', W = '日月火水木金土';
      return '<div class="klg' + (all ? ' all' : '') + '">' + S.map(function(x){ var d = new Date(x.t), s = d.getMonth() + 1 + '/' + d.getDate() + '（' + W[d.getDay()] + '）', h = all && s !== d0 ? '<div class="kld">' + s + '</div>' : ''; d0 = s; return h + one(x, btn ? btn(x) : ''); }).join('') + '</div>'; }
    return { open:open, add:add, mark:mark, get:get, past:past, html:html, list:function(){ return L; }, all:function(v){ if (v != null) all = !!v; return all; },
      // ［過去の やりとり］の 字
      label:function(){ return all ? '▴ しまう' : '🕘 過去の やりとり' + (L.length ? '（' + L.length + '）' : ''); },
      // 見える 所まで 巻く
      end:function(box){ var a = box.querySelector('.klg.all'); if (a) a.scrollTop = a.scrollHeight; } }; }
  // 打った 分だけ 高く なる 欄（2 行から）
  function grow(t){ var f = function(){ t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 4, Math.max(90, innerHeight * 0.3)) + 'px'; }; t.addEventListener('input', f); return f; }
  window.KotobaLog = { create:create, grow:grow };
})();
