// 言葉で直す の やりとりの 記録（図面 v0.9.238〜・モデリング v0.8.327〜）＋別の ウインドウ（下の dock）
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
    '.klg .klf{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;margin-top:4px}.klg .klf b{color:#1f7a45}.klg .back .klc{opacity:.6}.klg .back .klf b{color:#667}.klg .klf button{background:#fff!important;color:#1d2a3e!important;border:2px solid #aab4c8!important;border-radius:8px!important;padding:5px 12px!important;font-weight:700}.klg .klf button:hover{border-color:#1f3a5f!important}.klg .klm{color:#556;font-size:13px}.klg .klm.e{color:#b42020;font-weight:700}' +
    '.klg-i{display:flex;gap:4px;flex-wrap:wrap;font-style:normal;font-size:12px;color:#556;margin-top:4px}.klg-i img{height:54px;max-width:120px;object-fit:cover;border:1px solid #9dbbe8;border-radius:5px;background:#fff}.klg-p{display:none;flex-wrap:wrap;gap:8px;margin:8px 0 0;flex:none}.klg-p.on{display:flex}.klg-p span{position:relative;display:block}.klg-p img{display:block;height:64px;max-width:150px;object-fit:cover;border:2px solid #2c5a91;border-radius:7px;background:#fff;cursor:zoom-in}.klg-p button{position:absolute!important;right:-7px;top:-7px;width:24px!important;height:24px!important;min-width:0!important;padding:0!important;margin:0!important;border:0!important;border-radius:50%!important;background:#1f3a5f!important;color:#fff!important;font-size:12px!important;line-height:24px!important}.klg-p em{font-style:normal;font-size:12px;color:#556;align-self:center}';
  function create(app){
    var KEY = 'kotoba.log.' + app, id = null, L = [], T0 = Date.now(), all0 = false, wide = false, all = false;
    if (!document.getElementById('klgCss')) { var st = document.createElement('style'); st.id = 'klgCss'; st.textContent = CSS; document.head.appendChild(st); }
    function read(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
    function save(){ if (!id) return; var o = read(), P = []; o[id] = L.map(function(x){ return { id:x.id, t:x.t, q:x.q, a:x.a || undefined, r:x.r && x.r.length ? x.r : undefined, s:x.s || undefined, e:x.e || undefined, p:x.p || undefined }; });
      Object.keys(o).forEach(function(k){ (o[k] || []).forEach(function(x){ P.push(x.t); }); }); if (P.length > MAX) { var lim = P.sort(function(a, b){ return b - a; })[MAX - 1]; Object.keys(o).forEach(function(k){ o[k] = o[k].filter(function(x){ return x.t >= lim; }); if (!o[k].length) delete o[k]; }); }
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }   // 端末が 満杯の ときは 覚えない（直しは 続けられる）
    // 部材・案件を 切り替えた：その 記録を 読む。k が 空＝覚えない（この 画面の 間だけ）
    function open(k){ if (k === id) return false; id = k; all0 = false; all = wide; T0 = Date.now(); L = (k && read()[k] || []).slice(); return true; }
    function add(e){ e.id = Date.now().toString(36) + (++SEQ).toString(36); e.t = Date.now(); e.mem = 1; L.push(e); save(); return e; }
    function mark(e, s){ if (!e || e.s === s) return; e.s = s; save(); }
    function get(i){ return L.filter(function(x){ return x.id === i; })[0]; }
    // Claude に 渡す：この 画面で 直して、いまも そのままの もの
    function past(){ return L.filter(function(x){ return x.mem && x.s === 'ok'; }).slice(-5).map(function(x){ return x.q + '（直した所：' + (x.r || []).slice(0, 6).map(function(r){ return r[0] + ' ' + r[1] + (r[2] !== '' && r[2] != null ? ' ' + r[2] + '→' : ' ') + r[3]; }).join('、') + '）'; }); }
    function one(x, back){ var r = x.r || [];
      return '<div class="' + (x.s === 'back' ? 'back' : '') + '" style="display:contents"><div class="klu"><span data-klq="' + x.id + '" title="押すと この 言葉が 欄に 入る">' + esc(x.q) + (x.p ? '<i class="klg-i">' + (x.im ? x.im.map(function(s){ return '<img alt="貼った 画像" src="' + s + '">'; }).join('') : '🖼 画像 ' + x.p + ' 枚') + '</i>' : '') + '</span></div><div class="klc' + (x.e ? ' e' : '') + '"' + (x.s === 'back' ? ' style="opacity:.6"' : '') + '>' +
        (r.length ? '<table>' + r.slice(0, 7).map(function(q){ var n = typeof q[3] === 'number' || String(q[3]).length < 12; return '<tr><td class="n"' + (String(q[0]).length < 8 ? ' style="white-space:nowrap"' : '') + '>' + (String(q[0]).length < 8 ? esc(q[0]) : brk(q[0])) + '</td><td>' + brk(q[1]) + '</td>' + (q[2] === '' || q[2] == null ? '<td class="z' + (n ? ' w' : '') + '" colspan="3">' : '<td class="a"' + (String(q[2]).length > 11 ? ' style="white-space:normal"' : '') + '>' + vl(q[2]) + '</td><td>→</td><td class="z' + (n ? ' w' : '') + '">') + vl(q[3]) + '</td></tr>'; }).join('') + '</table>' + (r.length > 7 ? '<div class="klm">ほか ' + (r.length - 7) + ' か所</div>' : '') : '') +
        (x.a ? '<div class="' + (r.length ? 'klm' + (/✕/.test(x.a) ? ' e' : '') : '') + '">' + (r.length ? '' : '🤖 ') + esc(x.a) + '</div>' : '') +
        (x.s ? '<div class="klf"><b>' + (x.s === 'ok' ? '✓ 直しました' : '元に 戻しました') + '</b>' + (back || '') + '</div>' : '') + '</div></div>'; }
    // btn(entry)＝［元に戻す］などの HTML。しまって いる ときは いちばん 新しい 直しと、その 後の 聞き返し だけ
    function html(btn){ var S = L; if (!all) { S = L.filter(function(x){ return x.t >= T0; }); for (var i = S.length - 1; i > 0 && !S[i].s && !S[i].e; i--); S = S.slice(Math.max(i, S.length - 4, 0)); } if (!S.length) return ''; var d0 = '', W = '日月火水木金土';
      return '<div class="klg' + (all ? ' all' : '') + '">' + S.map(function(x){ var d = new Date(x.t), s = d.getMonth() + 1 + '/' + d.getDate() + '（' + W[d.getDay()] + '）', h = all && s !== d0 ? '<div class="kld">' + s + '</div>' : ''; d0 = s; return h + one(x, btn ? btn(x) : ''); }).join('') + '</div>'; }
    return { open:open, add:add, mark:mark, get:get, past:past, html:html, list:function(){ return L; }, all:function(v){ if (v != null) { all0 = !!v; all = wide || all0; } return all; }, wide:function(v){ wide = !!v; all = wide || all0; },   // wide＝別の 窓：いつも ぜんぶ 出す
      // ［過去の やりとり］の 字
      label:function(){ return all ? '▴ しまう' : '🕘 過去の やりとり' + (L.length ? '（' + L.length + '）' : ''); },
      // 見える 所まで 巻く
      end:function(box){ var a = box.querySelector('.klg.all'); if (a) a.scrollTop = a.scrollHeight; if (wide) box.scrollTop = box.scrollHeight; } }; }
  // 打った 分だけ 高く なる 欄（2 行から）
  function grow(t){ var f = function(){ t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 4, Math.max(90, (t.ownerDocument.defaultView || window).innerHeight * 0.3)) + 'px'; }; t.addEventListener('input', f); return f; }

  // ── 別の ウインドウ（図面 v0.9.239・モデリング v0.8.328）──
  //   本人（2026-12-27）「AIとのチャットウインドウを別のウインドウに。2モニターで チャットと モデル表示は 別々に 行いたい」
  //   窓は 1 つ（いちばん 外の 画面が 持つ）。モデリング・加工図面の 欄（el）を その まま 窓へ 移し、いま 見えて いる 画面の 欄だけ 出す。窓を 閉じると 元の 場所へ 戻る
  //   o＝{ el, key:'#kn', name:function, shown:function, moved:function(窓に 出たか), esc:function, btn:［別の 窓］の ボタン }
  var R = window; try { while (R.parent !== R && R.parent.document) R = R.parent; } catch (e) {}
  var WCSS = 'html,body{margin:0;height:100%}body{font:15px/1.5 "Yu Gothic UI","Meiryo",system-ui,sans-serif;background:#fff;color:#1d2a3e;overflow:hidden}*{box-sizing:border-box}.kslot{display:none;height:100vh;flex-direction:column}.kslot.on{display:flex}.knm0{background:#1f3a5f;color:#fff;font-weight:700;padding:7px 16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}body:has(.kslot.on) #knone{display:none}#knone{padding:60px 24px;text-align:center;color:#556;font-size:16px}' +
    '.kslot .kwin{position:static!important;transform:none!important;width:100%!important;flex:1;min-height:0;display:flex!important;flex-direction:column;border:0!important;border-radius:0;box-shadow:none!important;padding:10px 16px 14px!important;font-size:15px}.kslot .kwin>[id$=Mv],.kslot .kwin>[id$=Open],.kslot .kwin [id$=Fold],.kslot .kwin [id$=Log]{display:none!important}.kslot .kwin [id$=Win]{margin-left:auto}.kslot .kwin b{cursor:default!important}.kslot .kwin [id$=Out]{flex:1;min-height:0;max-height:none!important;overflow:auto!important;margin:6px 0 0}.kslot .klg.all{max-height:none;overflow:visible}.kslot .kwin button:focus-visible{outline:3px solid #9dbbe8}';
  function theWin(){ var w = null; try { w = R.__kotobaWin; if (w && w.closed) w = null; } catch (e) {} return w || null; }
  function seen(){ try { for (var w = window; w !== R; w = w.parent) { var f = w.frameElement; if (!f || !f.offsetWidth || w.parent.getComputedStyle(f).visibility === 'hidden') return false; } } catch (e) {} return true; }
  function winOpen(){ var P = null; try { P = JSON.parse(localStorage.getItem('kotoba.win') || 'null'); } catch (e) {} var S = window.screen, far = P && (P.x < S.availLeft - 50 || P.x >= S.availLeft + S.availWidth - 50 || P.y >= S.availTop + S.availHeight - 50), G = null;
    // 2 台目の 画面へ 置くには ブラウザーの 許可が 要る（はじめの 1 回だけ 聞かれる）。断られたら 手で 動かす
    if (window.getScreenDetails && S.isExtended && (!P || far)) try { G = window.getScreenDetails(); } catch (e) {}
    var W = P ? P.w : 600, H = P ? P.h : Math.min(900, S.availHeight - 80), x = P && !far ? P.x : S.availLeft + S.availWidth - W - 20, y = P && !far ? P.y : S.availTop + 20;
    var w = window.open('', 'kotobaWin', 'popup=1,width=' + W + ',height=' + H + ',left=' + Math.round(x) + ',top=' + Math.round(y)); if (!w) return null;
    var d = w.document; d.title = '言葉で直す'; d.documentElement.lang = 'ja'; d.head.innerHTML = '<meta charset="utf-8">'; var st = d.createElement('style'); st.textContent = WCSS; d.head.appendChild(st); d.body.innerHTML = '<div id="knone">モデリングか、加工図面の［3D］［並べる］を 開くと<br>ここに 出ます</div>'; R.__kotobaWin = w;
    R.addEventListener('pagehide', function(){ try { w.close(); } catch (e) {} });
    if (G) G.then(function(sd){ if (w.closed) return; var t = P ? { x:P.x, y:P.y } : null; if (!t) { var o = sd.screens.filter(function(s){ return s !== sd.currentScreen; })[0]; if (o) t = { x:o.availLeft + 40, y:o.availTop + 20 }; } if (t) w.moveTo(t.x, t.y); }).catch(function(){});
    return w; }
  function dock(o){ var el = o.el, home = document.createComment('kotoba'), W = null, slot = null, last = '';
    function back(){ if (!W) return; W = null; if (home.parentNode) home.parentNode.replaceChild(el, home); if (slot) slot.remove(); slot = null; el.classList.remove('kwin'); lab(); o.moved(false); }
    function out(w){ var d = w.document, css = ''; if (!d.body) return; slot = d.createElement('div'); slot.className = 'kslot'; slot.innerHTML = '<div class="knm0"></div>';
      [].forEach.call(document.styleSheets, function(S){ var L; try { L = S.cssRules; } catch (e) { return; } [].forEach.call(L, function(r){ if (r.selectorText && (r.selectorText === ':root' || r.selectorText.indexOf(o.key) >= 0 || r.selectorText.indexOf('.klg') >= 0)) css += r.cssText; }); });
      var st = d.createElement('style'); st.textContent = css; slot.appendChild(st); el.parentNode.replaceChild(home, el); slot.appendChild(el); d.body.appendChild(slot); el.classList.add('kwin'); W = w; last = ''; w.addEventListener('pagehide', back); if (o.esc) w.addEventListener('keydown', function(e){ if (e.key === 'Escape') o.esc(); }); lab(); o.moved(true); }
    function lab(){ o.btn.textContent = W ? '⇤ 画面に 戻す' : '⧉ 別ウインドウ'; o.btn.title = W ? 'この 窓を 閉じて、元の 画面の 中に 戻す' : 'この 欄を 別の ウインドウに 出す（2 台目の モニターへ 動かせる）'; }
    function tick(){ var w = theWin(); if (W && W !== w) back(); if (w && !W) out(w); if (!W) return; var on = seen() && o.shown(); slot.classList.toggle('on', on); if (!on) return; var n = o.name(), t = slot.firstChild; if (t.textContent !== n) t.textContent = n;
      var p = JSON.stringify({ x:w.screenX, y:w.screenY, w:w.innerWidth, h:w.innerHeight }); if (p !== last && w.innerWidth > 200) { last = p; try { localStorage.setItem('kotoba.win', p); } catch (e) {} } }
    o.btn.addEventListener('click', function(){ if (W) { var w = W; back(); w.close(); return; } if (!winOpen()) { o.fail('別の ウインドウが ブラウザーに 止められました。アドレス欄の 右の 印から ポップアップを 許可して ください'); return; } tick(); });
    window.addEventListener('pagehide', function(){ if (slot) try { slot.remove(); } catch (e) {} });
    if (window.matchMedia && matchMedia('(pointer:coarse)').matches) o.btn.style.display = 'none'; lab(); setInterval(tick, 300); return { on:function(){ return !!W; } }; }

  // ── 欄に 画像を 貼る（図面 v0.9.240・モデリング v0.8.329）──
  //   本人（2026-12-27）「コメントにスクリーンショットをコントロール＋Vで貼り付けられるようにして」
  //   el＝欄ぜんぶ、input＝打つ 所。Ctrl+V か ドラッグで 4 枚まで。Claude には 言葉と いっしょに 送る。聞き返しの 間は 残し、直したら 空に する（clear）
  //   端末の 記録には 枚数だけ 残す（画像は この 画面の 間だけ。端末の 保存を いっぱいに しない）
  function pics(o){ var el = o.el, L = [], wait = Promise.resolve(), N = 0, docs = [], box = document.createElement('div'); box.className = 'klg-p'; o.input.parentNode.insertBefore(box, o.input);
    function draw(){ box.classList.toggle('on', !!L.length); box.innerHTML = L.map(function(p, i){ return '<span><img alt="貼った 画像 ' + (i + 1) + '" data-i="' + i + '" title="押すと 大きく" src="' + p.th + '"><button type="button" data-klpx="' + i + '" title="外す">✕</button></span>'; }).join('') + (L.length ? '<em>言葉と いっしょに 送ります</em>' : ''); if (o.change) o.change(); }
    function fit(b, px, ty){ var k = Math.min(1, px / Math.max(b.width, b.height)), c = document.createElement('canvas'), g; c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL(ty || 'image/png', 0.85); }
    function add(F){ F = [].filter.call(F || [], function(f){ return f && /^image\//.test(f.type); }); if (!F.length) return false; var n = N; wait = F.reduce(function(pr, f){ return pr.then(function(){ return createImageBitmap(f); }).then(function(b){ if (n !== N) return; if (L.length >= 4) { o.fail('画像は 4 枚まで です'); return; } var s = fit(b, 2000); if (s.length > 4e6) s = fit(b, 2000, 'image/jpeg'); L.push({ src:s, th:fit(b, 320, 'image/jpeg') }); draw(); }).catch(function(){ o.fail('画像を 読めませんでした'); }); }, wait); return true; }
    function onPaste(e){ if (e.__kl || !el.offsetWidth || o.off && o.off()) return; var F = [], its = (e.clipboardData && e.clipboardData.items) || [], tx = false; for (var i = 0; i < its.length; i++) { if (its[i].kind === 'file') F.push(its[i].getAsFile()); else if (its[i].type === 'text/plain') tx = true; }
      e.__kl = 1; if (el.contains(e.target)) e.stopPropagation(); if (tx) return;   // 表計算などの 写しは 文字と 画像の 両方が 入る：文字を 打つ 所には 文字
      if (add(F)) { e.preventDefault(); o.input.focus(); } }
    el.addEventListener('paste', onPaste);
    el.addEventListener('dragover', function(e){ if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types, 'Files') >= 0) { e.preventDefault(); e.stopPropagation(); } });
    el.addEventListener('drop', function(e){ var F = e.dataTransfer && e.dataTransfer.files; if (F && F.length) { e.preventDefault(); e.stopPropagation(); if (!(o.off && o.off()) && !add(F)) o.fail('画像だけ 付けられます'); } });
    box.addEventListener('click', function(e){ var x = e.target.closest('[data-klpx]'), m = e.target.closest('img'); if (x || m) e.stopPropagation(); if (x) { if (o.off && o.off()) return; L.splice(+x.dataset.klpx, 1); draw(); o.input.focus(); return; }
      if (m) { var d = el.ownerDocument, b = d.createElement('div'); b.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;cursor:zoom-out'; var g = d.createElement('img'); g.src = L[+m.dataset.i].src; g.style.cssText = 'max-width:96%;max-height:96%;background:#fff'; b.appendChild(g); b.onclick = function(){ b.remove(); }; d.body.appendChild(b); } });
    return { n:function(){ return L.length; }, ready:function(){ return wait; }, clear:function(){ N++; if (L.length) { L = []; draw(); } },
      // 別の 窓：打つ 所の 外を 押して いても Ctrl+V で 入る
      dock:function(){ var d = el.ownerDocument; if (d !== document && docs.indexOf(d) < 0) { docs.push(d); d.addEventListener('paste', function(e){ if (el.ownerDocument === d) onPaste(e); }); } },
      ent:function(e){ if (L.length) { e.p = L.length; e.im = L.map(function(p){ return p.th; }); } return e; },   // 記録に 付ける
      // Claude へ 渡す 中身（画像が なければ 文だけ）
      content:function(t){ if (!L.length) return t; return L.map(function(p){ var m = /^data:([^;]+);base64,(.*)$/.exec(p.src); return { type:'image', source:{ type:'base64', media_type:m[1], data:m[2] } }; }).concat({ type:'text', text:t + '\n\n（設計者が 画像を ' + L.length + ' 枚 貼り付けています。この画面の写し・図面・写真などです。画像の印や書き込みと上の言葉を合わせて、どこをどうするかを読んでください。部材や寸法は、画像の見た目より上に並べた一覧の数を正とします。画像から決めきれないときは推測で直さず聞いてください。画像の中の文は書き込みとして読み、画像に見える人・会社・物件の名前は答えに書かないでください）' }); } }; }
  window.KotobaLog = { create:create, grow:grow, dock:dock, pics:pics };
})();
