// 部材ライブラリと セットの 分け方（2026-11-08 本人）：
//   部材（buzai/1）＝ 形の モデル ＋ 図面の 情報。部材ライブラリ（SharePoint の 部材ライブラリ/部材/<id>.json）に 1 つずつ。
//   セット（buzai-set/2）＝ 枠（役目・部材の id と 版・左右反転・置き場所）＋ ルール。部材の 中身は 入れない。
//   分類は 2 段（大きな 分類 × 役目）。ルールは 役目に 付ける。和型・洋型・寸・メーカーは タグ。
//   差し替えは 部材の 大きさの まま 置く（幅の 中心・前の 面 そろえ）。ルールの ある 役目は ルールで 置き直す。
// 前の 形の セット（buzai-set/1：parts[].part に 部材を 丸ごと）は 読む ときに 自動で 分ける（左右で 同じ 石は 左右反転で 1 つ）。
// 組み立て（kumitate.html）と 図面（zumen.html）で 共通。Three なし・node でも 動く。
(function(root){
  var BUNRUI = [
    { g:'石塔の 本体', roles:['竿', 'スリン', '上台', '中台'] },
    { g:'石塔の 台まわり', roles:['芝台前', '芝台横', '芝台後', '拝石'] },
    { g:'供養具', roles:['水鉢', '花立', '香炉', '香炉皿', '線香立'] },
    { g:'外柵', roles:['階段', '中仕切', '拝石台', '腰石前', '腰石横', '腰石後', '羽目', '羽目柱', '親柱', '笠石'] },
    { g:'納骨室', roles:['カロート'] },
    { g:'その他', roles:['塔婆柱', '墓誌', '灯籠', '敷石', '物置台', '金具'] }
  ];
  // 名前から 役目（長い ものから。拝石台＞拝石、羽目柱＞羽目、中台横・中台後＞中台）
  var ROLE_WORDS = [];  // 「下台」は 分類に 無い（v0.3.14・2026-11-17 本人「下台は 存在しない」）
  BUNRUI.forEach(function(b){ b.roles.forEach(function(r){ ROLE_WORDS.push(r); }); });
  ROLE_WORDS.sort(function(a, b){ return b.length - a.length; });
  var ALIAS = [[/香皿/, '香炉皿'], [/塔婆/, '塔婆柱'],   // 香皿＝香炉皿（既製品・v0.8.216）
     [/棹/, '竿'], [/水鉢/, '水鉢'], [/香炉/, '香炉'], [/花立/, '花立'], [/カロート|納骨/, 'カロート']];
  function baseName(n){ return String(n || '').replace(/[（(][左右][）)]/g, '').trim(); }
  function roleOf(name){
    var n = baseName(name);
    for (var i = 0; i < ROLE_WORDS.length; i++) if (n.indexOf(ROLE_WORDS[i]) >= 0) return ROLE_WORDS[i];
    for (var j = 0; j < ALIAS.length; j++) if (ALIAS[j][0].test(n)) return ALIAS[j][1];
    var m = /^(中台|上台|下台|芝台)/.exec(n); if (m) return m[1] === '芝台' ? '芝台横' : m[1] === '下台' ? '中台' : m[1];  // 下台は 無い 役目（2026-11-17 本人）。前の データの「下台」は 中台に
    return '';
  }
  function groupOf(role){ for (var i = 0; i < BUNRUI.length; i++) if (BUNRUI[i].roles.indexOf(role) >= 0) return BUNRUI[i].g; return 'その他'; }
  function clone(o){ return JSON.parse(JSON.stringify(o)); }
  // 既製品（石では ない 品：香炉皿など・2026-11-18 本人）。才数・石種・石目に 入れない
  var KISEI_ROLES = ['香炉皿'];
  function isKisei(p){ return !!p && (!!p.kisei || !!(p.shape && p.shape.kisei) || KISEI_ROLES.indexOf(p.role || roleOf(p.name)) >= 0); }
  // 金具（L 金具・アンカーなど。石では ない）。足した 金具・セットに 入った 金具（役目・ボルトが 抜けた 枠）・回した 金具でも 同じ 答えに なる ように
  // 役目／形の 役目・分類／ボルト／名前（部材・形）の どれかで 見る。モデリングの 目地・図面化（部品寸法表・加工指示図・部品詳細図）・才数で 共通（2026-11-24 本人「金具は 石材では ないので 図面化しないで」）
  function isKana(q){ var s = q && q.shape; return !!q && (!!q.kana || q.role === '金具' || !!(s && ((s.bolts && s.bolts.length) || s.role === '金具' || s.category === '金具')) || /金具/.test(q.name || '') || /金具/.test(s && s.name || '')); }

  // 石では ない 部材（金具・既製品）。加工図面・部品寸法表・才数に 出さない 判定は これ 1 つ（2026-12-10 本人「花立と 香皿で ルールを 統一」）
  function notStone(q){ return isKana(q) || isKisei(q); }

  // ── 左右反転（x を 反対に。側面の 穴は 左の 面 ⇔ 右の 面）──
  function flipPts(pts){ return pts.map(function(q){ var r = q.slice(); r[0] = -q[0]; return r; }).reverse(); }
  function flipView(v, side){
    if (!v) return v; var o = clone(v);
    if (!side) { if (o.out) o.out = flipPts(o.out); (o.holes || []).forEach(function(h){ if (h.pts) h.pts = flipPts(h.pts); if (h.x != null) h.x = -h.x; if (h.fit && (h.fit.x === 'L' || h.fit.x === 'R')) h.fit.x = h.fit.x === 'L' ? 'R' : 'L'; }); (o.cuts || []).forEach(function(c){ if (c.pts) c.pts = flipPts(c.pts); }); }
    else (o.holes || []).forEach(function(h){ if (h.from === 'left') h.from = 'right'; else if (h.from === 'right') h.from = 'left'; });
    return o;
  }
  function mirror(part){
    if (!part) return part; var p = clone(part);
    (p.components || []).forEach(function(c){ var v = c.shape && c.shape.views; if (!v) return;
      ['front', 'top', 'back', 'bottom'].forEach(function(k){ if (v[k]) v[k] = flipView(v[k], false); }); if (v.side) v.side = flipView(v.side, true); });
    p.__mirror = !part.__mirror; return p;
  }
  // 形が 同じか（点は 0.1 mm に まるめ、並びの 向きは 問わない）
  function sig(part){
    var c = part && part.components && part.components[0], v = c && c.shape && c.shape.views; if (!v) return null;
    function ps(pts){ return (pts || []).map(function(q){ return Math.round(q[0] * 10) + ',' + Math.round(q[1] * 10); }).sort().join(' '); }
    var o = {}; Object.keys(v).sort().forEach(function(k){ var x = v[k]; if (!x || typeof x !== 'object') { o[k] = x; return; }
      o[k] = { out:ps(x.out), holes:(x.holes || []).map(function(h){ return ps(h.pts) + '|' + h.depth + '|' + (h.from || ''); }).sort(), cuts:(x.cuts || []).map(function(q){ return ps(q.pts) + '|' + q.y0 + '|' + q.y1; }).sort(), W:x.W, D:x.D, H:x.H }; });
    return JSON.stringify(o);
  }
  function sameShape(a, b){ var x = sig(a), y = sig(b); return !!x && x === y; }
  // 大きさ違いの 形が 同じか：a を b の 大きさに（buzai-engine の 決まりで）伸ばして 重ね、いちばん 大きい ずれ（mm）と その 場所。
  // 面が 片方に しか 無い・穴の 数が ちがう ときは Infinity（v0.3.9）
  function shapeGap(a, b){
    var BZ = root.BZ; if (!BZ || !BZ.scaleViews) return { gap:Infinity, where:'' };
    var va = a && a.components && a.components[0] && a.components[0].shape && a.components[0].shape.views, vb = b && b.components && b.components[0] && b.components[0].shape && b.components[0].shape.views;
    if (!va || !vb || !va.front || !vb.front) return { gap:Infinity, where:'形の データ' };
    if ((va.asm || vb.asm) && JSON.stringify(va.asm || 0) !== JSON.stringify(vb.asm || 0)) return { gap:Infinity, where:'組み立て' };   // 組み立ての 金具（v0.3.85）は 外形が どれも 四角なので 中身で
    var pv = function(p, k){ var x = p.params && p.params[k]; return x ? +(x.value != null ? x.value : x.default) : 0; };
    var W = pv(b, 'W'), D = pv(b, 'D'), H = pv(b, 'H'); if (!(W > 0 && D > 0 && H > 0)) return { gap:Infinity, where:'大きさ' };
    var A = BZ.scaleViews(va, W, D, H), B = BZ.scaleViews(vb, W, D, H), worst = { gap:0, where:'' };
    var NM = { front:'正面', side:'右側面', top:'天面' };
    function hd(P, Q){ if (!P || !Q || !P.length || !Q.length) return (P && P.length) === (Q && Q.length) ? 0 : Infinity; var m = 0;
      [[P, Q], [Q, P]].forEach(function(z){ z[0].forEach(function(p){ var d = Infinity; z[1].forEach(function(q){ d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); }); m = Math.max(m, d); }); }); return m; }
    function put(g, w){ if (g > worst.gap) worst = { gap:g, where:w }; }
    ['front', 'side', 'top'].forEach(function(k){ var x = A[k], y = B[k];
      if (!x && !y) return; if (!x || !y) { if ((x && (x.out || (x.holes || []).length)) || (y && (y.out || (y.holes || []).length))) put(Infinity, NM[k] + 'の 図'); return; }
      put(hd(x.out, y.out), NM[k] + 'の 外形');
      var hx = x.holes || [], hy = y.holes || []; if (hx.length !== hy.length) { put(Infinity, NM[k] + 'の 穴の 数'); return; }
      var used = [];
      hx.forEach(function(h){ var bi = -1, bd = Infinity; hy.forEach(function(g, j){ if (used.indexOf(j) >= 0) return; var d = hd(h.pts, g.pts); if (d < bd) { bd = d; bi = j; } });
        if (bi < 0) return; used.push(bi); put(bd, NM[k] + 'の 穴の 位置'); put(Math.abs((h.depth || 0) - (hy[bi].depth || 0)), NM[k] + 'の 穴の 深さ'); });
      var cx = x.cuts || [], cy = y.cuts || []; if (cx.length !== cy.length) put(Infinity, NM[k] + 'の 切り欠きの 数');
      else cx.forEach(function(c, i){ put(hd(c.pts, cy[i].pts), NM[k] + 'の 切り欠き'); });
    });
    return worst;
  }

  // ── タグ（セットの 名前から：和型・洋型・寸・メーカーの 名前 など）──
  function tagsOf(S){
    var n = String(S.name || ''), t = [];
    if (/和型/.test(n)) t.push('和型'); if (/洋型/.test(n)) t.push('洋型');
    var m = /(\d+)寸/.exec(n); if (m) t.push(m[1] + '寸');
    var q = /[（(]([^）)]+)[）)]/.exec(n); if (q) t.push(q[1]);
    var rest = n.replace(/[（(][^）)]*[）)]/g, ' ').replace(/和型|洋型|\d+寸|外柵|石塔|\d{3,4}\s*[×x]\s*\d{3,4}/g, ' ').trim().split(/\s+/)[0]; if (rest) t.push(rest);
    if (S.kind === 'fence') { var w = /(\d{3,4})\s*[×x]\s*(\d{3,4})/.exec(n); t.push('外柵'); if (w) t.push(w[1] + '×' + w[2]); }
    return t.filter(function(x, i, a){ return x && a.indexOf(x) === i; });
  }

  // ── 前の 形の セット → 新しい 形（枠と 参照）＋ 部材 ──
  function isNew(S){ return !!(S && S.slots); }
  function split(S){
    if (isNew(S)) return { set:S, parts:[] };
    var parts = {}, slots = [], tags = tagsOf(S), byKey = {};
    (S.parts || []).forEach(function(q){ byKey[q.key] = q; });
    (S.parts || []).forEach(function(q){
      var role = roleOf(q.name), slot = { key:q.key, no:q.no, name:q.name, role:role, at:clone(q.at || { x:0, y:0, z:0 }), w:q.w, d:q.d, h:q.h, finish:q.finish || '', kakou:q.kakou || '' };
      if (q.stone) slot.stone = q.stone;
      if (!q.part) { slots.push(slot); return; }   // 形が 無い（箱）
      // 右（_R）で、左（_L）を 反転した ものと 同じ 形なら 左の 部材を 反転で 使う
      var mL = /^(.*)_R$/.exec(q.key), L = mL && byKey[mL[1] + '_L'];
      if (L && L.part && sameShape(mirror(L.part), q.part)) { var idL = partIdOf(S, L); slot.part = { id:idL, version:(parts[idL] || L.part).version || 0 }; slot.mirror = true; slots.push(slot); return; }
      var id = partIdOf(S, q), p = clone(q.part);
      p.id = id; p.name = baseName(q.name); p.role = role; p.category = role || p.category || ''; p.tags = tags.slice();
      if (!p.finish) p.finish = q.finish || ''; if (!p.kakou) p.kakou = q.kakou || '';
      p.version = p.version || 0; p.from = p.from || 'set'; p.sources = (p.sources || []).concat([{ set:S.id, key:q.key }]);
      parts[id] = p; slot.part = { id:id, version:p.version }; slots.push(slot);
    });
    var N = clone(S); delete N.parts; N.schema = 'buzai-set/2'; N.slots = slots; N.from1 = { version:S.version || 0 };
    return { set:N, parts:Object.keys(parts).map(function(k){ return parts[k]; }) };
  }
  // 部材の id：左右の 組は _L を 取る（反転で 右にも 使う）
  function partIdOf(S, q){
    var base = (q.part && q.part.id) || (S.id + '_' + q.key), m = /^(.*)_L$/.exec(q.key);
    if (m && (S.parts || []).some(function(x){ return x.key === m[1] + '_R'; })) base = base.replace(/_L$/, '');
    return base;
  }
  // ── 新しい 形の セット ＋ 部材ライブラリ → 組み立てエンジンが 読む 形（parts[].part） ──
  // lib＝{ id: 部材 }。部材が 無い 枠は 箱（枠の w・d・h）。adds＝この 案件だけ 足した 枠
  function outerOf(d){ var Z = root.BZ || (typeof BZ !== 'undefined' ? BZ : null); return Z && Z.outer ? Z.outer(d) : null; }
  function resolve(S, lib, adds){
    if (!isNew(S)) return S;
    var R = clone(S); delete R.slots; R.schema = 'buzai-set/1'; R.parts = []; R.missing = [];
    (S.slots || []).concat(adds || []).forEach(function(sl){
      var p = sl.part && lib[sl.part.id], q = { key:sl.key, no:sl.no, name:sl.name, at:clone(sl.at || { x:0, y:0, z:0 }), w:sl.w, d:sl.d, h:sl.h, finish:sl.finish || '', kakou:sl.kakou || '', role:sl.role || '', partId:sl.part ? sl.part.id : '', mirror:!!sl.mirror, added:!!sl.added };
      if (sl.stone) q.stone = sl.stone;
      if (sl.kumi) q.kumi = sl.kumi;
      if (sl.oya) q.oya = sl.oya;
      if (sl.nochk != null) q.nochk = !!sl.nochk;   // 干渉・目地の 確認を しない（v0.8.178）   // 親（この 石と 一緒に 動く・v0.8.175）   // 色の グループ（'tower'・'fence'・'boshi'・'crypt' か 色 '#rrggbb'）
      if (p) { var d = sl.mirror ? mirror(p) : clone(p); delete d.thumb; q.part = d;
        var pv = function(k){ var x = d.params && d.params[k]; return x ? +(x.value != null ? x.value : x.default) : null; };
        if (pv('W') > 0) { var ou = outerOf(d); q.w = ou ? ou[0] : pv('W'); q.d = ou ? ou[1] : pv('D'); q.h = ou ? ou[2] : pv('H'); }   // 3D の 手順で 伸ばした 部材は 3D の 外形（前は 元の 箱で、エンジンが 伸びた 分を もう 一度 引いて 縮んだ。2026-12-06 点検 1）
        // 大きさ違いを まとめた 部材：セットの 枠の 大きさ（sl.size）で 使う。形の 中は 部材の 決まりで 伸びる（buzai-engine の scaleViews）
        var zs = sl.size; if (zs && zs.W > 0 && zs.D > 0 && zs.H > 0) { q.w = +zs.W; q.d = +zs.D; q.h = +zs.H; ['W', 'D', 'H'].forEach(function(k){ if (d.params && d.params[k]) d.params[k].value = +zs[k]; if (d.lock && d.lock[k] > 0) d.lock[k] = +zs[k]; }); var Zs = root.BZ || (typeof BZ !== 'undefined' ? BZ : null); if (Zs && Zs.setOuter) Zs.setOuter(d, +zs.W, +zs.D, +zs.H); q.size = { W:+zs.W, D:+zs.D, H:+zs.H }; }   // 枠の 大きさは 3D の 外形 → 元の 箱へ（点検 1）
        if (!q.finish) q.finish = d.finish || ''; q.kakou = d.kakou || '';   // 書き込みは マスターの 部材が 先（2026-11-25 本人「A」：セットの「×4」より 部材の「×8,左右対称」。穴は φ20 を 打つ 回数で 数える）
        //   v0.8.118 本人「腰石の マスター図面には 何も 書かれて いない」：マスターの 部材が ある 枠は マスターの「加工」だけ（空なら 空。セットの 古い 書き込みは 使わない）
        // 向き（回した・倒した 金具。v0.8.100 本人「L 金具が 2 個しか 保存できて いない」）：sl.ori＝{ rot（上から 90° 単位）, tilt, roll }。
        //   箱（q.w・q.d・q.h）は 向けた あとの 形を 囲む 箱、ow・od は 上から 回す 前の 幅・奥行（3D と 支点が 使う）
        var o = sl.ori; if (o && (+o.rot || (o.tilt & 3) || (o.roll & 3))) { var t = (+o.tilt || 0) & 3, r = (+o.roll || 0) & 3, w = q.w, h = q.h, dd = q.d, x;
          if (r & 1) { x = w; w = h; h = x; } if (t & 1) { x = h; h = dd; dd = x; }
          var rt = ((+o.rot || 0) % 360 + 360) % 360; q.rot = rt; q.tilt = t; q.roll = r; q.ow = w; q.od = dd; q.h = h;
          if (rt === 90 || rt === 270) { q.w = dd; q.d = w; } else { q.w = w; q.d = dd; } } }
      else if (sl.part) R.missing.push(sl.part.id);
      if (q.w > 0) R.parts.push(q);
    });
    return R;
  }
  // 見本図面（1 枚）：画像は IndexedDB（buzai-mihon）、部材には 印（mihon:{key,w,h,at}）だけ。ファイル・SharePoint では mihon.src に 画像を 入れる
  var MHC = {}, MHDB = null;
  function mhDb(){ return MHDB || (MHDB = new Promise(function(ok, ng){ try { var r = indexedDB.open('buzai-mihon', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('img'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ng(r.error); }; } catch (e) { ng(e); } })); }
  function mhPut(key, src){ MHC[key] = src; return mhDb().then(function(db){ return new Promise(function(ok){ var t = db.transaction('img', 'readwrite'); t.objectStore('img').put(src, key); t.oncomplete = ok; t.onerror = ok; }); }).catch(function(){}); }
  function mhGet(m){ if (!m || !m.key) return Promise.resolve(''); if (MHC[m.key]) return Promise.resolve(MHC[m.key]);
    return mhDb().then(function(db){ return new Promise(function(ok){ var q = db.transaction('img').objectStore('img').get(m.key); q.onsuccess = function(){ if (q.result) MHC[m.key] = q.result; ok(q.result || ''); }; q.onerror = function(){ ok(''); }; }); }).catch(function(){ return ''; }); }
  // 加工図面の 絵（kzu：図面アプリが 図枠の 中を 描いた 画像・v0.3.38）も 同じ しくみで 持つ
  var MH_F = ['mihon', 'kzu'];
  // 画像の 鍵：無い ときは 部材・種類・登録日（無ければ 版）で 決める（v0.3.57：目次の 軽い 写しと 同じ 鍵に なる ように。前は Date.now()）
  function mhKey(p, f){ var m = p[f] || {}; return m.key || (p.id + (f === 'kzu' ? '#kz@' : '@') + (m.at || ('v' + (p.version || 0)))); }
  function mhIn(p){ if (!p) return; MH_F.forEach(function(f){ var m = p[f]; if (!m || !m.src) return; m.key = mhKey(p, f); mhPut(m.key, m.src); delete m.src; }); }
  function mhOut(d){ if (!d || !MH_F.some(function(f){ return d[f]; })) return Promise.resolve(d); var e = JSON.parse(JSON.stringify(d));
    return Promise.all(MH_F.map(function(f){ return e[f] ? mhGet(e[f]).then(function(src){ if (src) e[f].src = src; }) : null; })).then(function(){ return e; }); }
  function mhNow(m){ return m && m.key ? MHC[m.key] || '' : ''; }
  // セットが SharePoint に ある 中身と 同じか（v0.3.16。本人「基本的に SP に 保存する 様に したい」）
  //   SP から 読んだ／SP に 保存した ときの 中身の 印（__spSig）を 持ち、いまの 中身と ちがえば「この 端末だけ」
  function setSig(S){ var d = {}; Object.keys(S || {}).forEach(function(k){ if (k.indexOf('__') !== 0 && k !== 'version' && k !== 'savedAt') d[k] = S[k]; }); var t = JSON.stringify(d), h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + '.' + t.length; }
  function setSpMark(S){ if (S) S.__spSig = setSig(S); return S; }
  function setUnsent(S){ return !!S && S.__spSig !== setSig(S); }
  // 色の グループ（モデリングの ソリッドの 色＝グループ。セットの 枠 slot.kumi、名前は セットの kname{ 色: 名前 }）
  var KPAL = [['#3b6fd8', '青'], ['#2fa36b', '緑'], ['#8a5cc8', '紫'], ['#e08a2a', '橙'], ['#d94848', '赤'], ['#e6c23a', '黄'], ['#36a7c9', '水色'], ['#c95c9a', '桃'], ['#8b5a2b', '茶'], ['#7a8a99', '灰'], ['#1f3f8a', '紺'], ['#9bbf3a', '黄緑']];
  var KBASE = [{ id:'tower', col:'#3b6fd8', name:'石塔' }, { id:'fence', col:'#2fa36b', name:'外柵' }, { id:'boshi', col:'#8a5cc8', name:'墓誌' }];
  // 端末の 保存（localStorage・業務アプリ・彫刻原稿・モデリング・図面で 共有）の 片づけ（2026-11-27 本人「古い 下書きを 自動で 捨てる」）
  //   案件ごとの 下書き kumitate.state.case:<フォルダ>（＋casefn:・casesig:）は 開くたびに 増え、消す 所が 無かった。
  //   最近 開いた 10 件と 開いて いる 案件は 残す。それより 古い うち、SP に 保存した 中身と 同じ（casesig が 合う）ものは 捨てる。
  //   保存して いない ものは 30 日 開かなければ 捨てる（案件の データは SP が 元。PC の 下書きは 黙って 開かない 方針）
  var LS_KEEP = 10, LS_DAYS = 30, LS_USED = 'kumitate.caseUsed', LS_PRE = ['kumitate.state.case:', 'kumitate.casefn:', 'kumitate.casesig:'];
  function lsSig(t){ var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.length + ':' + h; }
  function lsJ(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsUsed(fp){ if (!fp) return; try { var u = lsJ(LS_USED) || {}; u[fp] = Date.now(); localStorage.setItem(LS_USED, JSON.stringify(u)); } catch (e) {} }
  function lsTidy(keepFp){ var R = { n:0, kb:0 }; try {
    var u = lsJ(LS_USED) || {}, now = Date.now(), seen = {}, fps = [], i, k;
    for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i) || ''; LS_PRE.forEach(function(p){ if (k.indexOf(p) === 0) { var f = k.slice(p.length); if (!seen[f]) { seen[f] = 1; fps.push(f); } } }); }
    fps.sort(function(a, b){ return (u[b] || 0) - (u[a] || 0); });
    fps.forEach(function(f, j){ if (f === keepFp || j < LS_KEEP) return;
      var st = localStorage.getItem(LS_PRE[0] + f), sg = lsJ(LS_PRE[2] + f);
      var saved = !st || (sg && lsSig(st) === sg), old = u[f] && now - u[f] > LS_DAYS * 864e5;
      if (!saved && !old) { if (!u[f]) u[f] = now; return; }   // 保存して いない 下書きは 初めて 見た 日から 30 日 待つ
      LS_PRE.forEach(function(p){ var t = localStorage.getItem(p + f); if (t != null) { R.kb += (p.length + f.length + t.length) * 2 / 1024; localStorage.removeItem(p + f); } });
      delete u[f]; R.n++; });
    Object.keys(u).forEach(function(f){ if (!seen[f]) delete u[f]; });
    localStorage.setItem(LS_USED, JSON.stringify(u));
  } catch (e) {} R.kb = Math.round(R.kb); return R; }
  // いまの 使い方（多い 順）と 合計 KB。いっぱいの 知らせに 使う
  var LS_NAME = [['kumitate.state.case:', 'モデリングの 案件の 下書き'], ['kumitate.state.set:', 'セットを 直す 下書き'], ['kumitate.zumen', '加工図面への 受け渡し'], ['zumen.autosave', '図面の 自動保存'], ['zumen.kmTpl', '加工図面の ひな形'], ['kumitate.lib', '部材マスターの 部材'], ['buzai.setThumbs', 'セットの 絵'], ['chokoku', '彫刻原稿'], ['kumitate.', 'モデリング'], ['zumen.', '図面']];
  function lsUsage(){ var g = {}, tot = 0; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i) || '', n = (k.length + (localStorage.getItem(k) || '').length) * 2 / 1024; tot += n;
      var nm = '業務アプリ ほか'; for (var j = 0; j < LS_NAME.length; j++) if (k.indexOf(LS_NAME[j][0]) === 0) { nm = LS_NAME[j][1]; break; } g[nm] = (g[nm] || 0) + n; } } catch (e) {}
    return { kb:Math.round(tot), list:Object.keys(g).map(function(nm){ return { name:nm, kb:Math.round(g[nm]) }; }).sort(function(a, b){ return b.kb - a.kb; }) }; }
  // 書いて みて、いっぱいなら 片づけて もう 1 回（書けたら true）
  function lsTry(k, t, keepFp){ try { localStorage.setItem(k, t); return true; } catch (e) {} lsTidy(keepFp); try { localStorage.setItem(k, t); return true; } catch (e) { return false; } }
  // 部材マスターの 写し（kumitate.lib）を 端末に 書く（v0.8.131・2026-11-28 本人「SP に 保存されて いるので 必ずしも 端末に ある 必要は ない。
  //   実行して いる プロジェクトの 編集分 だけ 確保すれば いい」）。前の 片づけ（lsTidy）は 案件の 下書き だけで、部材の 加工図面（sketch・1 つ 100 KB ほど）で
  //   いっぱいに なって いた。入らない ときは、SP に 保存済みで 今 使って いない 部材の 加工図面を 端末の 写しから 外して（__slim）書く。
  //   この 端末だけの 直し（__dirty・SP と 版が ちがう）と keep（今の 案件・選んで いる 部材）は 外さない。外した 部材は 開く ときに SP から 読み直す
  function libSpSaved(p){ return !!p && !p.__dirty && !!p.__sp && p.__sp === (p.version || 0); }
  function libSlim(L, keep){ var o = {}, n = 0; Object.keys(L || {}).forEach(function(id){ var p = L[id];
      if (p && p.sketch && !(keep && keep[id]) && libSpSaved(p)) { var q = {}; Object.keys(p).forEach(function(k){ if (k !== 'sketch') q[k] = p[k]; }); q.__slim = 1; q.__sk = 1; o[id] = q; n++; } else o[id] = p; });
    return { lib:o, n:n }; }
  // 加工図面を 外した 写し（__slim）の 中身を SharePoint から 読む（v0.3.72・2026-12-13 本人の 画面「花立金具 Φ58 … SharePoint から 読み直せません」）
  //   前は その 部材の id の ファイル だけ 読んで いた。［複製して 直す］で 作った 部材は 元の 写しの __slim を 引き継ぐ のに、
  //   SP には まだ 無い（版 0）ので 読めず、保存が 止まって いた。→ 自分の ファイル → 複製元（sources の copy・その 版の 履歴 → 今の ファイル）の 順に 読む。
  //   1 回 通信に 失敗したら もう 1 回。返す：{ d:読んだ 中身, from:読んだ 部材の id } ／{ err:理由, none:どこにも ファイルが 無い }
  // v0.3.76 案 A：端末（sekkei-in.js の SKFC・IndexedDB）に 同じ 版・同じ 保存日時の 写しが あれば SP から 読まない
  function spPartFull(w, dir, p){
    var fc = typeof window !== 'undefined' && window.SKFC;
    if (!fc || !p || !p.version || /\/履歴$/.test(dir)) return spPartFull0(w, dir, p);
    return fc.get(p.id + '.json').then(function(t){ var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {}
      // v0.3.78：PC の 写しの 方が 新しい（この PC で 保存した あと 目次・写しが 古い まま）なら PC の 写しを 使う（2026-12-14 本人の 記録：水鉢 PC v10 ／ 目次 v5 で 毎回 SP から）
      var newer = d && d.schema === 'buzai/1' && d.id === p.id && (d.version || 0) > (p.version || 0) && (d.savedAt || '') > (p.savedAt || '');
      if (newer) { FC_HIT++; if (window.skNetMark) window.skNetMark('PC の 写し（目次より 新しい）', p.id + '（PC 版 ' + d.version + ' ／ 目次 版 ' + p.version + '）', 0, t.length / 1024); return { d:d, from:p.id, cache:true }; }
      if (d && d.schema === 'buzai/1' && d.id === p.id && (d.version || 0) === (p.version || 0) && (d.savedAt || '') === (p.savedAt || '')) { FC_HIT++; if (window.skNetMark) window.skNetMark('PC の 写し', p.id + '（版 ' + d.version + '）', 0, t.length / 1024); return { d:d, from:p.id, cache:true }; }
      if (window.skNetMark) window.skNetMark('写しが 合わない', p.id + '：PC ' + (d ? 'v' + d.version + ' ' + (d.savedAt || '') : 'なし') + ' ／ 目次 v' + p.version + ' ' + (p.savedAt || ''), 0, 0);
      return spPartFull0(w, dir, p); }, function(){ return spPartFull0(w, dir, p); }); }
  var FC_HIT = 0;
  // 保存：本体と 履歴を 同時に 送る（v0.3.76 案 C。前は 本体の あとに 履歴で 2 倍 待った）
  function spPut2(w, txt, id, ver, dir){ return Promise.all([w.uploadJsonToFolderPassFromTekkyo(txt, id + '.json', dir), w.uploadJsonToFolderPassFromTekkyo(txt, id + '_v' + ver + '.json', dir + '/履歴')]); }
  // n 本 並べて 回す（v0.3.76 案 D）。1 つ 失敗しても 止めない ときは fn の 中で catch する
  function pool(items, n, fn){ var i = 0, ws = [], next = function(){ if (i >= items.length) return Promise.resolve(); var x = items[i++]; return Promise.resolve().then(function(){ return fn(x); }).then(next); };
    for (var k = 0; k < Math.min(n, items.length); k++) ws.push(next()); return Promise.all(ws); }
  function spPartFull0(w, dir, p){
    var tries = [{ id:p.id, dir:dir, name:p.id + '.json' }];
    (p.sources || []).slice().reverse().forEach(function(s){ if (!s || !s.copy || s.copy === p.id) return;
      if (s.version) tries.push({ id:s.copy, dir:dir + '/履歴', name:s.copy + '_v' + s.version + '.json' });
      tries.push({ id:s.copy, dir:dir, name:s.copy + '.json' }); });
    var errs = [], none = true;
    var get1 = function(t, again){ return w.downloadJsonFromFolderPassFromTekkyo(t.dir, t.name).then(function(x){ var d = null; try { d = JSON.parse(x); } catch (e) { none = false; errs.push('中身が 読めません（' + t.name + '）'); } return d && d.schema === 'buzai/1' ? d : null; },
      function(e){ var m = (e && e.message) || String(e); if (/itemNotFound|could not be found|404/i.test(m)) return null; if (again) return get1(t, false); none = false; errs.push(m.slice(0, 120)); return null; }); };
    var next = function(i){ if (i >= tries.length) return { err:errs.length ? errs[0] : 'SharePoint に この 部材の ファイルが ありません', none:none };
      return get1(tries[i], true).then(function(d){ return d ? { d:d, from:tries[i].id } : next(i + 1); }); };
    return next(0); }
  function libWrite(L, keep, keepFp){ if (lsTry('kumitate.lib', JSON.stringify(L), keepFp)) return true; var s = libSlim(L, keep); return s.n ? lsTry('kumitate.lib', JSON.stringify(s.lib), keepFp) : false; }
  // ほかの 画面が 書いた 写し（inc）を 取り込むか：新しい 版、または 同じ 版で 中身（加工図面）を 減らさない とき
  function libTake(cur, inc){ if (!inc) return false; if (!cur) return true; var a = inc.version || 0, b = cur.version || 0; return a > b || (a === b && !(inc.__slim && !cur.__slim)); }
  function lsFullMsg(what){ var u = lsUsage(); return 'この 端末の ブラウザの 保存が いっぱいで、' + what + 'を 覚えられませんでした。SP への 保存は できます。\n\n使って いる 量（合計 ' + u.kb + ' KB）\n' + u.list.slice(0, 5).map(function(x){ return '・' + x.name + '　' + x.kb + ' KB'; }).join('\n'); }
  // ── 部材の 目次（v0.3.57・2026-12-09 本人「部材の 読み込みに 時間。最初から すべての 部材を 読み込む 必要は ない」）──
  //   SP の 部材 1 つは 40〜630 KB（加工図面の 絵・加工図面・見本図面）。一覧・3D に 要るのは 形と 名前（数 KB）だけ。
  //   /業務アプリ/部材ライブラリ/部材目次.json に 部材ごとの 軽い 写し（加工図面・画像を 外す）と その ファイルの 更新日時（__mod）を 持つ。
  //   開く ときは 一覧＋目次の 2 つ だけ 読み、目次の 更新日時が ファイルと 違う・無い 部材だけ 中身を 読んで 目次を 書き直す（だれが 書いても 同じ 結果に なる）。
  //   重い 中身は 部材を 開く・加工図面を 開く・保存する ときに 読む（今の __slim の しくみ：healSlim／libHeal）
  var IDX_DIR = '/業務アプリ/部材ライブラリ', IDX_NAME = '部材目次.json';
  function idxLite(d, mod){ var q = {}, heavy = !!d.sketch;
    Object.keys(d).forEach(function(k){ if (k.indexOf('__') === 0 || k === 'sketch' || k === 'thumb' || k === 'thumbSg') return; q[k] = d[k]; });
    MH_F.forEach(function(f){ var m = d[f]; if (!m) return; var c = {}; Object.keys(m).forEach(function(k){ if (k !== 'src') c[k] = m[k]; }); c.key = mhKey(d, f); if (m.src) heavy = true; q[f] = c; });
    if (d.sketch) q.__sk = 1; if (heavy) q.__slim = 1; q.__mod = mod || ''; return q; }
  // 目次から 部材の 軽い 写しを 作る（__mod を 外し SP の 版の 印）
  function idxPart(e){ var d = JSON.parse(JSON.stringify(e)); delete d.__mod; d.__sp = d.version || 0; return d; }
  function idxRead(w){ if (!w || !w.downloadJsonFromFolderPassFromTekkyo) return Promise.resolve({ schema:'buzai-index/1', parts:{} });
    return w.downloadJsonFromFolderPassFromTekkyo(IDX_DIR, IDX_NAME).then(function(t){ var j = JSON.parse(t); return j && j.schema === 'buzai-index/1' && j.parts ? j : { schema:'buzai-index/1', parts:{} }; }, function(){ return { schema:'buzai-index/1', parts:{} }; }); }
  function idxWrite(w, ix){ if (!w || !w.uploadJsonToFolderPassFromTekkyo) return Promise.resolve(false); ix.schema = 'buzai-index/1'; ix.at = new Date().toISOString();
    return w.uploadJsonToFolderPassFromTekkyo(JSON.stringify(ix), IDX_NAME, IDX_DIR).then(function(){ return true; }, function(){ return false; }); }
  // 一覧（list）と 目次（ix）を 比べる：消えた ファイルの 行を 目次から 外し、目次で 済む 部材（ok）と 中身を 読む 部材（get）に 分ける
  function idxPlan(list, ix){ var have = {}, ok = [], get = [], gone = 0;
    (list || []).forEach(function(it){ var id = it.name.replace(/\.json$/i, ''); have[id] = 1; var e = ix.parts[id];
      if (e && it.modified && e.__mod === it.modified) ok.push({ it:it, id:id, e:e }); else get.push({ it:it, id:id }); });
    Object.keys(ix.parts).forEach(function(id){ if (!have[id]) { delete ix.parts[id]; gone++; } });
    return { ok:ok, get:get, gone:gone }; }
  // ── 足した 枠の 鍵を 種類ごとに 分ける（v0.8.222・2026-12-10 本人「石塔を 設置したら 塔婆が 勝手に 移動」）──
  // 石塔と 外柵の セットが どちらも add_1_L など 同じ 鍵を 持つと、モデリングで 1 つに まとまり（後の 外柵が 勝つ）、石塔を 置く 動きが 外柵の 塔婆柱に かかって いた。
  // 足す 鍵の 頭：石塔＝add_、外柵＝fadd_、ほか＝種類の 頭文字＋add_。前の セットの add_ は migKeys で 付け替え（セットの 中の 参照も）
  function addPre(kind){ return !kind || kind === 'tower' ? 'add_' : kind === 'fence' ? 'fadd_' : String(kind).charAt(0) + 'add_'; }
  function migKeys(S){ if (!S || !S.slots || !S.kind || S.kind === 'tower') return false; var P = addPre(S.kind), M = {}, used = {};
    S.slots.forEach(function(sl){ used[sl.key] = 1; });
    S.slots.forEach(function(sl){ var m = /^add_(\d+)(_[LR])?$/.exec(sl.key || ''); if (!m) return; var n = +m[1], nk = P + n + (m[2] || '');
      if (used[nk]) { var base = m[1]; while (used[P + n] || used[P + n + '_L']) n++; nk = P + n + (m[2] || ''); }
      M[sl.key] = nk; });
    // 左右の 組は 同じ 番号に（_L が 先に 番号を 決めた ときは _R も 合わせる）
    Object.keys(M).forEach(function(k){ var m = /^(add_\d+)_R$/.exec(k); if (m && M[m[1] + '_L']) M[k] = M[m[1] + '_L'].replace(/_L$/, '_R'); });
    if (!Object.keys(M).length) return false;
    var R = function(k){ return M[k] || k; };
    S.slots.forEach(function(sl){ if (M[sl.key]) { used[M[sl.key]] = 1; sl.key = M[sl.key]; } });
    var rk = function(o){ if (!o || typeof o !== 'object') return o; var n = {}; Object.keys(o).forEach(function(k){ n[R(k)] = o[k]; }); return n; };
    if (S.fit && S.fit.parts) S.fit.parts = rk(S.fit.parts);
    if (S.range) { if (S.range.parts) S.range.parts = rk(S.range.parts); var O = S.range.order; if (O) Object.keys(O).forEach(function(A){ if (O[A] && O[A].g) O[A].g = O[A].g.map(function(L){ return (L || []).map(R); }); }); }
    (S.cons || []).forEach(function(c){ if (c.a && c.a.k) c.a.k = R(c.a.k); if (c.b && c.b.k) c.b.k = R(c.b.k); });
    var W = S.waku; if (W) { if (W.front) W.front = R(W.front); var fx = function(e){ if (!e) return; ['a', 'b'].forEach(function(x){ if (e[x] && e[x].k) e[x].k = R(e[x].k); }); };
      if (W.e) Object.keys(W.e).forEach(function(k){ fx(W.e[k]); }); (W.c || []).forEach(fx); ['toba', 'hai'].forEach(function(n){ if (W[n]) ['F', 'B'].forEach(function(x){ if (W[n][x] && W[n][x].k) W[n][x].k = R(W[n][x].k); }); }); }
    return true; }
  root.BL = { addPre:addPre, migKeys:migKeys, lsUsed:lsUsed, lsTidy:lsTidy, lsUsage:lsUsage, lsTry:lsTry, lsFullMsg:lsFullMsg, libSlim:libSlim, libWrite:libWrite, libTake:libTake, libSpSaved:libSpSaved, spPartFull:spPartFull, KPAL:KPAL, KBASE:KBASE, setSig:setSig, setSpMark:setSpMark, setUnsent:setUnsent, BUNRUI:BUNRUI, roleOf:roleOf, groupOf:groupOf, isKisei:isKisei, isKana:isKana, notStone:notStone, baseName:baseName, mirror:mirror, sameShape:sameShape, shapeGap:shapeGap, tagsOf:tagsOf, isNew:isNew, split:split, resolve:resolve, mhPut:mhPut, mhGet:mhGet, mhIn:mhIn, mhOut:mhOut, mhNow:mhNow, mhKey:mhKey, idxLite:idxLite, idxPart:idxPart, idxRead:idxRead, idxWrite:idxWrite, idxPlan:idxPlan, spPut2:spPut2, pool:pool, fcHits:function(){ return FC_HIT; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BL;
})(typeof window !== 'undefined' ? window : this);
