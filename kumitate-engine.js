// 組み立て（墓所）の エンジン。画面・Three.js なし（node でも 動く）。
// あとで 石の 図面（zumen.html）に モードとして 入れる ときは、この ファイルを そのまま 読めば よい。
// 旧 墓石設計シミュレーター（gravestone-app.js）の 置き方（符号の 接合）・ノウハウ式（dim_calc / pos_calc）・干渉チェック・見積を 書き直した もの。
// ちがう 所：式は new Function を 使わない 自前の 計算機／才数は 1 尺＝303.03mm／合計は 小計の 合計（旧の「合計と 外柵小計が 合わない」を 直した）／
// 土留めは 外柵の 部材 そのもの なので 才数を 二重に 数えない
var KM = (function(){
  'use strict';
  var SHAKU = 303.03;
  function sai(w, d, h){ return (w / SHAKU) * (d / SHAKU) * (h / SHAKU); }
  function r1(n){ return Math.round(n * 10) / 10; }
  function roundUp(v, unit){ unit = unit || 1000; return Math.ceil(v / unit) * unit; }
  function clone(o){ return JSON.parse(JSON.stringify(o)); }

  // ── 式の 計算機（石の 図面の BZ.evalExpr と 同じ 書き方。new Function は 使わない）──
  var FW = { '＋':'+', '－':'-', '−':'-', '×':'*', '＊':'*', '÷':'/', '／':'/', '（':'(', '）':')', '，':',', '、':',', '＜':'<', '＞':'>', '＝':'=', '！':'!', '．':'.', '　':' ', '≦':'<=', '≧':'>=', '≠':'!=' };
  function norm(s){ return String(s).replace(/[＋－−×＊÷／（），、＜＞＝！．　≦≧≠]/g, function(c){ return FW[c]; }).replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }); }
  var FN = {
    'もし':function(a){ if (a.length !== 3) throw new Error('もし（条件, 合うとき, 合わないとき）の 形で 書いて ください'); return a[0] ? a[1] : a[2]; },
    '最大':function(a){ return Math.max.apply(null, a); }, '最小':function(a){ return Math.min.apply(null, a); },
    '絶対値':function(a){ return Math.abs(a[0]); }, '四捨五入':function(a){ return Math.round(a[0]); },
    '切上':function(a){ return Math.ceil(a[0]); }, '切捨':function(a){ return Math.floor(a[0]); }, 'ルート':function(a){ return Math.sqrt(a[0]); }
  };
  function tokens(src){
    var s = norm(src), out = [], i = 0, m;
    while (i < s.length) {
      var ch = s[i], rest = s.slice(i);
      if (/\s/.test(ch)) { i++; continue; }
      if ((m = /^(?:\d+\.?\d*|\.\d+)/.exec(rest))) { out.push({ t:'n', v:parseFloat(m[0]) }); i += m[0].length; continue; }
      if ((m = /^(?:<=|>=|==|!=|&&|\|\|)/.exec(rest))) { out.push({ t:'o', v:m[0] }); i += 2; continue; }
      if ('+-*/(),<>=!?:'.indexOf(ch) >= 0) { out.push({ t:'o', v:ch }); i++; continue; }
      if ((m = /^[^\s+\-*\/(),<>=!?:&|]+/.exec(rest))) { out.push({ t:'id', v:m[0] }); i += m[0].length; continue; }
      throw new Error('読めない 文字「' + ch + '」');
    }
    return out;
  }
  function evalExpr(src, look){
    var tk = tokens(src), p = 0;
    if (!tk.length) throw new Error('式が 空です');
    function peek(v){ return tk[p] && tk[p].t === 'o' && tk[p].v === v; }
    function need(v){ if (!peek(v)) throw new Error('「' + v + '」が 足りません'); p++; }
    function tern(){ var c = or(); if (peek('?')) { p++; var a = tern(); need(':'); var b = tern(); return c ? a : b; } return c; }
    function or(){ var a = and(); while (peek('||')) { p++; var b = and(); a = +(a || b); } return a; }
    function and(){ var a = cmp(); while (peek('&&')) { p++; var b = cmp(); a = +(a && b); } return a; }
    function cmp(){ var a = add(); while (tk[p] && tk[p].t === 'o' && ['<', '>', '<=', '>=', '=', '==', '!='].indexOf(tk[p].v) >= 0) { var o = tk[p++].v, b = add();
        a = o === '<' ? +(a < b) : o === '>' ? +(a > b) : o === '<=' ? +(a <= b) : o === '>=' ? +(a >= b) : o === '!=' ? +(a !== b) : +(a === b); } return a; }
    function add(){ var a = mul(); while (peek('+') || peek('-')) { var o = tk[p++].v, b = mul(); a = o === '+' ? a + b : a - b; } return a; }
    function mul(){ var a = una(); while (peek('*') || peek('/')) { var o = tk[p++].v, b = una(); if (o === '/' && b === 0) throw new Error('0 で 割って います'); a = o === '*' ? a * b : a / b; } return a; }
    function una(){ if (peek('-')) { p++; return -una(); } if (peek('+')) { p++; return una(); } if (peek('!')) { p++; return +!una(); } return prim(); }
    function prim(){
      var t = tk[p];
      if (!t) throw new Error('式が 途中で 終わって います');
      if (t.t === 'n') { p++; return t.v; }
      if (peek('(')) { p++; var v = tern(); need(')'); return v; }
      if (t.t === 'id') {
        p++;
        if (peek('(')) { var f = FN[t.v]; if (!f) throw new Error('「' + t.v + '」という 関数は ありません'); p++; var args = [];
          if (!peek(')')) { args.push(tern()); while (peek(',')) { p++; args.push(tern()); } } need(')'); return f(args); }
        if (look) return look(t.v);
        throw new Error('「' + t.v + '」が わかりません');
      }
      throw new Error('「' + t.v + '」の ところが 読めません');
    }
    var r = tern();
    if (p < tk.length) throw new Error('「' + tk[p].v + '」から 先が 読めません');
    return r;
  }

  // ── ノウハウ式（旧と 同じ 順番で 名前を 数に 置きかえて から 計算）──
  // 1. 敷地の 変数 → 2. 部材名_W幅 など（長い 名前から）→ 3. 計算（全角・日本語の 関数は 計算機が 読む）
  var DIMSUF = { 'W幅':'w', 'H高':'h', 'D奥':'d', '幅':'w', '高さ':'h', '奥行':'d', '位置X':'offX', '位置Y':'offY', '位置Z':'offZ' };
  function escRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function formula(expr, parts, site, errOut){
    if (expr == null || String(expr).trim() === '') return NaN;
    var code = String(expr);
    code = code.replace(/敷地W（間口）/g, '(' + site.W + ')').replace(/敷地D（奥行）/g, '(' + site.D + ')')
      .replace(/土留め高さ/g, '(' + site.domeH + ')').replace(/土留め厚み/g, '(' + site.domeT + ')').replace(/石塔奥行調整/g, '(' + (site.adj || 0) + ')');
    var ents = Object.keys(parts).map(function(k){ return { k:k, name:parts[k].name || '' }; }).filter(function(e){ return e.name; })
      .sort(function(a, b){ return b.name.length - a.name.length; });
    ents.forEach(function(e){
      var re = new RegExp(escRe(e.name) + '_(W幅|H高|D奥|幅|高さ|奥行|位置X|位置Y|位置Z)', 'g');
      code = code.replace(re, function(_m, dm){ var v = parts[e.k][DIMSUF[dm]]; return '(' + (v != null ? v : 0) + ')'; });
    });
    code = code.replace(/parts\["([^"]+)"\]\.([whd])/g, function(_m, pk, dim){ var p = parts[pk]; return '(' + (p && p[dim] != null ? p[dim] : 0) + ')'; });
    try { var v = evalExpr(code); return typeof v === 'number' && isFinite(v) ? r1(v) : NaN; }
    catch (e) { if (errOut) errOut.push({ expr:expr, msg:e.message }); return NaN; }
  }

  // ── 部材を 集める（石塔・外柵・墓誌・塔婆立・納骨室）──
  var KINDS = [
    { k:'tower', vt:'TOWER_VARIANTS', label:'石塔', grp:'tower' },
    { k:'fence', vt:'FENCE_VARIANTS', label:'外柵', grp:'fence' },
    { k:'boshi', vt:'BOSHI_VARIANTS', label:'墓誌', grp:'other' },
    { k:'toba',  vt:'TOBA_VARIANTS',  label:'塔婆建', grp:'other' },   // 塔婆建の セット（塔婆柱＋塔婆金具）も ここ（v0.8.298）
    { k:'crypt', vt:'CRYPT_VARIANTS', label:'納骨室', grp:'crypt' }
  ];
  function variants(data, kind){ var K = KINDS.filter(function(x){ return x.k === kind; })[0]; return (data.partsData[K.vt] || {}); }
  function gather(data, sel){
    var out = {};
    KINDS.forEach(function(K){
      var v = (data.partsData[K.vt] || {})[sel[K.k]]; if (!v) return;
      var cg = v.colorGroup || K.grp;
      Object.keys(v.parts || {}).forEach(function(pk){ var p = clone(v.parts[pk]); p.cg = cg; p.kind = K.k; out[pk] = p; });
    });
    return out;
  }
  function isActive(data, sel, selId){
    var s = (data.partsData.EDIT_SELECTIONS || []).filter(function(x){ return x.id === selId; })[0];
    if (!s) return false;
    return sel[s.varType] === s.varKey;
  }

  // ── 置き方（符号の 接合。部材の 最小の 角（左・下・奥）が 原点）──
  function s2l(sign, p){ return { dx:(sign && sign.sx || 0) * p.w, dy:(sign && sign.sy || 0) * p.h, dz:(sign && sign.sz || 0) * p.d }; }
  function pos(key, pm, seen){
    seen = seen || {};
    var p = pm[key]; if (!p || seen[key]) return { ox:0, oy:0, oz:0 };
    seen[key] = true;
    if (p.joint && p.joint.dstKey !== key && p.joint.dstKey2 !== key) {
      var d = jointDst(p.joint, pm, seen);
      if (d) { var s = s2l(p.joint.srcSign, p); return { ox:d.x - s.dx + (p.offX || 0), oy:d.y - s.dy + (p.offY || 0), oz:d.z - s.dz + (p.offZ || 0) }; }
    }
    return { ox:p.offX || 0, oy:p.offY || 0, oz:p.offZ || 0 };
  }
  function jointDst(j, pm, seen){
    var dp = pm[j.dstKey]; if (!dp) return null;
    var a = pos(j.dstKey, pm, Object.assign({}, seen)), l = s2l(j.dstSign, dp), p1 = { x:a.ox + l.dx, y:a.oy + l.dy, z:a.oz + l.dz };
    if (!j.dstKey2 || !pm[j.dstKey2]) return p1;
    var dp2 = pm[j.dstKey2], b = pos(j.dstKey2, pm, Object.assign({}, seen)), l2 = s2l(j.dstSign2, dp2);
    return { x:(p1.x + b.ox + l2.dx) / 2, y:(p1.y + b.oy + l2.dy) / 2, z:(p1.z + b.oz + l2.dz) / 2 };
  }

  // ── 寸法の ルール（dim_calc）──
  function applyDim(rules, parts, site, data, sel, errs){
    var next = Object.assign({}, parts);
    rules.slice().sort(function(a, b){ return (a.order || 0) - (b.order || 0); }).forEach(function(r){
      if (!r.enabled || r.type !== 'dim_calc') return;
      if (r.towerFilter && r.towerFilter !== 'all' && r.towerFilter !== sel.tower) return;
      var vm = {}, fs = r.formulas && r.formulas.length ? r.formulas : [{ no:null, expr:r.exprText }];
      fs.forEach(function(f){ vm[f.no] = formula(f.expr, next, site, errs); });
      (r.targets || []).forEach(function(t){
        if (!t.partKey || !next[t.partKey]) return;
        if (t.selId) { var es = (data.partsData.EDIT_SELECTIONS || []).filter(function(x){ return x.id === t.selId; })[0]; if (es && sel[es.varType] && sel[es.varType] !== es.varKey) return; }
        var v = r.formulas && r.formulas.length ? (t.formulaNo != null ? vm[t.formulaNo] : NaN) : vm[null];
        var isOff = /^off[XYZ]$/.test(t.dim), fv = isNaN(v) ? NaN : v + (t.offset || 0);
        if (!isNaN(fv) && (isOff || fv > 0)) { next[t.partKey] = Object.assign({}, next[t.partKey]); next[t.partKey][t.dim] = fv; }
      });
    });
    return next;
  }

  // ── 基準点と 位置の ルール（pos_calc）──
  function anchorPos(a, parts, site, errs){
    if (!a) return null;
    function ex(e, v){ if (e && String(e).trim()) { var x = formula(e, parts, site, errs); if (!isNaN(x)) return x; } return v; }
    if (a.partKey && a.sign && parts[a.partKey]) {
      var p = parts[a.partKey], o = pos(a.partKey, parts), l = s2l(a.sign, p);
      return { x:ex(a.xExpr, o.ox + l.dx), y:ex(a.yExpr, o.oy + l.dy), z:ex(a.zExpr, o.oz + l.dz) };
    }
    if (a.xExpr || a.yExpr || a.zExpr) return { x:ex(a.xExpr, a.x || 0), y:ex(a.yExpr, a.y || 0), z:ex(a.zExpr, a.z || 0) };
    if (a.x == null) return null;
    return { x:a.x, y:a.y, z:a.z };
  }
  function applyPos(rules, parts, anchors, site, data, sel, errs){
    var act = rules.filter(function(r){ return r.enabled && r.type === 'pos_calc' && (!r.towerFilter || r.towerFilter === 'all' || r.towerFilter === sel.tower) && isActive(data, sel, r.srcSelId) && isActive(data, sel, r.dstSelId); });
    var byId = {}, indeg = {}, after = {};
    act.forEach(function(r){ byId[r.id] = r; indeg[r.id] = 0; after[r.id] = []; });
    act.forEach(function(a){ act.forEach(function(b){ if (a.id !== b.id && a.srcSelId === b.dstSelId) { after[a.id].push(b.id); indeg[b.id]++; } }); });
    var ord = function(x, y){ return (byId[x].order || 0) - (byId[y].order || 0); };
    var q = act.filter(function(r){ return indeg[r.id] === 0; }).map(function(r){ return r.id; }).sort(ord), topo = [];
    while (q.length) { var id = q.shift(); topo.push(byId[id]); var nx = after[id].filter(function(n){ return --indeg[n] === 0; }); q = q.concat(nx).sort(ord); }
    act.filter(function(r){ return topo.indexOf(r) < 0; }).sort(function(a, b){ return (a.order || 0) - (b.order || 0); }).forEach(function(r){ topo.push(r); });
    var delta = {}, next = Object.assign({}, parts);
    function gd(s){ return delta[s] || { dx:0, dy:0, dz:0 }; }
    function eff(a, selId){
      if (!a || a.x == null) return null;
      if (a.partKey && a.sign && next[a.partKey]) return anchorPos(a, next, site, errs);
      var d = gd(selId); return { x:a.x + d.dx, y:a.y + d.dy, z:a.z + d.dz };
    }
    topo.forEach(function(r){
      var sa = (anchors[r.srcSelId] || {})[r.srcAnchor === 'a1' ? 'a1' : 'a2'], da = (anchors[r.dstSelId] || {})[r.dstAnchor === 'a1' ? 'a1' : 'a2'];
      if (!sa || !da || sa.x == null || da.x == null) return;
      var sp = eff(sa, r.srcSelId), dp = eff(da, r.dstSelId);
      if (!sp || !dp || isNaN(sp.x) || isNaN(dp.x)) return;
      function off(e, fb){ if (!e || String(e).trim() === '') return fb || 0; var v = formula(e, next, site, errs); return isNaN(v) ? (fb || 0) : v; }
      var ox = off(r.offsetXExpr, r.offsetX) + dp.x - sp.x, oy = off(r.offsetYExpr, r.offsetY) + dp.y - sp.y, oz = off(r.offsetZExpr, r.offsetZ) + dp.z - sp.z;
      var keys = r.srcPartKeys && r.srcPartKeys.length ? r.srcPartKeys : (function(){
        var s = (data.partsData.EDIT_SELECTIONS || []).filter(function(x){ return x.id === r.srcSelId; })[0];
        if (!s) return []; var K = KINDS.filter(function(x){ return x.k === s.varType; })[0]; var v = K && (data.partsData[K.vt] || {})[s.varKey]; return Object.keys(v && v.parts || {});
      })();
      var moved = false;
      keys.forEach(function(pk){
        var p = next[pk]; if (!p || p.parent || p.joint) return;
        next[pk] = Object.assign({}, p, { offX:r1((p.offX || 0) + ox), offY:r1((p.offY || 0) + oy), offZ:r1((p.offZ || 0) + oz) }); moved = true;
      });
      if (moved) { var g = gd(r.srcSelId); delta[r.srcSelId] = { dx:g.dx + ox, dy:g.dy + oy, dz:g.dz + oz }; }
    });
    return next;
  }

  // ── 形どうしの 重なり（v0.8.146 本人「水鉢が 干渉しているのに 干渉なしと 出る」）──
  //   図面で 箱が 重なる 組（切り欠きに 差し込む 所）は、箱では なく 部材の 形（正面・側面・平面の 外形の 重なり＝views）で 重なりを 見る。
  //   形が 切り欠きに 収まって いれば 0。前の「図面より 深く 入った 分」は、セットの 図面 その ものが 重なって いると 見逃した
  //   （図面の 位置を 📌 セットに 入れる と、重なった まま 図面に なる）。形が 読めない 部材（回した・部品が 2 つ 以上 など）は 前の やり方
  var SOL = typeof WeakMap === 'function' ? new WeakMap() : null;
  function pip(P, x, y){ var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) { var a = P[i], b = P[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  // 3D の 手順（views.ops：押し出し ext・掘る cut・押し引き pp）も 形に 入れる（v0.8.147 本人「芝台との 干渉が でない」＝水鉢の 下の 面を 3D で 30 下へ 押し引き して いた）。
  //   座標は 手順の 向き（x＝左右 中心 0・y＝奥行 前 0・z＝高さ 下 0・部材の W・D・H の 式）。押し引きの 面は「すぐ 内が 石・すぐ 外が 空」の 所（同じ 平面の 面は ぜんぶ）。
  //   丸める（fil）・面取り（cha）・鏡（mir）は 見ない（少し 多めに 重なりが 出る 側）
  function opNum(x, W, D, H){ if (typeof x === 'number') return x; var t = String(x).replace(/\s/g, '').replace(/W/g, '(' + W + ')').replace(/D/g, '(' + D + ')').replace(/H/g, '(' + H + ')');
    var v = BZ.evalExpr(t); return typeof v === 'number' ? v : (v && typeof v.value === 'number' ? v.value : NaN); }
  function axisN(n){ var k = -1; for (var i = 0; i < 3; i++) if (Math.abs(n[i]) > 0.999) k = i; return k; }
  function skIn(sk, u, v){ var hit = false; (sk || []).forEach(function(k){ var r = false;
      if (k.k === 'circ') r = (u - k.c[0]) * (u - k.c[0]) + (v - k.c[1]) * (v - k.c[1]) <= k.r * k.r;
      else if (k.k === 'rect') r = Math.abs(u - k.c[0]) <= k.w / 2 && Math.abs(v - k.c[1]) <= k.h / 2;
      else if (k.pts) r = pip(k.pts, u, v);
      if (r) hit = !k.hole; }); return hit; }
  function opsOf(vv, W, D, H){
    var out = [], ev = function(x){ return opNum(x, W, D, H); };
    var ppSplit = function(L){ var out = []; (L || []).forEach(function(o){ if (o && o.t === 'pp' && o.fs && o.fs.length) [o].concat(o.fs).forEach(function(f, k){ var c = Object.assign({}, o, { pl:f.pl, c:f.c }); delete c.fs; out.push(c); }); else out.push(o); }); return out; };   // 押し引きの 面 いくつも（fs・v0.9.176）は 面ごとに
    ppSplit(vv.ops).forEach(function(op){ if (!op || op.off || op.bad || !op.pl || ['ext', 'cut', 'pp'].indexOf(op.t) < 0) return;
      try { var n = op.pl.n, x = op.pl.x || [1, 0, 0], ax = axisN(n); if (ax < 0) return;
        var o = op.pl.o.map(ev), y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
        var d = op.d === 'thru' ? W + D + H + 20 : ev(op.d); if (!isFinite(d) || !d || o.some(function(q){ return !isFinite(q); })) return;
        if (op.t === 'pp' && op.d === 'thru') d = -d;
        var sk = op.t === 'pp' ? null : (op.sk || []).map(function(k){ var q = { k:k.k, hole:!!k.hole };
          if (k.k === 'circ') { q.c = [ev(k.c[0]), ev(k.c[1])]; q.r = ev(k.r); } else if (k.k === 'rect') { q.c = [ev(k.c[0]), ev(k.c[1])]; q.w = ev(k.w); q.h = ev(k.h); }
          else q.pts = (k.pts || []).map(function(p){ return [ev(p[0]), ev(p[1])]; }); return q; });
        if (op.t === 'ext' && op.rev) n = [-n[0], -n[1], -n[2]];   // 中へ 足す（図面 v0.9.234）：進む 向きだけ 逆（形の 縦 y は 元の 面の まま）
        out.push({ t:op.t, o:o, n:n, x:x, y:y, d:d, sk:sk, ax:ax }); } catch (e) {} });
    return out;
  }
  function solidOf(p, b){
    if (!p || !b || !p.shape || typeof BZ === 'undefined' || +p.rot || +p.tilt || +p.roll) return null;
    var gw = growOf(p.shape); if (gw) b = { x0:b.x0 + gw.x0, x1:b.x1 - gw.x1, y0:b.y0 + gw.h0, y1:b.y1 - gw.h1, z0:b.z0 + gw.d1, z1:b.z1 - gw.d0 };   // 箱は 3D の 外形 → 元の 箱で 見る（v0.8.155）
    var c = SOL && SOL.get(p.shape), W = b.x1 - b.x0, H = b.y1 - b.y0, D = b.z1 - b.z0;
    if (!c || c.W !== W || c.H !== H || c.D !== D) {
      var v = null;
      try { var m = BZ.model(p.shape, BZ.solve(p.shape)), cs = m.comps || [];
        if (cs.length === 1 && cs[0].type === 'views' && cs[0].views && !cs[0].mirror && !(+cs[0].at.y) && !(+cs[0].at.front)) {
          var vv = cs[0].views, mW = m.W || W, mH = m.H || H, mD = m.D || D, ok = function(P){ return P && P.length > 2 ? P : null; };
          v = { k:[W / mW, H / mH, D / mD], F:ok(vv.front && vv.front.out), S:vv.side && ok(vv.side.out), T:vv.top && ok(vv.top.out),
            // 欠き（削り）：平面で 見た 形を 高さ y0〜y1（水鉢の 両脇 後ろの 欠き など）・横で 見た 形を 左右 x0〜x1
            TC:(vv.top && vv.top.cuts || []).filter(function(h){ return ok(h.pts); }), SC:(vv.side && vv.side.cuts || []).filter(function(h){ return ok(h.pts); }),
            ops:opsOf(vv, mW, mD, mH), lo:[-mW / 2, 0, 0], hi:[mW / 2, mD, mH] };
          if (!v.F) v = null;
          else v.ops.forEach(function(q){ if (!(q.d > 0) || q.t === 'cut') return; var e = q.o[q.ax] + q.n[q.ax] * q.d;   // 外へ 出た 分 だけ 箱を 広げる
            if (q.n[q.ax] > 0) v.hi[q.ax] = Math.max(v.hi[q.ax], e); else v.lo[q.ax] = Math.min(v.lo[q.ax], e); });
        } } catch (e) { v = null; }
      c = { W:W, H:H, D:D, v:v }; if (SOL) SOL.set(p.shape, c);
    }
    if (!c.v) return null; var V = c.v, cx = (b.x0 + b.x1) / 2, K = V.k;
    function f0(P){ var x = P[0], d = P[1], h = P[2];
      if (!(pip(V.F, x, h) && (!V.S || pip(V.S, d, h)) && (!V.T || pip(V.T, x, d)))) return false;
      for (var i = 0; i < V.TC.length; i++) { var t = V.TC[i]; if (h >= t.y0 && h <= t.y1 && pip(t.pts, x, d)) return false; }
      for (var j = 0; j < V.SC.length; j++) { var u = V.SC[j]; if (x >= u.x0 && x <= u.x1 && pip(u.pts, d, h)) return false; }
      return true; }
    function fk(i, P){
      if (i === 0) return f0(P); var q = V.ops[i - 1], r = [P[0] - q.o[0], P[1] - q.o[1], P[2] - q.o[2]], t = r[0] * q.n[0] + r[1] * q.n[1] + r[2] * q.n[2];
      if (q.t === 'pp') { var in1 = q.d > 0 ? t > 0 && t <= q.d : t >= q.d && t < 0;
        if (in1) { var Q0 = [P[0] - q.n[0] * (t + 0.5), P[1] - q.n[1] * (t + 0.5), P[2] - q.n[2] * (t + 0.5)], Q1 = [P[0] - q.n[0] * (t - 0.5), P[1] - q.n[1] * (t - 0.5), P[2] - q.n[2] * (t - 0.5)];
          if (fk(i - 1, Q0) && !fk(i - 1, Q1)) return q.d > 0; } }
      else { var u = r[0] * q.x[0] + r[1] * q.x[1] + r[2] * q.x[2], w = r[0] * q.y[0] + r[1] * q.y[1] + r[2] * q.y[2];
        if ((q.t === 'ext' ? t >= 0 && t <= q.d : t <= 0.5 && t >= -q.d) && skIn(q.sk, u, w)) return q.t === 'ext'; }
      return fk(i - 1, P); }
    var N = V.ops.length;
    var fn = function(x, y, z){ return fk(N, [(x - cx) / K[0], (b.z1 - z) / K[2], (y - b.y0) / K[1]]); };   // 部材の 中：x＝中心 0、奥行＝前 0 から 奥へ、高さ＝下 0
    fn.box = { x0:cx + V.lo[0] * K[0], x1:cx + V.hi[0] * K[0], y0:b.y0 + V.lo[2] * K[1], y1:b.y0 + V.hi[2] * K[1], z0:b.z1 - V.hi[1] * K[2], z1:b.z1 - V.lo[1] * K[2] };
    return fn;
  }
  function zoneOf(a, b){ return { x0:Math.max(a.x0, b.x0), x1:Math.min(a.x1, b.x1), y0:Math.max(a.y0, b.y0), y1:Math.min(a.y1, b.y1), z0:Math.max(a.z0, b.z0), z1:Math.min(a.z1, b.z1) }; }
  // 3D の 手順で 外へ 出た 分を 入れた 箱（無ければ 元の 箱）
  function solidBox(p, b){ var f = solidOf(p, b); return f && f.box ? f.box : b; }
  // 2 つの 形の 重なる 所の 大きさ（横・高さ・奥行 mm）。形が 読めなければ null、重ならなければ 0
  function shapeOver(pa, a, pb, b){
    var fa = solidOf(pa, a), fb = solidOf(pb, b); if (!fa || !fb) return null; a = fa.box || a; b = fb.box || b;
    var R = { x0:Math.max(a.x0, b.x0), x1:Math.min(a.x1, b.x1), y0:Math.max(a.y0, b.y0), y1:Math.min(a.y1, b.y1), z0:Math.max(a.z0, b.z0), z1:Math.min(a.z1, b.z1) };
    var N = 24, st = {}, lo = { x:Infinity, y:Infinity, z:Infinity }, hi = { x:-Infinity, y:-Infinity, z:-Infinity }, any = false;
    ['x', 'y', 'z'].forEach(function(ax){ st[ax] = Math.max((R[ax + '1'] - R[ax + '0']) / N, 0.5); });
    for (var x = R.x0 + st.x / 2; x < R.x1; x += st.x) for (var z = R.z0 + st.z / 2; z < R.z1; z += st.z) for (var y = R.y0 + st.y / 2; y < R.y1; y += st.y) {
      if (!fa(x, y, z) || !fb(x, y, z)) continue; any = true;
      if (x < lo.x) lo.x = x; if (x > hi.x) hi.x = x; if (y < lo.y) lo.y = y; if (y > hi.y) hi.y = y; if (z < lo.z) lo.z = z; if (z > hi.z) hi.z = z; }
    if (!any) return { x:0, y:0, z:0 };
    return { x:hi.x - lo.x + st.x, y:hi.y - lo.y + st.y, z:hi.z - lo.z + st.z };
  }

  // ── 干渉（箱の 重なり。つないだ 2 つは 見ない）──
  // p0＝セットの 図面の 大きさ（compute の はじめ）。同じ セットの 中は 図面で 重なって いた 組（切り欠きに 差し込む 所）だけ 見ない。
  //   大きさを 変えて 新しく 重なった 組は 干渉（v0.8.28 本人「大きさを 変更し、石が 干渉しても アラートが 出ない」）。外柵の セットは jointCheck が 見る
  function interferences(parts, boxes, th, p0){
    th = th == null ? 1 : th;
    var pairs = {}, list = [];
    Object.keys(parts).forEach(function(k){ var j = parts[k].joint; if (j && j.dstKey) pairs[[k, j.dstKey].sort().join('|')] = 1; });
    var ks = Object.keys(boxes);
    for (var i = 0; i < ks.length; i++) for (var j = i + 1; j < ks.length; j++) {
      var a = boxes[ks[i]], b = boxes[ks[j]];
      if (pairs[[ks[i], ks[j]].sort().join('|')]) continue;
      var A = parts[ks[i]], Bp = parts[ks[j]];
      if (A.nck || Bp.nck) continue;   // 確認しない 部材（v0.8.178）
      if (A.setId && A.setId === Bp.setId) {   // 同じ セットの 中
        if (A.grp === 'fence' || !p0 || !A.setAt || !Bp.setAt || !p0[ks[i]] || !p0[ks[j]]) continue;
        var a0 = p0[ks[i]], b0 = p0[ks[j]], sa = A.setAt, sb = Bp.setAt;
        var o0 = Math.min(sa.x + a0.w, sb.x + b0.w) - Math.max(sa.x, sb.x) > th && Math.min(sa.y + a0.h, sb.y + b0.h) - Math.max(sa.y, sb.y) > th && Math.min(sa.z + a0.d, sb.z + b0.d) - Math.max(sa.z, sb.z) > th;
        if (o0) {   // 図面で 重なって いた（差し込み）：図面より 深く 入った 分だけ 干渉（v0.8.144 本人「切出水鉢が 他の 石と 干渉しても エラーが でない」）
          var so = shapeOver(A, a, Bp, b);   // 形が 読める 組は 形どうしの 重なりで 見る（v0.8.146）
          if (so) { if (so.x > th && so.y > th && so.z > th) { var st1 = (a.y0 < b.y0 - 0.5 && a.y1 < b.y1 - 0.5) || (b.y0 < a.y0 - 0.5 && b.y1 < a.y1 - 0.5), sA = st1 && so.y < Math.min(so.x, so.z) ? 'y' : so.x <= so.z ? 'x' : 'z', sx = Math.round(so[sA] * 10) / 10;
              list.push({ a:ks[i], b:ks[j], nameA:A.name, nameB:Bp.name, ins:1, sh:1, A:sA, ex:sx, ox:Math.round(so.x), oy:Math.round(so.y), oz:Math.round(so.z), zone:zoneOf(solidBox(A, a), solidBox(Bp, b)) }); }
            continue; }
          var cx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), cy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0), cz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
          if (!(cx > th && cy > th && cz > th)) continue;
          var E = {}, M = { x:'w', y:'h', z:'d' }, S0 = { x:'x', y:'y', z:'z' }, cur = { x:cx, y:cy, z:cz };
          ['x', 'y', 'z'].forEach(function(ax){ var f = M[ax], s1 = sa[S0[ax]], s2 = sb[S0[ax]];
            var e0 = Math.min(s1 + a0[f], s2 + b0[f]) - Math.max(s1, s2), k = Math.max((a[ax + '1'] - a[ax + '0']) / (a0[f] || 1), (b[ax + '1'] - b[ax + '0']) / (b0[f] || 1), 1);
            E[ax] = Math.max(0, cur[ax] - e0 * k); });   // 大きさを 変えた ぶんは 図面の 重なりも 伸びた と みる
          var big = ['x', 'z', 'y'].filter(function(ax){ return E[ax] > th; }).sort(function(u, v){ return E[v] - E[u]; })[0];
          if (big) list.push({ a:ks[i], b:ks[j], nameA:A.name, nameB:Bp.name, ins:1, A:big, ex:Math.round(E[big] * 10) / 10,
            ox:Math.round(big === 'x' ? E.x : cx), oy:Math.round(big === 'y' ? E.y : cy), oz:Math.round(big === 'z' ? E.z : cz) });
          continue;
        }
      }
      // 3D の 手順で 箱の 外へ 出た 部材（押し引き・押し出し）は、出た 分を 入れた 箱で 見て、形が 読めれば 形どうしで（v0.8.147）
      var ea = solidBox(A, a), eb = solidBox(Bp, b);
      var ox = Math.min(ea.x1, eb.x1) - Math.max(ea.x0, eb.x0), oy = Math.min(ea.y1, eb.y1) - Math.max(ea.y0, eb.y0), oz = Math.min(ea.z1, eb.z1) - Math.max(ea.z0, eb.z0);
      if (!(ox > th && oy > th && oz > th)) continue;
      var grow = ea !== a || eb !== b;
      if (grow) { var s2 = shapeOver(A, a, Bp, b); if (s2) { if (!(s2.x > th && s2.y > th && s2.z > th)) continue; ox = s2.x; oy = s2.y; oz = s2.z; } }
      var hh = { a:ks[i], b:ks[j], nameA:parts[ks[i]].name, nameB:parts[ks[j]].name, ox:Math.round(ox), oy:Math.round(oy), oz:Math.round(oz) };
      if (grow) hh.zone = zoneOf(ea, eb); list.push(hh);
    }
    return list;
  }

  // ── まとめて 計算 ──
  // st = { sel:{tower,fence,boshi,toba,crypt}, site:{W,D,domeH,domeT,adj}, over:{部材の鍵:{w,h,d}} }
  // ── 外柵の 中の 石塔の 設置寸法（v0.8.223・2026-12-10 本人「石塔の 設置寸法の 最小と 最大を 指定して いるので 活用して」）──
  //   石塔の セットに 決まり（range.strict）が あれば、石塔設置枠を 石塔の 設置寸法の 最小〜最大に 収めた 大きさを 設置寸法に して 条件で 自動設計し、
  //   枠の 真ん中・後ろに そろえて 置く。位置の 決まりの「設置寸法」も この 線（r.tsite）。枠が 最小より 狭い ときは ✕
  // ── 石塔設置エリア（v0.8.241・2026-12-11 本人「石塔設置エリアを マスターに 架空の 部材として 登録し 貼り付ける。外柵の セットを 使わない ときにも 役に 立つ」）──
  //   st.area = { x0, x1, z0, z1 }（世界の 座標・敷地の 中心が 0・前が ＋z）。お墓ごとに 手で 置く 枠。石では ない（干渉・才数・図面に 入らない）
  //   外柵あり：外柵の 決まりで 出る 枠（wakuOf）の 代わりに これを 使う。外柵なし：敷地の 代わりに 石塔を ここに 置く（大きさは［自動で 設計する］で 合わせる）
  // 拝石エリア（st.areaH）・塔婆建てエリア（st.areaT）（v0.8.248 本人「設置エリアに 拝石と 塔婆建てを 追加」案 A）：
  //   拝石＝左右の 真ん中・前を エリアの 前に そろえる、塔婆柱（塔婆の 石 ぜんぶ）＝左右の 真ん中・後ろを エリアの 後ろに そろえる。大きさは 変えない
  function areaOfK(st, f){ return areaOf({ area:st && st[f] }); }
  // 外柵の セットに 登録した 拝石エリア（v0.8.314・2026-12-22 本人「他の エリアも 追加できる ように」）：S.waku.hai = { F:{k,f,o}, B:{k,f,o}, W }。
  //   F＝前・B＝後ろ（塔婆エリアと 同じ 形・o は 枠が 広がる 向き）、W＝間口（空＝拝石の 幅の まま。左右は 外柵の 真ん中）。お墓で 手で 直した エリア（st.areaH）が 先
  function setHai(st, data){ var f = data && data.partsData && (data.partsData.FENCE_VARIANTS || {})[st && st.sel && st.sel.fence], w = f && f.set && f.set.waku, h = w && w.hai; return h && h.F && h.B ? h : null; }
  function haiOn(st, data){ return !!(areaOfK(st, 'areaH') || (st && st.__hai) || setHai(st, data)); }
  function haiRect(h, p, boxes, hk){ if (!h) return null; var F = boxes[h.F.k], B = boxes[h.B.k]; if (!F || !B) return null;
    var z1 = (h.F.f === 'b' ? F.z0 : F.z1) + (+h.F.o || 0), z0 = (h.B.f === 'f' ? B.z1 : B.z0) - (+h.B.o || 0); if (!(z1 - z0 > 10)) return null;
    var X0 = Infinity, X1 = -Infinity; Object.keys(boxes).forEach(function(k){ var q = p[k]; if (!q || q.grp !== 'fence' || q.visible === false || kanaQ(q) || tobaQ(q)) return; X0 = Math.min(X0, boxes[k].x0); X1 = Math.max(X1, boxes[k].x1); });
    if (!(X1 > X0)) return null; var cx = (X0 + X1) / 2, H = hk && boxes[hk], W = +h.W > 10 ? +h.W : H ? H.x1 - H.x0 : 0;
    if (!W) { W = X1 - X0; Object.keys(boxes).forEach(function(k){ if (!/^腰石横/.test((p[k] || {}).name || '') || p[k].visible === false) return; var b = boxes[k]; W = Math.min(W, 2 * Math.min(Math.abs(b.x0 - cx), Math.abs(b.x1 - cx))); }); }
    return { x0:r1(cx - W / 2), x1:r1(cx + W / 2), z0:r1(z0), z1:r1(z1), W:r1(W), D:r1(z1 - z0) }; }
  function areaSub(st, p, boxes, gaps, ng, data){
    var mv = function(ks, dx, dz){ ks.forEach(function(k){ var b = boxes[k]; boxes[k] = { x0:r1(b.x0 + dx), y0:b.y0, z0:r1(b.z0 + dz), x1:r1(b.x1 + dx), y1:b.y1, z1:r1(b.z1 + dz) }; }); };
    var T = areaOfK(st, 'areaT'), tv = data && (data.partsData.TOBA_VARIANTS || {})[st.sel && st.sel.toba];
    // 塔婆建の セット（v0.8.299 本人「塔婆エリアへ 自動で 設置」）：手の 塔婆エリアが 無くても 外柵の 塔婆設置位置（自動の 塔婆エリア）へ
    if (!T && tv && tv.set) { var wz = wakuOf(data, st, p, boxes), tz0 = wz && wz.tz; if (tz0 && tz0.D > 10) T = { x0:tz0.x0, x1:tz0.x1, z0:tz0.z0, z1:tz0.z1, D:tz0.D }; }
    var isT = function(k){ return p[k].visible !== false && (tobaQ(p[k]) || (tv && tv.set && p[k].kind === 'toba')); };   // 塔婆建の セットは 名前に 関係なく まるごと（v0.8.317）
    // 塔婆建の セットを 直す 画面の「試す」（st.tobaTry＝エリアの 奥行）：今の 場所に その 奥行の エリアが ある ものと する
    if (!T && +st.tobaTry > 0 && tv && tv.set) { var u = null; Object.keys(boxes).filter(isT).forEach(function(k){ var b = boxes[k]; u = u ? { x0:Math.min(u.x0, b.x0), x1:Math.max(u.x1, b.x1), z0:Math.min(u.z0, b.z0), z1:Math.max(u.z1, b.z1) } : { x0:b.x0, x1:b.x1, z0:b.z0, z1:b.z1 }; });
      if (u) { var zc = (u.z0 + u.z1) / 2; T = { x0:u.x0, x1:u.x1, z0:r1(zc - st.tobaTry / 2), z1:r1(zc + st.tobaTry / 2), D:+st.tobaTry }; } }
    var tk = T ? Object.keys(boxes).filter(isT) : [];
    // 塔婆建の セットの 塔婆柱は エリアの 奥行に 合わせて 120 まで 縮める（v0.8.299 本人「奥行 150 → 120 程度まで 自動変更」）。前後の 真ん中は そのまま（金具が 真ん中に 残る）
    if (tk.length && tv && tv.set) { var tz0b = Infinity, tz1b = -Infinity; tk.forEach(function(k){ tz0b = Math.min(tz0b, boxes[k].z0); tz1b = Math.max(tz1b, boxes[k].z1); });
      // 範囲は セットの 大きさの 範囲（S.range.D）。空欄＝最小 120・最大 今の 大きさ（伸ばさない）。最大を 入れると エリアの 奥行まで 伸ばす（v0.8.317・2026-12-22 本人「塔婆建てに エリアに 合わせ込む 自動調整が ありません」）
      var over = r1(tz1b - tz0b - T.D), RD = (tv.set.range && tv.set.range.D) || {};
      if (Math.abs(over) > 0.5) tk.forEach(function(k){ var q = p[k]; if (q.kind !== 'toba' || kanaQ(q)) return; var L = tobaLim(RD, q.d), s = over > 0 ? Math.min(over, Math.max(0, q.d - L.lo)) : -Math.min(-over, Math.max(0, L.hi - q.d)); if (!(Math.abs(s) > 0.05)) return;
        var b = boxes[k]; boxes[k] = { x0:b.x0, y0:b.y0, z0:r1(b.z0 + s / 2), x1:b.x1, y1:b.y1, z1:r1(b.z1 - s / 2) }; var n = Object.assign({}, q, { d:r1(q.d - s), offZ:r1((q.offZ || 0) + s / 2), tobaFit:r1(-s) });
        if (q.shape && q.shape.params && !(q.rot || q.tilt || q.roll)) n.shape = tobaHoles(setSize(clone(q.shape), n.w, n.d, n.h));   // 3D の 絵・図面も 縮めた 大きさに（前は 箱だけで 絵は 元の 奥行の まま）
        p[k] = n; }); }
    if (tk.length) { var x0 = Infinity, x1 = -Infinity, z0 = Infinity; tk.forEach(function(k){ var b = boxes[k]; x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); });
      // エリアの 後ろが 外柵の 石の 前の 面（例 腰石後）に そろう ときは 目地を あける（v0.8.270：自動の 塔婆エリア＝外柵の 塔婆設置位置を 直しても 塔婆柱が 6 mm 下がらない）
      var jb = Object.keys(boxes).some(function(k){ var c = boxes[k]; return p[k].visible !== false && p[k].grp === 'fence' && !tobaQ(p[k]) && !kanaQ(p[k]) && Math.abs(c.z1 - T.z0) < 1 && c.x1 > T.x0 && c.x0 < T.x1; }) ? jointOf(st).h : 0;
      if (tv && tv.set) { var z1n = -Infinity; tk.forEach(function(k){ z1n = Math.max(z1n, boxes[k].z1); });
        if (z1n - z0 > T.D + 0.5) ng.push('塔婆建：奥行 ' + r1(z1n - z0) + ' が 塔婆エリアの 奥行 ' + r1(T.D) + ' に 入らない（セットの 最小まで 縮めても）');
        if (x1 - x0 > T.x1 - T.x0 + 0.5) ng.push('塔婆建：間口 ' + r1(x1 - x0) + ' が 塔婆エリアの 間口 ' + r1(T.x1 - T.x0) + ' に 入らない（短い 金具の セットに）'); }
      mv(tk, (T.x0 + T.x1) / 2 - (x0 + x1) / 2, T.z0 + jb - z0);
      // 塔婆建の セット：エリアの 下に 外柵の 石（腰石後 など）が あれば その 天端に のせる（無ければ セットの 高さの まま）
      if (tv && tv.set) { var yb = null, y0 = Infinity; tk.forEach(function(k){ y0 = Math.min(y0, boxes[k].y0); });
        Object.keys(boxes).forEach(function(k){ var c = boxes[k], q = p[k]; if (q.visible === false || q.grp !== 'fence' || tobaQ(q) || kanaQ(q)) return;
          if (c.x1 > T.x0 + 1 && c.x0 < T.x1 - 1 && c.z1 > T.z0 + 1 && c.z0 < T.z1 - 1) yb = Math.max(yb == null ? -Infinity : yb, c.y1); });
        if (yb != null && Math.abs(yb - y0) > 0.05) { var dy = r1(yb - y0); tk.forEach(function(k){ var c = boxes[k]; boxes[k] = Object.assign({}, c, { y0:r1(c.y0 + dy), y1:r1(c.y1 + dy) }); }); } } }
    var H = areaOfK(st, 'areaH'), hS = H ? null : setHai(st, data), hk = H || hS ? (gaps || []).map(function(g){ return g.hk; }).concat(Object.keys(boxes).filter(function(k){ return p[k].role === '拝石' || /拝石(?!台)/.test(p[k].name || ''); })).filter(function(k){ return k && boxes[k] && p[k].visible !== false; })[0] : null;   // 中仕切の 無い お墓も 名前・役目で
    if (hk && !H) { H = haiRect(hS, p, boxes, hk); if (!H) hk = null; }   // セットの 拝石エリア（v0.8.314）
    if (hk) {   // v0.8.251 本人「拝石エリアに 入れただけで 自動設置」：大きさも エリアの 間口・奥行に（高さは そのまま）
      var b = boxes[hk], sid = p[hk].setId || '';
      // v0.8.255〜256（2026-12-12 本人「拝石の 下に 香炉・香皿が ついて いる＝拝石と 同じ グループ。香炉だけ 例外に しないで」）：
      //   拝石の 子（部材構成の 親子 st.oya／セットの 枠の oya）は 親子の しくみ（followHost）で 拝石と 一緒に 動く。
      //   外柵なしで 石塔設置エリアが ある ときは、拝石と その 子孫を 除いた 石塔を エリアの 真ん中に（前は 拝石 込みで 真ん中に して 後ろへ 寄りすぎた）
      var A = areaOf(st), fH = data && (data.partsData.FENCE_VARIANTS || {})[st.sel && st.sel.fence];
      if (A && sid && !(fH && fH.set)) {
        var oyaOf = function(k){ return st.oya && Object.prototype.hasOwnProperty.call(st.oya, k) ? st.oya[k] : (p[k].oya || ''); };
        var under = function(k){ var c = k, n = 0; while (c && n++ < 20) { if (c === hk) return true; c = oyaOf(c); } return false; };
        var kisei = function(q){ var sh = q.shape; return !!q.kisei || q.role === '香炉皿' || !!(sh && sh.kisei); };   // 既製品は 何かの 上に 乗る 品（親が 決まって いなくても 外形に 数えない）
        var tw = Object.keys(boxes).filter(function(k){ return p[k].visible !== false && (p[k].setId || '') === sid && !under(k) && !kisei(p[k]); });
        if (tw.length) { var gx0 = Infinity, gx1 = -Infinity, gz0 = Infinity, gz1 = -Infinity; tw.forEach(function(k){ var c = boxes[k]; gx0 = Math.min(gx0, c.x0); gx1 = Math.max(gx1, c.x1); gz0 = Math.min(gz0, c.z0); gz1 = Math.max(gz1, c.z1); });
          mv(tw, r1((A.x0 + A.x1) / 2 - (gx0 + gx1) / 2), r1((A.z0 + A.z1) / 2 - (gz0 + gz1) / 2)); } }
      // 拝石エリアを 上下に 動かした ぶん（dy）拝石も 上げ下げ（v0.8.256 本人「拝石エリアは 腰石の 上に 登録して あるのに なぜ 下に」）
      var hy = +(st.areaH && st.areaH.dy) || 0; if (hy) b = { x0:b.x0, x1:b.x1, z0:b.z0, z1:b.z1, y0:r1(b.y0 + hy), y1:r1(b.y1 + hy) };
      // v0.8.258（本人「セットの 拝石の 範囲は 設定して あるのに エリアに 合わない」「干渉と 出るが 絵では 干渉して いない」）：
      //   ① 大きさは セットの 範囲（ts.range.parts[拝石]・幅／奥行の 最小〜最大。不変・空欄は 今の 大きさ）に 収めた エリアの 間口・奥行。収まらない ときは ✕
      //   ② 形（3D の 絵）も その 大きさに 作り直す（前は 箱だけ エリアの 大きさで、絵は 元の 大きさ ＝ 干渉の 判定と 絵が 食い違った）
      var tv = data && (data.partsData.TOWER_VARIANTS || {})[st.sel && st.sel.tower], ts = tv && tv.set, R = (ts && ts.range && ts.range.parts && ts.range.parts[hk]) || null, STR = !!(ts && ts.range && ts.range.strict);
      var lim = function(f, cur){ var lo = R && R.min && +R.min[f] > 0 ? +R.min[f] : null, hi = R && R.max && +R.max[f] > 0 ? +R.max[f] : null;
        if (R && R.fix) lo = hi = cur; else if (STR || R) { if (lo == null && hi == null && STR) lo = hi = cur; } return { lo:lo, hi:hi }; };
      var cw = r1(b.x1 - b.x0), cd = r1(b.z1 - b.z0), LW = lim('w', cw), LD = lim('d', cd), nW = H.W, nD = H.D, nmH = p[hk].name || '拝石';
      if (LW.lo != null && nW < LW.lo - 0.5) { ng.push(nmH + '：拝石エリアの 間口 ' + H.W + ' が 範囲の 最小 ' + LW.lo + ' より 狭い'); nW = LW.lo; }
      if (LW.hi != null && nW > LW.hi + 0.5) { ng.push(nmH + '：拝石エリアの 間口 ' + H.W + ' が 範囲の 最大 ' + LW.hi + ' より 広い'); nW = LW.hi; }
      if (LD.lo != null && nD < LD.lo - 0.5) { ng.push(nmH + '：拝石エリアの 奥行 ' + H.D + ' が 範囲の 最小 ' + LD.lo + ' より 狭い'); nD = LD.lo; }
      if (LD.hi != null && nD > LD.hi + 0.5) { ng.push(nmH + '：拝石エリアの 奥行 ' + H.D + ' が 範囲の 最大 ' + LD.hi + ' より 広い'); nD = LD.hi; }
      var cx = (H.x0 + H.x1) / 2, nx0 = r1(cx - nW / 2), nz0 = r1(H.z1 - nD);   // 左右の 真ん中・前を エリアの 前に そろえる（エリアに 収まる ときは エリア いっぱい）
      boxes[hk] = { x0:nx0, y0:b.y0, z0:nz0, x1:r1(nx0 + nW), y1:b.y1, z1:H.z1 };
      var q0 = p[hk], sh0 = q0.shape, nq = { w:nW, d:nD, areaFit:1 };
      if (sh0 && sh0.params && !(q0.rot || q0.tilt || q0.roll)) { var ss = shapeSize(sh0); if (!ss || Math.abs(ss.w - nW) > 0.05 || Math.abs(ss.d - nD) > 0.05) nq.shape = setSize(clone(sh0), nW, nD, q0.h); }
      p[hk] = Object.assign({}, q0, nq);
      // 中仕切への かかりは エリアの 位置で 見直す（前の 置き方の ✕ は 外す）
      var g = (gaps || []).filter(function(x){ return x.hk === hk; })[0];
      if (g && g.nk && boxes[g.nk] && ng) { for (var i = ng.length - 1; i >= 0; i--) if (/^拝石が 中仕切/.test(ng[i])) ng.splice(i, 1);
        var kk = r1(boxes[g.nk].z1 - boxes[hk].z0), need = +g.kakari || 30; g.bad = false; g.gap = 0;
        if (kk < need - 1) { ng.push('拝石が 中仕切に ' + r1(need - kk) + ' mm 届かない（拝石エリアの 後ろを 下げる）'); g.bad = true; g.gap = r1(need - kk); } } }
  }
  function areaOf(st){ var a = st && st.area; if (!a) return null; var x0 = Math.min(+a.x0, +a.x1), x1 = Math.max(+a.x0, +a.x1), z0 = Math.min(+a.z0, +a.z1), z1 = Math.max(+a.z0, +a.z1);
    if (!(x1 - x0 > 10) || !(z1 - z0 > 10) || [x0, x1, z0, z1].some(function(v){ return !isFinite(v); })) return null;
    return { x0:r1(x0), x1:r1(x1), z0:r1(z0), z1:r1(z1), W:r1(x1 - x0), D:r1(z1 - z0) }; }
  function areaWaku(st, wk){ var A = areaOf(st); if (!A) return wk;
    return Object.assign({}, wk || {}, A, { man:true, rule:true, ext:null, wmin:null, cx:r1((A.x0 + A.x1) / 2), fix:{ F:false, B:true }, y:r1((wk && wk.y != null ? +wk.y : 0) + (+st.area.dy || 0)), ybase:wk && wk.y != null ? +wk.y : 0, front:'', nm:st.area.name || '', auto:wk ? { x0:wk.x0, x1:wk.x1, z0:wk.z0, z1:wk.z1, W:wk.W, D:wk.D } : null }); }
  // 外柵なしで エリアが ある とき：石塔（敷地の 真ん中に 合わせた もの）を エリアの 真ん中へ
  function areaShiftTower(data, st, p){ var A = areaOf(st); if (!A) return; var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (f && f.set) return;
    var v = (data.partsData.TOWER_VARIANTS || {})[st.sel.tower]; if (!v || !v.parts) return; var dx = r1((A.x0 + A.x1) / 2), dz = r1((A.z0 + A.z1) / 2); if (!dx && !dz) return;
    Object.keys(v.parts).forEach(function(k){ if (!p[k]) return; p[k] = Object.assign({}, p[k], { offX:r1((p[k].offX || 0) + dx), offZ:r1((p[k].offZ || 0) + dz) }); }); }
  function towerIn(data, st){
    if (st.__pre || st.noRule) return null;
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence], v = (data.partsData.TOWER_VARIANTS || {})[st.sel.tower], ts = v && v.set;
    if (!f || !f.set || !ts || !ts.range || !ts.range.strict) return null;
    var pre = compute(data, Object.assign({}, st, { __pre:1 })), wk = pre.waku, E = towerExt(vOut(v, haiOut(st, v, null)), null); if (!wk || !E) return null;   // 拝石エリアが ある ときは 拝石を 外した 外形（v0.8.266）
    var R = ts.range || {}, df = { W:[100, 300], D:[100, 300] }, o = { ng:[] }, LB = { W:'間口', D:'奥行' };
    // v0.8.227（2026-12-10 本人「標準が 入るなら 標準。枠の 最小より 標準が 小さい ときは 大きく、それが 設置寸法の 最大を 超えれば エラー」）：
    //   奥行・間口＝標準を 枠の 最小〜最大に 収めた 値。それが 石塔の 設置寸法の 最小〜最大を 外れたら ✕
    ['W', 'D'].forEach(function(A){ var g = R[A] || {}, std = E[A], lo = +g.min > 0 ? +g.min : Math.round(std - df[A][0]), hi = +g.max > 0 ? +g.max : Math.round(std + df[A][1]);
      var fmin = A === 'W' ? (wk.wmin || wk.W) : wk.D, fmax = A === 'W' ? wk.W : (wk.ext ? Math.max(wk.D, wk.ext.D) : wk.D), v0 = r1(Math.max(fmin, Math.min(fmax, std)));
      if (v0 > hi + 0.5) o.ng.push((v.label || '石塔') + '：' + LB[A] + ' 標準 ' + r1(std) + ' を 石塔設置枠の 最小 ' + r1(fmin) + ' まで 広げると 設置寸法の 最大 ' + hi + ' を 超える（' + r1(v0 - hi) + ' mm）');
      if (v0 < lo - 0.5) o.ng.push((v.label || '石塔') + '：' + LB[A] + ' 標準 ' + r1(std) + ' を 石塔設置枠の 最大 ' + r1(fmax) + ' まで 縮めると 設置寸法の 最小 ' + lo + ' より 狭い（' + r1(lo - v0) + ' mm）');
      o[A] = r1(Math.max(lo, Math.min(hi, v0))); });
    o.cx = r1((wk.x0 + wk.x1) / 2); o.zb = o.D > wk.D + 0.5 && wk.ext ? r1(Math.max(wk.ext.z0, Math.min(wk.z0, wk.ext.z1 - o.D))) : wk.z0;
    o.al = wk.fix && wk.fix.F && !wk.fix.B ? 'F' : 'B'; if (o.al === 'F') o.zb = r1(wk.z1 - o.D);  o.id = ts.id;  // 前が 固定：前に そろえ 後ろへ（2026-12-10 本人「固定が あれば そこから 合わせる」）   // ふだんは 枠の 後ろに そろえる。枠より 長い ときは 前の 最大まで 前へ、足りなければ 後ろへ
    o.site = { x0:r1(o.cx - o.W / 2), x1:r1(o.cx + o.W / 2), z0:r1(o.zb), z1:r1(o.zb + o.D) };
    return o; }
  function compute(data, st){
    if (st && !st.__hai && setHai(st, data)) st = Object.assign({}, st, { __hai:1 });   // 外柵の セットの 拝石エリア（v0.8.314）
    var tin = towerIn(data, st); if (tin) st = Object.assign({}, st, { __tin:tin });
    if (!tin && !st.__pre && areaOf(st)) { var fA = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (fA && fA.set) { var aw = compute(data, Object.assign({}, st, { __pre:1, area:null })).waku, AA = areaOf(st);
      if (aw) st = Object.assign({}, st, { __ash:{ dx:r1((AA.x0 + AA.x1) / 2 - (aw.x0 + aw.x1) / 2), dz:r1(AA.z0 - aw.z0) } }); } }   // v0.8.241 外柵の 自動の 枠と 手の エリアの ずれ
    var errs = [], site = st.site, notes = [], ng = tin ? tin.ng.slice() : [];
    var p = gather(data, st.sel), p0 = {};
    swapEarly(st, p);   // 差し替えた 形の 大きさを 先に（伸び縮み・石塔の 合わせが 差し替えた 大きさで 動く。2026-12-06 点検 3・4）
    Object.keys(p).forEach(function(k){ p0[k] = { w:p[k].w, d:p[k].d, h:p[k].h }; });   // きまりで 大きさが 変わったかを 見る ため（v0.8.25）
    stretchSets(data, st, p, notes);
    var ff = fitFence(data, st, p, ng);
    var chg = []; towerFit(data, st, p, chg, ng); areaShiftTower(data, st, p); fenceManual(data, st, p); var kdy = karotoRule(data, st, p, chg); jointFence(data, st, p, chg);
    fitHitNg(ff, p, ng);
    placeOnSet(data, st, p, ff, kdy, ng);
    var early = preTower(st, p);
    var gaps = haisekiRule(data, st, p, chg, ng), gl = glPlan(data, st, ff, p, ng, chg), dy = gl && gl.bury > 0 ? gl.bury : 0;
    p = applyDim(data.knowhow || [], p, site, data, st.sel, errs);
    // 形の ある 部材（buzai/1）を 入れた 石は、部材の 幅・奥行・高さ（params W・D・H）が 箱の 大きさ
    // セットの 部材は 前の 位置（幅の 中心・前の 面）を 覚えて おき、大きさが 変わっても そこに そろえる
    var base = {}; Object.keys(p).forEach(function(k){ if (p[k].setId) base[k] = { w:p[k].w, d:p[k].d, offX:p[k].offX || 0, offZ:p[k].offZ || 0 }; });
    // 手で 入れた 形（左の「形の ある 部材」）は、入れた ときと 同じ 石（セットか どうか まで 同じ）の ときだけ 使う。
    // 前に 和型 8 寸の 香炉へ 入れた 形が、同じ 鍵（koro）の セットの 香炉に 入り込まない ように
    Object.keys(st.shapes || {}).forEach(function(k){ var sh = st.shapes[k], sz = shapeSize(sh); if (!p[k] || !sz) return;
      if ((p[k].setId || '') !== (sh.__set || '')) return;
      // きまり（外柵の 範囲・目地・拝石の 奥行・大きさを 変更）で 箱の 大きさが 変わった 石は、その 大きさで 形を 作る（形の 大きさに 戻すと 石が ずれて 見えた。v0.8.25）
      var q0 = p0[k], q = p[k], ch = q0 && ['w', 'd', 'h'].some(function(f){ return Math.abs(q0[f] - q[f]) > 0.5; });
      if (ch && sh.params) { var nd = setSize(clone(sh), q.w, q.d, q.h);
        p[k] = Object.assign({}, q, { shape:nd, jobShape:sh }); }
      else p[k] = Object.assign({}, q, sz, { shape:sh, jobShape:sh }); });
    // 外柵の 石で 面を ずらした（st.mv）ものは、幅・奥行を fenceManual が 手の 大きさ＋面の ずれで 決めて いる ので ここで 戻さない
    //（戻すと 前の 面を 引いても 奥行が 元に 戻り、前の 面に そろえ直されて 石が 動いた。v0.8.36 本人「階段で 前矢印を 動かすと 移動に なります」）
    var fpk = ((data.partsData.FENCE_VARIANTS || {})[st.sel.fence] || {}).parts || {};
    Object.keys(st.over || {}).forEach(function(k){ if (st.shapes && st.shapes[k] && (p[k] && p[k].jobShape === st.shapes[k])) return; if (p[k]) { p[k] = Object.assign({}, p[k]); var mvk = fpk[k] && (st.mv || {})[k];
      ['w', 'h', 'd'].forEach(function(f){ if (mvk && f !== 'h') return; if (f === 'h' && gl && gl.hk && gl.hk[k]) return; if (st.over[k][f] > 0) p[k][f] = st.over[k][f]; }); } });   // 階段の 高さは GL の きまり（v0.8.39）
    Object.keys(base).forEach(function(k){ var b = base[k], q = p[k]; if (!q || (q.w === b.w && q.d === b.d)) return;
      p[k] = Object.assign({}, q, { offX:r1(b.offX + (b.w - q.w) / 2), offZ:r1(b.offZ + (b.d - q.d)) }); });
    // 大きさを 変更で 引いた 面の ぶん 位置を ずらす（st.osh = { 鍵:{ x, z } }。右だけ・前だけ 伸ばす ため。v0.8.28）
    Object.keys(st.osh || {}).forEach(function(k){ var o = st.osh[k], q = p[k]; if (!q || !o || early[k]) return;
      p[k] = Object.assign({}, q, { offX:r1((q.offX || 0) + (+o.x || 0)), offY:r1((q.offY || 0) + (+o.y || 0)), offZ:r1((q.offZ || 0) + (+o.z || 0)) }); });   // y＝点で 移動の 高さ（v0.8.67）
    splitLong(st, p, ng);
    syncShapes(p, st);
    p = applyPos(data.knowhow || [], p, data.anchors || {}, site, data, st.sel, errs);
    var boxes = {};
    Object.keys(p).forEach(function(k){
      var q = p[k]; if (q.visible === false) return;
      var o = pos(k, p); boxes[k] = { x0:o.ox, y0:r1(o.oy - dy), z0:o.oz, x1:o.ox + q.w, y1:r1(o.oy + q.h - dy), z1:o.oz + q.d };   // 外柵が 埋まる ぶん 下げる（GL＝0）
    });
    areaSub(st, p, boxes, gaps, ng, data);
    followHost(st, p, p0, boxes);
    cutRule(st, p, boxes, ng);
    Object.keys(p).forEach(function(k){ p[k].nck = nochkOf(st.nochk, k, p[k]) ? 1 : 0; });
    var jerr = jointCheck(data, st, p, ng), waku = areaWaku(st, wakuOf(data, st, p, boxes)), A0 = areaOf(st), fen0 = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence];
    return { parts:p, p0:p0, boxes:boxes, hits:interferences(p, boxes, 1, p0), nochkM:st.nochk || {}, errs:errs, notes:notes, ng:ng, fit:ff, gaps:gaps, chg:chg, gl:gl, jerr:jerr, waku:waku, haiS:setHai(st, data) ? haiRect(setHai(st, data), p, boxes, Object.keys(boxes).filter(function(k){ return p[k].visible !== false && (p[k].role === '拝石' || /^拝石(?!台)/.test(p[k].name || '')); })[0]) : null, tsite:tin ? tin.site : A0 && !(fen0 && fen0.set) ? { x0:A0.x0, x1:A0.x1, z0:A0.z0, z1:A0.z1 } : null };
  }

  // ── 既製品（ステンレス花立・香炉皿など）は 置いて ある 石に ついて 行く（v0.8.174 本人「花立や 香皿は 取り付けられて いる 石に 置いて いるので、石が 動いたら 自動的に 動く ように」）──
  //   セットの 図面の 置き場所（setAt）で その 品と いちばん 重なる（接する）同じ セットの 石＝置いて ある 石。
  //   石が 図面の 置き場所から 動いた ぶん（幅・奥行の 中心と 天端）だけ 品も 動かす（石の 手の 移動・きまりの 移動・大きさ変更 どれでも）
  // 干渉・目地の 確認を しない 部材（v0.8.178 本人「部材の 設定に 干渉確認の ON/OFF・金具なので 目地も 不要」）：
  //   先に 見る 順 ① お墓ごと st.nochk[鍵]（true/false）→ ② セットの 枠 slot.nochk → ③ 部材マスター shape.nochk → ④ 既定＝確認する
  function nochkOf(m, k, q){ if (m && Object.prototype.hasOwnProperty.call(m, k)) return !!m[k]; if (!q) return false;
    if (q.nochk != null && q.nochk !== '') return !!q.nochk; var s = q.shape; if (s && s.nochk != null) return !!s.nochk; return false; }   // 既定は 確認する（v0.8.179 本人「基本的に 確認するが デフォルト」）
  function followHost(st, p, p0, boxes){
    // v0.8.175 本人「金具 だけ では なく 一般的に 位置関係に 親と 子を 設けて 登録」：親（案件 st.oya[子]＝親、なければ セットの 枠の oya）が 動いた ぶん 子も 動く。
    //   st.oya[子]＝'' は「親なし」（自動も しない）。親が 決まって いない 既製品は 前の とおり いちばん 重なる 石が 親（自動）
    var isK = function(q){ var s = q && q.shape; return !!q && (!!q.kisei || q.role === '香炉皿' || !!(s && s.kisei)) && !(s && s.bolts && s.bolts.length); };
    var raw = function(k, own){ var q = p[k], a = q.setAt, z = p0[k] || q; if (!a) return null; var o = own ? (st.osh || {})[k] || {} : {}, ox = +o.x || 0, oy = +o.y || 0, oz = +o.z || 0;
      return { x0:a.x + ox, y0:(a.y || 0) + oy, z0:-(a.z + z.d) + oz, x1:a.x + z.w + ox, y1:(a.y || 0) + z.h + oy, z1:-a.z + oz }; };
    var has = function(o, k){ return !!o && Object.prototype.hasOwnProperty.call(o, k); };
    var host = {}, man = {};
    Object.keys(boxes).forEach(function(k){ var q = p[k]; if (!q.setId || !q.setAt) return;
      var ex = has(st.oya, k) ? st.oya[k] : (q.oya || null);
      if (ex === '') return;
      if (ex) { if (p[ex] && boxes[ex] && p[ex].setId === q.setId && p[ex].setAt && ex !== k) { host[k] = ex; man[k] = 1; } return; }
      if (!isK(q)) return; var F = raw(k, true);
      var best = null, bv = 0, E = 2;
      Object.keys(boxes).forEach(function(h){ var r = p[h]; if (h === k || r.setId !== q.setId || isK(r) || BLK(r) || !r.setAt) return; var B = raw(h, false);
        var ox = Math.min(F.x1, B.x1) - Math.max(F.x0, B.x0), oy = Math.min(F.y1 + E, B.y1 + E) - Math.max(F.y0 - E, B.y0 - E), oz = Math.min(F.z1, B.z1) - Math.max(F.z0, B.z0);
        if (!(ox > 0 && oy > 0 && oz > 0)) return; var v = ox * oz * Math.min(oy, E * 4); if (v > bv) { bv = v; best = h; } });
      if (best) host[k] = best; });
    // 輪に なった 親子（A の 親が B、B の 親が A）は 切る
    Object.keys(host).forEach(function(k){ var seen = {}, c = k; while (host[c]) { if (seen[c]) { delete host[k]; delete man[k]; return; } seen[c] = 1; c = host[c]; } });
    var done = {};
    function go(k){ if (done[k]) return; done[k] = 1; var hk = host[k]; if (!hk) return; go(hk);
      var q = p[k], F = raw(k, true), B0 = raw(hk, false), Bn = boxes[hk], b = boxes[k];
      var dx = ((Bn.x0 + Bn.x1) - (B0.x0 + B0.x1)) / 2, dz = ((Bn.z0 + Bn.z1) - (B0.z0 + B0.z1)) / 2, dy = Bn.y1 - B0.y1;
      var nx = r1(F.x0 + dx), nz = r1(F.z0 + dz), ny = r1(F.y0 + dy);
      p[k] = Object.assign({}, q, { host:hk, hostMan:!!man[k] });
      if (Math.abs(nx - b.x0) < 0.05 && Math.abs(ny - b.y0) < 0.05 && Math.abs(nz - b.z0) < 0.05) return;
      var w = b.x1 - b.x0, hh = b.y1 - b.y0, d = b.z1 - b.z0, mx = nx - b.x0, my = ny - b.y0, mz = nz - b.z0;
      boxes[k] = { x0:nx, y0:ny, z0:nz, x1:r1(nx + w), y1:r1(ny + hh), z1:r1(nz + d) };
      p[k] = Object.assign({}, p[k], { offX:r1((q.offX || 0) + mx), offY:r1((q.offY || 0) + my), offZ:r1((q.offZ || 0) + mz) }); }
    Object.keys(host).forEach(go);
  }
  function BLK(q){ var s = q && q.shape; return !!(s && s.bolts && s.bolts.length); }   // 金具（ボルト）は 置く 石に しない
  // ── 石塔の セットで 差し替えた 形（st.shapes）の 大きさを 最初に 入れる（幅の 中心・前の 面 そろえ。setAt も 同じ だけ ずらす）──
  //   前は きまり（奥行調整・石塔の 合わせ）の あとで preTower が 形の 大きさに 戻して いた ので、差し替えた 石は 伸びず（点検 4）、
  //   伸ばす 量も 差し替え前の 大きさで 出して 敷地から はみ出した（点検 3）
  function swapEarly(st, p){
    Object.keys(st.shapes || {}).forEach(function(k){ var q = p[k], sh = st.shapes[k]; if (!q || !q.setId || q.grp === 'fence' || (q.setId || '') !== (sh.__set || '')) return;
      if (q.rot || q.tilt || q.roll) return; var sz = shapeSize(sh); if (!sz) return;
      var dx = (q.w - sz.w) / 2, a = q.setAt;
      p[k] = Object.assign({}, q, { w:sz.w, d:sz.d, h:sz.h, offX:r1((q.offX || 0) + dx), offZ:r1((q.offZ || 0) + q.d - sz.d), swp:1, swd:{ w:r1(sz.w - q.w), d:r1(sz.d - q.d) } }, a ? { setAt:{ x:r1(a.x + dx), y:a.y || 0, z:a.z } } : {}); });
  }
  // ── 石塔の セットの 石の 手で 変えた 大きさ・位置（st.over・この お墓の 形・st.osh）を 拝石の きまりより 先に 入れる ──
  // 芝台の 前を 伸ばすと 拝石・拝石台が ついてくる ように（v0.8.28 本人「芝台の 奥行を 変更して 調整する ことも ある」）。幅は 中心・奥行は 前の 面を そろえ、osh で 引いた 面の ぶん ずらす
  function preTower(st, p){
    var done = {};
    Object.keys(p).forEach(function(k){ var q = p[k]; if (!q.setId || q.grp === 'fence') return;
      var n = Object.assign({}, q), sh = st.shapes && st.shapes[k], sz = sh && (q.setId || '') === (sh.__set || '') ? shapeSize(sh) : null, o = (st.over || {})[k], m = (st.osh || {})[k];
      if (sz && q.swp) o = null;   // 差し替えた 石は 形の 大きさ（手の 大きさ over は 使わない・前と 同じ）
      if (sz && !q.swp) { n.w = sz.w; n.d = sz.d; n.h = sz.h; if (q.tfg) { n.w = r1(n.w + q.tfg.w); n.d = r1(n.d + q.tfg.d); } }   // swapEarly で 入れた 石は 大きさ そのまま（きまりで 伸びた 分が 入って いる）   // 差し替えた 形でも 石塔の 合わせ（towerFit）で 伸びた 分は 足す（v0.8.186・本人「芝台後ろが 伸びない」）
      else if (o) ['w', 'd', 'h'].forEach(function(f){ if (o[f] > 0) n[f] = o[f]; });
      if ((!sz || q.swp) && !o && !m) return;
      n.offX = r1((q.offX || 0) + (q.w - n.w) / 2 + (m ? +m.x || 0 : 0)); n.offZ = r1((q.offZ || 0) + (q.d - n.d) + (m ? +m.z || 0 : 0)); if (m && +m.y) n.offY = r1((q.offY || 0) + (+m.y));
      p[k] = n; if (m) done[k] = 1; });
    return done;
  }
  // ── セット（図面から 読んだ 石塔・外柵。buzai-set/1）──
  // セット＝部材の 一覧（大きさ・置き場所・形）＋ 伸び縮み。組み立てでは 石塔（外柵）の 1 つの 種類 として 並ぶ
  // 置き場所：セットの 原点（左・前・下）→ 組み立ての 座標（幅の 中心・奥行の 中心が 0、+z が 前）
  function setSelId(S){ return S.kind + '_set_' + S.id; }
  function setToVariant(S){
    var W = S.size.W, Dd = S.size.D, parts = {};
    S.parts.forEach(function(q){
      parts[q.key] = { name:q.name, no:String(q.no), grp:S.kind, w:q.w, h:q.h, d:q.d, visible:true, parent:null,
        offX:r1(q.at.x - W / 2), offY:q.at.y, offZ:r1(Dd / 2 - (q.at.z + q.d)), shape:q.part || null, finish:q.finish || '', setId:S.id, setAt:{ x:q.at.x, y:q.at.y || 0, z:q.at.z },
        role:q.role || '', partId:q.partId || (q.part && q.part.id) || '', mirror:!!q.mirror, stone:q.stone || '', kakou:q.kakou || '', added:!!q.added, kumi:q.kumi || '', kname:q.kumi && S.kname ? S.kname[q.kumi] || '' : '', oya:q.oya || '', nochk:q.nochk != null ? q.nochk : '', jmode:q.jmode || '' };
      if (q.rot || q.tilt || q.roll) Object.assign(parts[q.key], { rot:+q.rot || 0, tilt:+q.tilt || 0, roll:+q.roll || 0, ow:q.ow, od:q.od });   // 回した・倒した 金具（v0.8.100）
    });
    return { label:S.name, colorGroup:S.kind === 'fence' || S.kind === 'toba' ? 'fence' : 'tower', parts:parts, set:{ id:S.id, stretch:S.stretch || null, version:S.version || 0, size:S.size, place:S.place || null, waku:S.waku || null, range:S.range || null, cons:S.cons || null, fit:S.kind === 'fence' ? normFit(S) : null } };
  }
  // data に セットを 足した もの（元の data は 変えない）。位置の ルールは 基に した 種類（既定 和型 8 寸）の ものを 写す
  function addSets(data, sets){
    if (!sets || !sets.length) return data;
    var d = clone(data), pd = d.partsData;
    pd.EDIT_SELECTIONS = pd.EDIT_SELECTIONS || []; d.anchors = d.anchors || {}; d.knowhow = d.knowhow || [];
    sets.forEach(function(S){
      if (!S || S.schema !== 'buzai-set/1' || !S.parts || !S.size) return;
      var K = KINDS.filter(function(x){ return x.k === S.kind; })[0]; if (!K) return;
      pd[K.vt] = pd[K.vt] || {}; pd[K.vt][S.id] = setToVariant(S);
      var sid = setSelId(S), Dd = S.size.D;
      pd.EDIT_SELECTIONS = pd.EDIT_SELECTIONS.filter(function(x){ return x.id !== sid; });
      pd.EDIT_SELECTIONS.push({ id:sid, label:K.label + ' ー ' + S.name, varType:S.kind, varKey:S.id });
      d.anchors[sid] = { a1:{ name:'後ろ 中心', x:0, y:0, z:-Dd / 2 }, a2:{ name:'前 中心', x:0, y:0, z:Dd / 2 } };
      var base = S.baseSel || (S.kind === 'tower' ? 'tower_wa_8sun' : '');
      if (!base) return;
      d.knowhow.filter(function(r){ return r.type === 'pos_calc' && (r.srcSelId === base || r.dstSelId === base); }).forEach(function(r){
        var c = clone(r); c.id = (r.id || r.name) + '__' + sid;
        if (c.srcSelId === base) { c.srcSelId = sid; c.srcPartKeys = []; }
        if (c.dstSelId === base) c.dstSelId = sid;
        d.knowhow.push(c);
      });
    });
    return d;
  }
  // 奥行の 伸び縮み（敷地の「石塔 奥行調整」）：grow の 部材の 奥行を 伸ばし、follow_back は 後ろに そろえた まま、のこりは 前へ
  function stretchSets(data, st, p, notes){
    KINDS.forEach(function(K){
      var v = (data.partsData[K.vt] || {})[st.sel[K.k]], sd = v && v.set && v.set.stretch && v.set.stretch.depth;
      if (!sd) return;
      var adj = K.k === 'tower' ? +(st.site.adj || 0) : 0; if (!adj) return;
      var std = sd.std || 0, lo = sd.min != null ? sd.min : -Infinity, hi = sd.max != null ? sd.max : Infinity;
      if (std) { var to = Math.max(lo, Math.min(hi, std + adj)); if (to !== std + adj) notes.push(v.label + '：奥行は ' + lo + '〜' + hi + ' まで（' + (std + adj) + ' → ' + to + '）'); adj = to - std; }
      var grow = {}; (sd.grow || []).forEach(function(g){ var a = String(g).split('.'); grow[a[0]] = a[1] || 'd'; });
      var back = {}; (sd.follow_back || []).forEach(function(k){ back[k] = 1; });
      Object.keys(v.parts || {}).forEach(function(k){
        if (!p[k]) return; p[k] = Object.assign({}, p[k]);
        if (grow[k]) p[k][grow[k]] = r1(p[k][grow[k]] + adj);
        else if (!back[k]) p[k].offZ = r1((p[k].offZ || 0) + adj);
      });
    });
  }
  // 外柵の セットに 石塔の 置き場所（place.tower：外柵の 原点から 石塔の 後ろ 中心・底の 高さ）が あり、石塔も セットの ときは そこへ 動かす
  // ── カロートの 高さ（設計仕様 st.site.karotoH・既定 300）：外柵の セットの「カロート」の 石の 高さを そろえる。底は そのまま。
  // 石塔（芝台）は カロートの 上に のる ので、変えた ぶん 上下する（戻り値）。手で 高さを 入れた カロートは そのまま
  function karotoRule(data, st, p, notes){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (!f || !f.set) return 0;
    var H = +(st.site && st.site.karotoH) || 300, dy = null;
    Object.keys(f.parts || {}).forEach(function(k){ var q = p[k]; if (!q || !/^カロート/.test(q.name || '')) return;
      if (st.over && st.over[k] && st.over[k].h > 0) return;
      if (Math.abs(q.h - H) <= 0.5) { if (dy == null) dy = 0; return; }
      if (dy == null) dy = r1(H - q.h);
      var top = (q.offY || 0) + q.h;
      // カロートの 上に のる 外柵の 石（拝石台）も いっしょに 上下
      Object.keys(f.parts || {}).forEach(function(o){ var r = p[o]; if (!r || o === k || /^カロート/.test(r.name || '')) return;
        var y = r.offY || 0, xo = Math.min((r.offX || 0) + r.w, (q.offX || 0) + q.w) - Math.max(r.offX || 0, q.offX || 0);
        if (xo > 1 && y >= top - 1 && y <= top + 20) p[o] = Object.assign({}, r, { offY:r1(y + H - q.h) }); });
      p[k] = Object.assign({}, q, { h:H }); });
    if (dy) notes.push('カロートの 高さを 設計仕様に 合わせた（' + r1(H - dy) + ' → ' + H + '）');
    return dy || 0;
  }
  function placeOnSet(data, st, p, ff, kdy, ng){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence], t = (data.partsData.TOWER_VARIANTS || {})[st.sel.tower];
    var pl = f && f.set && f.set.place && f.set.place.tower; if (!pl || !t || !t.set || !t.set.size) return;
    var g = ff || { W:f.set.size.W, D:f.set.size.D, dW:0, dD:0, dH:0 };
    // 石塔は いつも 外柵の 中心（2026-12-04 本人。墓誌などが 片側に あっても）→ 左右は 0。奥行は 石塔設置枠で 縮めた（st.wfit）ときは その 奥行で、
    // 塔婆立なしで 腰石後に のせる（wfit.back）ときは その ぶん 後ろへ
    var wf = st.wfit && st.wfit[t.set.id] || {}, tD = wf.D > 0 ? wf.D : t.set.size.D;
    var dx = 0, dz = r1((g.D / 2 - (pl.z + g.dD)) + tD / 2 - (+wf.back || 0)), dy = (pl.y || 0) + g.dH + (kdy || 0);
    var TIN = st.__tin && st.__tin.id === t.set.id ? st.__tin : null; if (TIN) { dx = TIN.cx; var zm = Infinity, zx = -Infinity, HO = haiOut(st, t, p); Object.keys(t.parts || {}).forEach(function(k){ var q = p[k]; if (q && q.visible !== false && !kanaQ(q) && !HO[k]) { zm = Math.min(zm, q.offZ || 0); zx = Math.max(zx, (q.offZ || 0) + q.d); } });
      if (ng && zx - zm > TIN.D + 0.5) ng.push((t.label || '石塔') + '：奥行 ' + r1(zx - zm) + ' が 設置寸法 ' + TIN.D + ' まで 縮まない（' + r1(zx - zm - TIN.D) + ' mm 長い。部材の 範囲・不変を 見直す）');
      dz = zm < Infinity ? (TIN.al === 'F' ? r1(TIN.zb + TIN.D - zx) : r1(TIN.zb - zm)) : r1(TIN.zb + TIN.D / 2); }   // v0.8.228：固定の 辺（前 固定なら 前、ほかは 後ろ）に 石塔の いちばん 前／後ろの 面を そろえる（真ん中で 置くと 縮みきらない 石塔が 塔婆柱へ はみ出した）   // 設置寸法（枠を 最小〜最大に 収めた）の 真ん中・後ろ（v0.8.223）
    if (!TIN && st.__ash) { dx = r1(dx + st.__ash.dx); dz = r1(dz + st.__ash.dz); }   // v0.8.241 手で 置いた 石塔設置エリア：外柵の 自動の 枠から ずらした ぶん（真ん中・後ろ）だけ 石塔も ずらす
    Object.keys(t.parts || {}).forEach(function(k){ if (!p[k]) return;
      p[k] = Object.assign({}, p[k], { offX:r1((p[k].offX || 0) + dx), offY:r1((p[k].offY || 0) + dy), offZ:r1((p[k].offZ || 0) + dz) }); });
  }
  // ── 目地（共通の ルール）：部材 どうしの 間 横・奥行 6、高さ 5（st.joint で 変えられる）。拝石が 中仕切に かかる 長さ 30 ──
  function jointOf(st){ var j = st.joint || {}; return { h:j.h != null ? +j.h : 6, v:j.v != null ? +j.v : 5, kakari:j.kakari != null ? +j.kakari : 30, open:j.open != null ? +j.open : 270, stepMin:j.stepMin != null ? +j.stepMin : 150 }; }   // stepMin＝階段の 奥行の 最小（2026-12-04 本人 150）
  // ── 手で 変えた 外柵の 石（大きさ st.over・位置 st.mv）──
  // 外柵の 目地や 拝石の きまりより 先に 入れる（あとの きまりが 新しい 位置で 決まる ように）。大きさは 幅の 中心・前の 面・底を そのまま
  function manualOf(st){ var m = {}; Object.keys(st.over || {}).forEach(function(k){ m[k] = 1; }); Object.keys(st.mv || {}).forEach(function(k){ m[k] = 1; }); return m; }
  function fenceManual(data, st, p){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (!f || !f.set) return;
    Object.keys(f.parts || {}).forEach(function(k){ var q = p[k]; if (!q) return;
      var o = (st.over || {})[k], m = (st.mv || {})[k], n = Object.assign({}, q);
      if (o && !(st.shapes && st.shapes[k])) { ['w', 'h', 'd'].forEach(function(fl){ if (o[fl] > 0) n[fl] = o[fl]; });
        n.offX = r1((q.offX || 0) + (q.w - n.w) / 2); n.offZ = r1((q.offZ || 0) + (q.d - n.d)); }
      if (m) { // 面ごとの ずらし（x0・x1＝左右の 面、z0・z1＝奥・前の 面）。［自動で 直す］が 入れる
        n.offX = r1((n.offX || 0) + (m.x0 || 0)); n.w = r1(n.w + (m.x1 || 0) - (m.x0 || 0)); n.offZ = r1((n.offZ || 0) + (m.z0 || 0)); n.d = r1(n.d + (m.z1 || 0) - (m.z0 || 0)); }
      p[k] = n; });
  }
  // ── 外柵の 石どうしの 目地の 確かめ（さいごの 形で）：向かい合う 面の 間が 目地（横・奥行 J.h）と ちがう／重なる ＝ ✕ ──
  function fenceBoxes(f, p){ var B = {}; Object.keys(f.parts || {}).forEach(function(k){ var q = p[k]; if (!q || q.visible === false) return;
    B[k] = { x0:q.offX || 0, x1:(q.offX || 0) + q.w, y0:q.offY || 0, y1:(q.offY || 0) + q.h, z0:q.offZ || 0, z1:(q.offZ || 0) + q.d }; }); return B; }
  // 塔婆柱・塔婆立は 下の 面の 接着で 固定。横（左右・前後）の 目地は 見ない（v0.8.46 本人「下面は 有効、それ以外の 側面の 目地 6 mm は 対象外」）
  function kiseiQ(q){ var s = q && q.shape; return !!q && (BL_KISEI(q) || q.role === '香炉皿' || !!(s && s.kisei)); }   // 既製品（花立・香炉皿）
  var TOBA_DMIN = 120;   // 塔婆建の 塔婆柱を 縮める 下限（v0.8.299）
  // 塔婆柱の 横の 面の 金具の 穴は 前後の 真ん中から 測る（金具の 幅 65＝±32.5 は 柱の 奥行が 変わっても 同じ）。割合で 縮めない
  function tobaHoles(sh){ (sh.components || []).forEach(function(c){ var v = c.shape && c.shape.views, L = v && v.side && v.side.holes; (L || []).forEach(function(h){ if (!(h.fit && h.fit.x)) h.fit = Object.assign({}, h.fit, { x:'C' }); }); }); return sh; }
  function tobaLim(R, d){ return { lo:Math.min(d, +(R && R.min) > 0 ? +R.min : TOBA_DMIN), hi:Math.max(d, +(R && R.max) > 0 ? +R.max : d) }; }   // d＝今の 奥行
  function tobaQ(q){ return !!q && /塔婆/.test(q.name || ''); }
  // 金具（L 金具など）は 目地の 対象外（石に じかに 付ける）。セットに 入れた 金具も（v0.8.94 本人「金具には 目地は 関係ありません」）
  function kanaQ(q){ var BL = typeof window !== 'undefined' && window.BL; if (BL && BL.isKana) return BL.isKana(q); var s = q && q.shape; return !!q && (!!q.kana || q.role === '金具' || !!(s && ((s.bolts && s.bolts.length) || s.role === '金具' || s.category === '金具')) || /金具/.test(q.name || '') || /金具/.test(s && s.name || '')); }   // 判定は buzai-lib.js の BL.isKana に 1 つ（v0.8.101）
  function ovl(a, b, A){ return Math.min(a[A + '1'], b[A + '1']) - Math.max(a[A + '0'], b[A + '0']); }
  function jointCheck(data, st, p, ng){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (!f || !f.set) return [];
    var J = jointOf(st), T = 20, B = fenceBoxes(f, p), ks = Object.keys(B), out = [];
    for (var i = 0; i < ks.length; i++) for (var j = i + 1; j < ks.length; j++) {
      if (p[ks[i]].nck || p[ks[j]].nck) continue;   // 確認しない 部材（v0.8.178）
      var a = B[ks[i]], b = B[ks[j]], ox = ovl(a, b, 'x'), oy = ovl(a, b, 'y'), oz = ovl(a, b, 'z'), na = p[ks[i]].name, nb = p[ks[j]].name;
      if (ox > 0.5 && oy > 0.5 && oz > 0.5) { out.push({ a:ks[i], b:ks[j], kind:'hit' }); ng.push(na + ' と ' + nb + ' が 重なる（' + (ox <= oz ? '横 ' + r1(ox) : '奥行 ' + r1(oz)) + ' mm）'); continue; }
      if (oy <= 1 || tobaQ(p[ks[i]]) || tobaQ(p[ks[j]]) || kanaQ(p[ks[i]]) || kanaQ(p[ks[j]])) continue;   // 金具は 重なりだけ 見る
      ['x', 'z'].forEach(function(A){ var O = A === 'x' ? 'z' : 'x'; if (ovl(a, b, O) <= 1) return;
        var g = a[A + '0'] < b[A + '0'] ? b[A + '0'] - a[A + '1'] : a[A + '0'] - b[A + '1']; g = r1(g);
        if (g >= -0.5 && g < T + 50 && Math.abs(g - J.h) > 0.5) { out.push({ a:ks[i], b:ks[j], kind:'gap', g:g });
          ng.push(na + ' と ' + nb + ' の 間 ' + g + ' mm（目地 ' + J.h + '）'); } });
    }
    return out;
  }
  // ［自動で 直す］：手で 変えた 石・外の 輪郭の 石から 波の ように 目地を 合わせる。
  // 動かす 石の 向こう側に まだ 動かせる 石が あれば 石ごと 動かし（中仕切）、なければ 面を 伸び縮み（カロート・拝石台）
  // seeds＝はじめに 動かさない 石（大きさを 変更で 人が 変えた 外柵の 石など。v0.8.23）
  function fixJoints(data, st, p, seeds){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (!f || !f.set) return p;
    var J = jointOf(st), T = 70, B = fenceBoxes(f, p), ks = Object.keys(B), man = manualOf(st), done = {};
    var E = { x0:Math.min.apply(null, ks.map(function(k){ return B[k].x0; })), x1:Math.max.apply(null, ks.map(function(k){ return B[k].x1; })),
              z0:Math.min.apply(null, ks.map(function(k){ return B[k].z0; })), z1:Math.max.apply(null, ks.map(function(k){ return B[k].z1; })) };
    var anc = {}, q = [], fixed = {}, face = {};
    ks.forEach(function(k){ var b = B[k];
      if (Math.abs(b.x0 - E.x0) < 1 || Math.abs(b.x1 - E.x1) < 1 || Math.abs(b.z0 - E.z0) < 1 || Math.abs(b.z1 - E.z1) < 1) anc[k] = 1;
      if ((st.over || {})[k] || (seeds && seeds.indexOf(k) >= 0)) { done[k] = 1; fixed[k] = 1; q.push(k); } });   // 手で 変えた 石から
    if (!q.length) ks.forEach(function(k){ if (anc[k]) { done[k] = 1; q.push(k); } });
    function nb(k, A, side){ // side：'0'＝小さい 側の 石、'1'＝大きい 側
      var a = B[k], O = A === 'x' ? 'z' : 'x';
      if (tobaQ(p[k]) || kanaQ(p[k])) return [];
      return ks.filter(function(o){ if (o === k || tobaQ(p[o]) || kanaQ(p[o])) return false; var b = B[o]; if (ovl(a, b, 'y') <= 1 || ovl(a, b, O) <= 1) return false;
        var g = side === '0' ? a[A + '0'] - b[A + '1'] : b[A + '0'] - a[A + '1']; return g > -Math.min(a[A + '1'] - a[A + '0'], b[A + '1'] - b[A + '0']) && g < T; }); }
    while (q.length) {
      var k = q.shift();
      ['z', 'x'].forEach(function(A){ ['0', '1'].forEach(function(side){ nb(k, A, side).forEach(function(o){
        var a = B[k], b = B[o], dd = side === '1' ? r1(a[A + '1'] + J.h - b[A + '0']) : r1(a[A + '0'] - J.h - b[A + '1']), ff = o + A + (side === '1' ? '0' : '1');
        if (fixed[o]) return;   // 人が 変えた 石は 動かさない（✕ の まま 残る）
        if (anc[o]) {   // 外の 輪郭の 石：輪郭に ない 面（内側）だけ 伸び縮み。輪郭の 面は 動かさない
          var fA = A + (side === '1' ? '0' : '1'); if (face[ff] || Math.abs(dd) <= 0.5 || Math.abs(b[fA] - E[fA]) < 1) return; face[ff] = 1;
          b[fA] = r1(b[fA] + dd); return; }
        if (done[o]) {   // もう 合わせた 石：まだ 合わせて いない 面なら その 面だけ 伸び縮み（両側を 合わせる。v0.8.23）
          if (face[ff] || Math.abs(dd) <= 0.5) return; face[ff] = 1;
          if (side === '1') b[A + '0'] = r1(b[A + '0'] + dd); else b[A + '1'] = r1(b[A + '1'] + dd); return; }
        face[ff] = 1;
        if (Math.abs(dd) > 0.5) {
          var far = nb(o, A, side).filter(function(x){ return x !== k && !anc[x] && !done[x]; });
          if (far.length) { b[A + '0'] = r1(b[A + '0'] + dd); b[A + '1'] = r1(b[A + '1'] + dd); }   // 向こうにも 動く 石＝石ごと
          else if (side === '1') b[A + '0'] = r1(b[A + '0'] + dd); else b[A + '1'] = r1(b[A + '1'] + dd);   // 面を 伸び縮み
        }
        done[o] = 1; q.push(o); }); }); });
    }
    var q2 = Object.assign({}, p);
    ks.forEach(function(k){ var b = B[k], q = p[k]; q2[k] = Object.assign({}, q, { offX:b.x0, w:r1(b.x1 - b.x0), offZ:b.z0, d:r1(b.z1 - b.z0) }); });
    return q2;
  }
  // ── 外柵 ぜんたいの 目地：外柵の 部材 どうしが 接する 所は すべて 目地を あける（部材を 名指し しない）──
  // 高さ：上に のる 石（下の 石の 上と 0〜20 mm）は 下の 石の 上 ＋ J.v。のって いる 石も いっしょに 上がる（下から 順に）。GL の 石は そのまま
  // 横・奥行：向かい合う 面（ほかの 2 方向で 重なり、間が 20 mm 未満）は 間を J.h に。外柵の 外の 輪郭に つく 石は 動かさず、
  //   内側の 石の 面を 動かす（両方 内側なら その 向きに 長い ほう）。図面の 目地が 6 なら 6 の ままで 何も 変わらない
  function jointFence(data, st, p, notes){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (!f || !f.set) return;
    var J = jointOf(st), T = 20, man = manualOf(st), ks = Object.keys(f.parts || {}).filter(function(k){ return p[k] && p[k].visible !== false && !kanaQ(p[k]); });
    if (ks.length < 2) return;
    function bx(k){ var q = p[k]; return { x0:q.offX || 0, x1:(q.offX || 0) + q.w, y0:q.offY || 0, y1:(q.offY || 0) + q.h, z0:q.offZ || 0, z1:(q.offZ || 0) + q.d }; }
    function ov(a, b, A){ return Math.min(a[A + '1'], b[A + '1']) - Math.max(a[A + '0'], b[A + '0']); }
    var B0 = {}; ks.forEach(function(k){ B0[k] = bx(k); });
    // 高さ
    var ny = {}, cnt = 0;
    ks.slice().sort(function(a, b){ return B0[a].y0 - B0[b].y0; }).forEach(function(k){
      var a = B0[k], top = null;
      ks.forEach(function(o){ if (o === k) return; var b = B0[o];
        if (ov(a, b, 'x') > 1 && ov(a, b, 'z') > 1 && b.y1 <= a.y0 + 0.5 && b.y1 >= a.y0 - T) { var t = (ny[o] != null ? ny[o] : b.y0) + (b.y1 - b.y0); top = top == null ? t : Math.max(top, t); } });
      ny[k] = top == null ? a.y0 : r1(top + J.v);
      if (Math.abs(ny[k] - a.y0) > 0.5) { p[k] = Object.assign({}, p[k], { offY:ny[k] }); cnt++; }
    });
    // 横・奥行
    var B = {}; ks.forEach(function(k){ B[k] = bx(k); });
    var E = { x0:Math.min.apply(null, ks.map(function(k){ return B[k].x0; })), x1:Math.max.apply(null, ks.map(function(k){ return B[k].x1; })),
              z0:Math.min.apply(null, ks.map(function(k){ return B[k].z0; })), z1:Math.max.apply(null, ks.map(function(k){ return B[k].z1; })) };
    var hc = 0;
    ['x', 'z'].forEach(function(A){
      var O = A === 'x' ? 'z' : 'x', L = A === 'x' ? 'w' : 'd', OF = A === 'x' ? 'offX' : 'offZ';
      for (var i = 0; i < ks.length; i++) for (var j = 0; j < ks.length; j++) {
        if (i === j) continue;
        var a = B[ks[i]], b = B[ks[j]], g = r1(b[A + '0'] - a[A + '1']);   // a の 後ろ（右）の 面 → b の 前（左）の 面
        if (!(g > -0.5 && g < T) || Math.abs(g - J.h) <= 0.5 || ov(a, b, 'y') <= 1 || ov(a, b, O) <= 1) continue;
        if (man[ks[i]] || man[ks[j]]) continue;   // 手で 変えた 石の まわりは 動かさない（✕ に して［自動で 直す］）
        var aOut = Math.abs(a[A + '0'] - E[A + '0']) < 1 || Math.abs(a[A + '1'] - E[A + '1']) < 1, bOut = Math.abs(b[A + '0'] - E[A + '0']) < 1 || Math.abs(b[A + '1'] - E[A + '1']) < 1;
        var mvA = aOut === bOut ? (a[A + '1'] - a[A + '0']) >= (b[A + '1'] - b[A + '0']) : bOut, dd = r1(g - J.h);
        if (mvA) { a[A + '1'] = r1(a[A + '1'] + dd); var qa = p[ks[i]], oa = {}; oa[L] = r1(qa[L] + dd); p[ks[i]] = Object.assign({}, qa, oa); }
        else { b[A + '0'] = r1(b[A + '0'] - dd); var qb = p[ks[j]], ob = {}; ob[L] = r1(qb[L] + dd); ob[OF] = r1((qb[OF] || 0) - dd); p[ks[j]] = Object.assign({}, qb, ob); }
        hc++;
      }
    });
    if (cnt || hc) notes.push('外柵の 目地（横・奥行 ' + J.h + '／高さ ' + J.v + '）に 合わせた：高さ ' + cnt + ' か所・横と 奥行 ' + hc + ' か所');
  }
  // ── 外柵の 中の 拝石（外柵の セット＋石塔の セット）──
  // 拝石台：下の 石（カロート）の 上に 高さの 目地（5）を あけて のせ、前の 端は そのまま、奥は 芝台の 前から 横の 目地（6）まで。
  // 拝石：拝石台・中仕切の 上に 高さの 目地（5）を あけて のせ、後ろは 芝台の 前から 目地（6）。上の 香炉も いっしょに 動く。
  // 拝石の 前は 中仕切に かかり（30）だけ のる。合わない ときは お客様の 好みで 直し方が ちがう ので 自動では 決めない：
  //   st.haiseki = ''（直さない＝✕ アラーム）｜'haiseki'（拝石の 奥行を 合わせる）｜'naka'（中仕切の 奥行を 合わせる）
  // 座標：offZ＝奥の 面（+z が 前）。前の 面＝offZ＋d
  function haisekiRule(data, st, p, notes, ng){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence], t = (data.partsData.TOWER_VARIANTS || {})[st.sel.tower];
    if (!f || !f.set) return [];
    if (!t || !t.set) t = { parts:{} };   // 石塔が ない ときも 拝石台の 下の 目地（高さ 5）は つける
    var J = jointOf(st);
    var tk = Object.keys(t.parts || {}).filter(function(k){ return p[k]; }), fk = Object.keys(f.parts || {}).filter(function(k){ return p[k]; });
    var hk = tk.filter(function(k){ return /^拝石(?!台)/.test(p[k].name || ''); })[0];
    var dai = fk.filter(function(k){ return /^拝石台/.test(p[k].name || ''); }), naka = fk.filter(function(k){ return /^中仕切/.test(p[k].name || ''); })[0];
    var shiba = tk.filter(function(k){ return /^芝台/.test(p[k].name || ''); });
    if (!dai.length) return [];
    if (!hk || !shiba.length) {   // 石塔（芝台・拝石）が ない：拝石台は 下の 石の 上 ＋ 高さの 目地 だけ
      dai.forEach(function(k){ var q = p[k], ny = underTop(k); if (ny != null && Math.abs(ny - (q.offY || 0)) > 0.5) p[k] = Object.assign({}, q, { offY:ny }); });
      return [];
    }
    var front = Math.max.apply(null, shiba.map(function(k){ return (p[k].offZ || 0) + p[k].d; }));   // 芝台の 前の 面
    var out = [];
    function underTop(k){ var q = p[k], y0 = q.offY || 0;
      var under = fk.filter(function(o){ var r = p[o]; return o !== k && dai.indexOf(o) < 0 && xo(r, q) > 1 && zo(r, q) > 1 && (r.offY || 0) + r.h <= y0 + 1; });
      return under.length ? r1(Math.max.apply(null, under.map(function(o){ return (p[o].offY || 0) + p[o].h; })) + J.v) : null; }
    function xo(a, b){ return Math.min((a.offX || 0) + a.w, (b.offX || 0) + b.w) - Math.max(a.offX || 0, b.offX || 0); }
    function zo(a, b){ return Math.min((a.offZ || 0) + a.d, (b.offZ || 0) + b.d) - Math.max(a.offZ || 0, b.offZ || 0); }
    dai.forEach(function(k){
      var q = p[k], y0 = q.offY || 0;
      // 下の 石（拝石台の 下に ある 外柵の 部材）の 上 ＋ 高さの 目地
      var under = fk.filter(function(o){ var r = p[o]; return o !== k && dai.indexOf(o) < 0 && xo(r, q) > 1 && zo(r, q) > 1 && (r.offY || 0) + r.h <= y0 + 1; });
      var ny = under.length ? r1(Math.max.apply(null, under.map(function(o){ return (p[o].offY || 0) + p[o].h; })) + J.v) : y0;
      var fz = (q.offZ || 0) + q.d, nz = r1(front + J.h), nd = r1(fz - nz);
      if (nd <= 0) { ng.push(q.name + 'が 芝台の 下に 入る（' + r1(-nd) + ' mm）'); return; }
      if (Math.abs(nd - q.d) > 0.5) notes.push(q.name + 'を 芝台の 前（目地 ' + J.h + '）まで ' + (nd > q.d ? '伸ばす' : '縮める') + '（奥行 ' + q.d + ' → ' + nd + '）');
      p[k] = Object.assign({}, q, { d:nd, offZ:nz, offY:ny });
    });
    // 拝石の 下：拝石台と 中仕切の 上の 高い ほう ＋ 高さの 目地
    var sup = dai.concat(naka ? [naka] : []);
    var top = r1(Math.max.apply(null, sup.map(function(k){ return (p[k].offY || 0) + p[k].h; })) + J.v);
    var h0 = p[hk], dy = r1(top - (h0.offY || 0)), dz = r1(front + J.h - (h0.offZ || 0));
    var on = tk.filter(function(k){ var q = p[k]; return k !== hk && Math.abs((q.offY || 0) - ((h0.offY || 0) + h0.h)) < 1 && (q.offZ || 0) >= (h0.offZ || 0) - 1 && (q.offZ || 0) + q.d <= (h0.offZ || 0) + h0.d + 1; });
    [hk].concat(on).forEach(function(k){ p[k] = Object.assign({}, p[k], { offY:r1((p[k].offY || 0) + dy), offZ:r1((p[k].offZ || 0) + dz) }); });
    // 拝石の 前が 中仕切に かかり（30）だけ のるか。g＝足りない 長さ（＋＝伸ばす）
    // 納骨室の 開口部の 奥行（芝台の 前 〜 中仕切の 後ろ）は J.open（270）以上。
    // 直し方は いくつも ある（拝石／中仕切／両方…お客様の 好み）ので 自動では 変えない＝✕（v0.8.23 本人「解決する 手段は 複数 あるので 自動で 行う わけには いかない」）。
    // 人が 決めた 長さ：st.hman = { h:拝石の 奥行, n:中仕切の 奥行 }（右クリック［大きさを 変更］・［自動処理］が 入れる）。
    //   拝石は 後ろ（芝台の 前＋目地）の まま 前が 動く。中仕切は 前の 面の まま 後ろが 動き、後ろの 石（カロート・拝石台）は 目地で ついてくる。
    // 前の 版の st.haiseki（'haiseki'｜'naka'｜'both'＋st.nakaAdd）も 読む（保存した ファイルの ため）
    if (naka) {
      var H = p[hk], N = p[naka], g = r1((N.offZ || 0) + J.kakari - ((H.offZ || 0) + H.d));
      var op0 = r1((N.offZ || 0) - front), nmax = r1(op0 - J.open);   // 中仕切を 伸ばせる 長さ（開口部を 守る）
      var hm = st.hman || {}, fix = st.haiseki || '', ha = 0, na = 0, nz = r1(+hm.nz || 0);   // nz＝中仕切を 後ろへ 動かす mm（－＝前へ。階段と 重なる ときの［自動処理］。v0.8.27）
      if (hm.h > 0 || hm.n > 0 || nz) { if (hm.h > 0) ha = r1(+hm.h - H.d); if (hm.n > 0) na = r1(+hm.n - N.d); fix = 'man'; }
      else if (Math.abs(g) > 1 && (fix === 'haiseki' || fix === 'naka' || fix === 'both')) {
        if (fix === 'naka') na = g;
        else if (fix === 'both') { var lo = Math.min(0, g), hi = Math.max(0, g), def = Math.max(lo, Math.min(hi, g > 0 ? Math.min(r1(g / 2), nmax) : r1(g / 2)));
          na = st.nakaAdd != null && st.nakaAdd !== '' ? Math.max(lo, Math.min(hi, +st.nakaAdd)) : def; na = r1(na); }
        ha = fix === 'haiseki' ? g : fix === 'both' ? r1(g - na) : 0;
      } else fix = '';
      if (ha && H.d + ha > 0) {
        p[hk] = Object.assign({}, H, { d:r1(H.d + ha) });
        on.forEach(function(k){ p[k] = Object.assign({}, p[k], { offZ:r1((p[k].offZ || 0) + ha / 2) }); });  // 香炉は 拝石の 真ん中の まま
        notes.push('拝石の 奥行 ' + H.d + ' → ' + r1(H.d + ha) + (fix === 'man' ? '（手で 決めた）' : '（中仕切に ' + J.kakari + ' かかる）'));
      }
      if ((na || nz) && N.d + na > 0) {
        var N2 = p[naka] = Object.assign({}, N, { d:r1(N.d + na), offZ:r1((N.offZ || 0) - na - nz) });
        if (na) notes.push('中仕切の 奥行 ' + N.d + ' → ' + r1(N.d + na) + (fix === 'man' ? '（手で 決めた）' : '（拝石が ' + J.kakari + ' かかる）'));
        if (nz) notes.push('中仕切を ' + (nz > 0 ? '後ろへ ' + nz : '前へ ' + (-nz)) + ' mm 動かした');
        // 中仕切の 後ろの 石（カロート・拝石台）は 中仕切の 後ろの 面 − 横の 目地（6）まで 縮める／縮めた ときは 伸ばす（目地は 自動）
        var lim = r1(N2.offZ - J.h), old = r1((N.offZ || 0) - J.h);
        fk.forEach(function(o){
          if (o === naka) return;
          var r = p[o], z0 = r.offZ || 0, fz = z0 + r.d, yo = Math.min((r.offY || 0) + r.h, (N2.offY || 0) + N2.h) - Math.max(r.offY || 0, N2.offY || 0);
          if (xo(r, N2) <= 1 || yo <= 1 || z0 >= Math.max(N.offZ || 0, N2.offZ)) return;
          var grow = N2.offZ > (N.offZ || 0) + 0.5 && Math.abs(fz - old) < 1;   // 中仕切に 目地で ついて いた 石（後ろの 面が 前へ 来た）
          if (!grow && fz <= lim + 0.5) return;
          var nd = r1(lim - z0);
          if (nd <= 0) { ng.push(r.name + 'が 中仕切に うまる（中仕切を 伸ばせない）'); return; }
          notes.push(r.name + 'の 奥行 ' + r.d + ' → ' + nd + '（中仕切に 目地 ' + J.h + ' で つける）');
          p[o] = Object.assign({}, r, { d:nd });
        });
      }
      var H1 = p[hk], N1 = p[naka], g1 = r1((N1.offZ || 0) + J.kakari - ((H1.offZ || 0) + H1.d)), cur = r1((H1.offZ || 0) + H1.d - (N1.offZ || 0));
      if (Math.abs(g1) > 1)
        ng.push('拝石が 中仕切に ' + (cur > J.kakari ? cur + ' mm かかる（' + J.kakari + ' より 長い）' : cur > 0 ? cur + ' mm しか かからない' : (cur < 0 ? -cur + ' mm 届かない' : 'かからない')) + '（' + J.kakari + ' かける ため 拝石か 中仕切の 奥行を 合わせる）');
      var op1 = r1((N1.offZ || 0) - front);
      if (op1 < J.open - 0.5) ng.push('納骨室の 開口部の 奥行が ' + op1 + ' mm（' + J.open + ' 以上 いる。' + (na > 0 ? '中仕切を 伸ばしすぎ' : '芝台の 前 〜 中仕切') + '）');
      out.push({ id:'naka', bad:Math.abs(g1) > 1 || op1 < J.open - 0.5, gap:g1, fix:fix, hk:hk, nk:naka, haiseki:H1.d, naka:N1.d, haiseki0:H.d, naka0:N.d, kakari:J.kakari, cur:cur, na:na, ha:ha, front:front, open0:op0, open:op1, openMin:J.open, nmax:r1(op1 - J.open), man:fix === 'man' ? { h:hm.h > 0 ? +hm.h : null, n:hm.n > 0 ? +hm.n : null } : null });
    }
    return out;
  }

  // ── 外柵の セットの 寸法の 範囲（fit）──
  // fit = { W:{auto,min,max,std}（間口）, D:{…}（奥行）, H:{…}（GL から 腰石の 高さ）,
  //         parts:{ 鍵:{ w,d,h（☑＝外柵に 合わせて 伸び縮み）, ax:'L'|'C'|'R'（横の 位置：左・中心・右に そろえる）, az:'F'|'C'|'B'（前・中心・奥）, min:{w,d,h}, max:{w,d,h} } } }
  // 書いて いない 所は 図面の 形から 決める：幅（奥行）が 外柵の 半分 以上の 部材が 伸びる、高さは GL に 置いた 腰石の 高さ（−40 まで）の 部材。
  // 横の 位置は 左の 端に つく＝左、右の 端に つく＝右、ほか（塔婆柱・カロート・拝石台）＝中心（左右の 間は 変わらない。塔婆柱は 金具の 長さ、カロートは 仕様で 決まる）。
  // 奥の 位置は 前に つく＝前、後ろに つく＝奥、ほかは 半分より 奥なら 奥
  function r100(v){ return Math.round(v / 100) * 100; }
  function r10(v){ return Math.round(v / 10) * 10; }
  function setH(S){ var h = 0; S.parts.forEach(function(q){ if (!(q.at.y > 0)) h = Math.max(h, q.h); }); return h || S.size.H || 0; }
  // 部材ごとの 決まり（v0.8.182・2026-12-06 本人「ルールの 設定を できる ように」）：rx＝間口の 向き G 伸びる／L 左に 付く／C 真ん中／R 右に 付く、rz＝奥行の 向き G／F 前／C／B 後ろ。'' は 自動
  var RX = /^[GLCR]$/, RZ = /^[GFCB]$/, RF = { L:0, C:0.5, R:1, F:0, B:1 };
  function normFit(S){
    var f = S.fit || {}, W = S.size.W, D = S.size.D, H = setH(S);
    function rg(o, std, lo, hi){ o = o || {}; return { auto:o.auto !== false, std:std, min:o.min != null ? o.min : lo, max:o.max != null ? o.max : hi }; }
    var out = { W:rg(f.W, W, r100(W - 300), r100(W + 600)), D:rg(f.D, D, r100(D - 200), r100(D + 700)), H:rg(f.H, H, r10(H - 80), r10(H + 120)), parts:{}, step:null };
    S.parts.forEach(function(q){ if (/^階段/.test(q.name || '') && !(q.at.y > 0)) out.step = Math.max(out.step || 0, (q.at.y || 0) + q.h); });   // 階段の 上（外柵の 底から）
    S.parts.forEach(function(q){
      var o = (f.parts || {})[q.key] || {};
      var ax = q.at.x <= 1 ? 'L' : q.at.x + q.w >= W - 1 ? 'R' : 'C', az = q.at.z <= 1 ? 'F' : q.at.z + q.d >= D - 1 ? 'B' : q.at.z + q.d / 2 > D / 2 ? 'B' : 'F';
      out.parts[q.key] = { w:o.w != null ? !!o.w : q.w >= W / 2, d:o.d != null ? !!o.d : q.d >= D / 2, h:o.h != null ? !!o.h : (!(q.at.y > 0) && q.h >= H - 40),
        ax:/^[LCR]$/.test(o.ax) ? o.ax : ax, az:/^[FCB]$/.test(o.az) ? o.az : az, min:clone(o.min || {}), max:clone(o.max || {}), rx:RX.test(o.rx) ? o.rx : '', rz:RZ.test(o.rz) ? o.rz : '' };
    var on = function(n){ return !!(f.rule && f.rule[n + 'On'] === true); }; out.rule = { step:on('step'), floor:on('floor'), stepOn:on('step'), floorOn:on('floor') };   // step／floor は 前の 既定（true）が SP の セットに 書き込まれて いる ので 見ない（stepOn／floorOn＝本人が 入れた もの）   // 全体の 決まり（v0.8.183）：奥行は 階段で 受ける・間口は 床で 受ける。v0.8.220 本人「決まりが 無ければ 動かさない」→ 入れた ときだけ（前は 既定 ON）
    });
    return out;
  }
  // 伸びない 部材の 動き方：外柵が 広がった 分の いくつを 動くか（左・前＝0、中心＝½、右・奥＝1）。GL より 上に のる ものは 上へ
  function fitMove(fit, size, q, at){
    var fl = fit.parts[q] || {}, F = { L:0, C:0.5, R:1, F:0, B:1 };
    return { fx:fl.w ? 0 : F[fl.ax] || 0, fz:fl.d ? 0 : F[fl.az] || 0, y:!fl.h && at.y > 0 };
  }
  // いまの 外柵の 寸法（st.fit[セットの id] = {W,D,H}。無ければ 図面の まま）
  function fitCur(fs, st){ var F = fs.fit, c = st.fit && st.fit[fs.id] || {}, o = { W:c.W > 0 ? c.W : F.W.std, D:c.D > 0 ? c.D : F.D.std, H:c.H > 0 ? c.H : F.H.std };
    return o; }
  // ── GL から 腰石の 上までの 高さ（敷地 site.glH）──
  // 腰石の 高さは 変えない。変わるのは 地面と 外柵の 相対位置だけ：埋まる 深さ＝腰石の 高さ − glH。
  // 階段の 高さ（上）＝腰石の 高さ − glH／2（階段の 上が GL と 腰石の 上の 真ん中）。
  // 例外：階段の 高さに 合わせて ある 削り（腰石横の 内側の R の 始まり など、天面から 見た 削りの 下の 端が 階段の 上と 同じ もの）も 階段に ついて いく
  function glOf(st){ var g = +((st.site || {}).glH); return g > 0 ? g : 0; }
  function glPlan(data, st, ff, p, ng, chg){
    var gh = glOf(st), v = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence];
    if (!gh || !v || !v.set || !ff) return null;
    // 地面（埋まる 深さ）は いまの GL、階段の 高さ・R の 始まりは［自動で 設計する］の ときの GL（site.glAuto。v0.8.40 本人「GL を 入力した 際は 地面が 動く のみ」）
    var gA = st.site && st.site.glAuto !== undefined ? +st.site.glAuto || 0 : gh;
    var H = ff.H, bury = r1(H - gh), step = r1(H - (gA > 0 ? gA : gh) / 2), step0 = null;
    var ks = Object.keys(v.parts || {}).filter(function(k){ return p[k]; }), hk = {}, stepS = null;
    if (bury < 0) ng.push('外柵が ' + r1(-bury) + ' mm 浮く（腰石 ' + H + ' ＜ GL から ' + gh + '）');
    ks.forEach(function(k){ var q = p[k]; if (!(gA > 0) || !/^階段/.test(q.name || '') || (q.offY || 0) > 0.5) return;
      var t0 = r1((q.offY || 0) + q.h); step0 = step0 == null ? t0 : Math.max(step0, t0); hk[k] = 1;
      var vs = v.parts[k] && v.parts[k].h, tS = vs > 0 ? r1((q.offY || 0) + vs) : t0; stepS = stepS == null ? tS : Math.max(stepS, tS);   // セットの 図面の 階段の 上（削りの 下の 端は ここに 合って いる）
      var nh = r1(step - (q.offY || 0));
      if (nh <= 0) { ng.push(q.name + 'の 高さが 0 以下（腰石 ' + H + '・GL から ' + gh + '）'); return; }
      if (Math.abs(nh - q.h) > 0.5) { chg.push(q.name + 'の 高さ ' + q.h + ' → ' + nh + '（上が GL と 腰石の 上の 真ん中）'); p[k] = Object.assign({}, q, { h:nh }); }
    });
    // 階段の 高さは 手で 入れて いても GL の きまりで 決める ので、削りの 下の 端は セットの 図面の 階段の 上（stepS）か いまの 上（step0）に 合う 所を 動かす
    //（前は いまの 上 だけを 見て いて、階段の 高さに 手の 数字が 入ると 合わず、R 面取りの 始まりが 動かなかった。v0.8.39）
    if (step0 != null && (Math.abs(step - step0) > 0.5 || (stepS != null && Math.abs(step - stepS) > 0.5))) ks.forEach(function(k){
      var q = p[k], def = q.shape; if (!def || !def.components) return;
      var nd = null;
      def.components.forEach(function(c, ci){ var vw = c.shape && c.shape.views, tc = vw && vw.top && vw.top.cuts; if (!tc) return;
        var bH = (vw.base && vw.base.H) || q.h, ky = q.h / bH;
        tc.forEach(function(ct, ti){ var yc = (q.offY || 0) + ct.y0 * ky; if (Math.abs(yc - step0) > 1 && !(stepS != null && Math.abs(yc - stepS) <= 1)) return; if (Math.abs(yc - step) <= 0.5) return;
          nd = nd || clone(def); nd.components[ci].shape.views.top.cuts[ti].y0 = r1((step - (q.offY || 0)) / ky); }); });
      if (nd) { p[k] = Object.assign({}, q, { shape:nd }); chg.push(q.name + 'の 削りの 下の 端を 階段の 上に 合わせる（' + (stepS != null ? stepS : step0) + ' → ' + step + '）'); }
    });
    return { hk:hk, glH:gh, H:H, bury:bury, step0:step0, step:step, stepGL:step0 != null ? r1(step - bury) : null, ideal:r1(gh / 2) };
  }
  // ── 角の R・段の 削りの 始まりの 高さ（v0.8.325・2026-12-26 本人「階段の 高さを 上げたら 腰石の R部分が 階段と ずれた。指示して 変更できる ように」）──
  // st.cutY[鍵] ＝ { 削りの 番号（部品.削り。例 '0.0'）:{ to:合わせる 石の 鍵, y:石の 下から mm, from:元の 始まり（図の 座標） } }。to の 石が あれば その 上に いつも 合う（無ければ y の 高さ）
  // 天面から 見た 削り（top.cuts）で、途中の 高さから 石の 上まで 削る もの だけ。1 つの 石に いくつ あっても 1 か所ずつ（v0.8.326）
  // 変えた 所は shape.__cut（[{ a:前, b:後, … }]＝図の 座標）に 残す（加工図面を 合わせる ため）。x0〜x1 は 左右（石の 真ん中が 0）、z0〜z1 は 前から
  function cutStarts(def, w, d, h){ var out = []; ((def && def.components) || []).forEach(function(c, ci){ var v = c.shape && c.shape.views, tc = v && v.top && v.top.cuts, bs = v && v.base; if (!tc || !tc.length || !v.front || !bs) return;
      var sv = BZ.scaleViews(v, w, d, h).top.cuts, ay = +(c.at && c.at.y) || 0; tc.forEach(function(ct, i){ if (ct.anc || !(ct.y0 > 1) || ct.y1 < bs.H - 1 || ct.y0 >= bs.H) return;
        var X = sv[i].pts.map(function(q){ return Math.max(-w / 2, Math.min(w / 2, q[0])); }), Z = sv[i].pts.map(function(q){ return Math.max(0, Math.min(d, q[1])); }), mn = function(L){ return Math.min.apply(null, L); }, mx = function(L){ return Math.max.apply(null, L); };
        out.push({ id:ci + '.' + i, ci:ci, i:i, from:ct.y0, y:r1(sv[i].y0 + ay), ay:ay, n:ct.pts.length, base:bs, x0:mn(X), x1:mx(X), z0:mn(Z), z1:mx(Z) }); }); }); return out; }
  function cutRule(st, p, boxes, ng){ Object.keys(st.cutY || {}).forEach(function(k){
      var C = st.cutY[k], q = p[k], b = boxes[k]; if (!C || !q || !b || !q.shape) return;
      var L = cutStarts(q.shape, q.w, q.d, q.h), nd = null, log = [];
      Object.keys(C).forEach(function(id){ var c = C[id], t = c && c.to && boxes[c.to], x = L.filter(function(o){ return o.id === id && Math.abs(o.from - c.from) < 1; })[0]; if (!x) return;
        var y = r1(t ? t.y1 - b.y0 : +c.y); if (!isFinite(y)) return;
        if (y < 5 || y > q.h - 5) { ng.push(q.name + 'の 削りの 始まり ' + y + ' が 石（高さ ' + q.h + '）の 外'); return; }
        if (Math.abs(x.y - y) <= 0.05) return;
        nd = nd || clone(q.shape); var vv = nd.components[x.ci].shape.views, ct = vv.top.cuts[x.i], lo = 0, hi = x.base.H, m;   // 伸び縮みの 後で y に なる 図の 高さ（二分法）
        for (var n = 0; n < 40; n++) { m = (lo + hi) / 2; ct.y0 = m; if (BZ.scaleViews(vv, q.w, q.d, q.h).top.cuts[x.i].y0 + x.ay < y) lo = m; else hi = m; }
        ct.y0 = Math.round(m * 100) / 100; log.push({ a:x.from, b:ct.y0, H:x.base.H, ya:x.y, yb:y, fx:[x.x0 / q.w + 0.5, x.x1 / q.w + 0.5], fz:[x.z0 / q.d, x.z1 / q.d] }); });
      if (!nd) return;
      // 同じ 高さから 始まる 削りが ぜんぶ 同じ 高さへ 動いた ときだけ 図の 線を 丸ごと 動かす（all）。1 か所だけの ときは その 場所の 線だけ
      log.forEach(function(g){ g.all = log.filter(function(o){ return o.a === g.a && o.b === g.b; }).length === L.filter(function(o){ return Math.abs(o.from - g.a) < 0.05; }).length; });
      nd.__cut = log; p[k] = Object.assign({}, q, { shape:nd }); }); }
  function fitFence(data, st, p, ng){
    var v = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence], fs = v && v.set; if (!fs || !fs.fit) return null;
    var F = fs.fit, c = fitCur(fs, st), dW = r1(c.W - F.W.std), dD = r1(c.D - F.D.std), dH = r1(c.H - F.H.std);
    var LB = { W:'間口', D:'奥行', H:'腰石の 高さ' }, FL = { w:'幅', d:'奥行', h:'高さ' };
    ['W', 'D', 'H'].forEach(function(k){ var R = F[k];
      if (c[k] < R.min) ng.push(v.label + '：' + LB[k] + ' ' + c[k] + ' は ' + R.min + ' から（' + r1(R.min - c[k]) + ' mm 足りない）');
      if (c[k] > R.max) ng.push(v.label + '：' + LB[k] + ' ' + c[k] + ' は ' + R.max + ' まで（' + r1(c[k] - R.max) + ' mm 長い）'); });
    var b0 = {}, b1 = {}, kana = [], floor = [];   // セットの 座標（左・前・下）での 箱：図面の まま／いま
    // v0.8.225（2026-12-10 本人「最大で 腰石前・横・後が 幅・奥行 とも +190、重なる 184」）：部材の 大きさの 範囲（最小・最大）が ある 外柵は
    // 石塔と 同じ 自動（towerSolve：範囲・接して いた 目地・敷地の 線・位置の 決まり・伸ばす 順番）で 大きさと 位置を 探す。rx／rz の 決まりが ある 外柵は 前の まま
    var PK = Object.keys(v.parts || {}), mmR = function(fl, f){ return !!((fl.min && +fl.min[f] > 0) || (fl.max && +fl.max[f] > 0)); };
    if (!NR && (dW || dD) && PK.some(function(k){ var fl = F.parts[k]; return fl && (mmR(fl, 'w') || mmR(fl, 'd')); }) && !PK.some(function(k){ var fl = F.parts[k]; return fl && (fl.rx || fl.rz); })) {
      var SB = {}, SR = {}, SK = [], SS = { x:F.W.std, z:F.D.std }, RP = {};
      PK.forEach(function(k){ var q = p[k], o = v.parts[k]; if (!q || !q.setAt) return; var a = q.setAt;
        SB[k] = { x0:a.x, x1:a.x + o.w, y0:a.y || 0, y1:(a.y || 0) + o.h, z0:a.z, z1:a.z + o.d }; SK.push(k);
        if (SB[k].y0 <= 1 && !kanaQ(q) && !kiseiQ(q) && (SB[k].x0 <= 1 || SB[k].x1 >= SS.x - 1 || SB[k].z0 <= 1 || SB[k].z1 >= SS.z - 1)) SR[k] = 1;
        var fl = F.parts[k]; if (fl) RP[k] = { min:{ w:mmR({ min:fl.min }, 'w') ? +fl.min.w || 0 : 0, d:mmR({ min:fl.min }, 'd') ? +fl.min.d || 0 : 0 }, max:{ w:fl.max && +fl.max.w > 0 ? +fl.max.w : 0, d:fl.max && +fl.max.d > 0 ? +fl.max.d : 0 } }; });
      // 解くのは 外の 輪（敷地に 接する 地面の 石）だけ。中の 石（カロート・敷石・塔婆柱・金具）は 大きさを 変えず、向きごとに 接して いる 石の 面に ついて 動く（接して いなければ 真ん中）
      var RK = SK.filter(function(k){ var fl = F.parts[k]; return SR[k] || (fl && (mmR(fl, 'w') || mmR(fl, 'd')) && !kanaQ(p[k])); }), chg2 = [], so = RK.length ? towerSolve(v, { range:{ parts:RP, order:(fs.range && fs.range.order) || {} }, cons:fs.cons || [] }, SB, RK, SR, SS, { W:c.W, D:c.D }, p, chg2) : null;
      if (so && so.left >= 0.5) ng.push(v.label + '：範囲・目地・設置寸法の 線を 全部は 守れない（' + so.left + ' mm。部材の 範囲を 見直す）');
      RK.forEach(function(k){ var q = p[k], x0 = (q.offX || 0) + c.W / 2, z0 = c.D / 2 - (q.offZ || 0) - q.d, y = q.setAt.y || 0; b0[k] = SB[k]; b1[k] = { x0:x0, x1:x0 + q.w, y0:y, y1:y + q.h, z0:z0, z1:z0 + q.d }; });
      var DL = { x:dW, z:dD }, ovA = function(A, B, X){ return Math.min(A[X + '1'], B[X + '1']) - Math.max(A[X + '0'], B[X + '0']); };
      var rest = SK.filter(function(k){ return RK.indexOf(k) < 0; }).sort(function(a, b){ return SB[a].y0 - SB[b].y0; });
      rest.forEach(function(k){ var B = SB[k], q = p[k], n = {}, fl = /^敷石/.test(q.name || ''), w = q.w;   // 敷石（中の 床）は 両側の 石に 合わせて 幅が 変わる
        ['x', 'z'].forEach(function(X){ var O = X === 'x' ? 'z' : 'x', lo = null, hi = null;
          [RK, Object.keys(b1)].forEach(function(L){ if (lo || hi) return;   // 外の 輪の 石を 先に 見る
            L.forEach(function(s){ var S0 = b0[s]; if (!S0 || ovA(B, S0, O) <= 1 || ovA(B, S0, 'y') <= -0.5) return;
              var gl = B[X + '0'] - S0[X + '1'], gh = S0[X + '0'] - B[X + '1'];
              if (gl >= -0.5 && gl <= 30 && (!lo || gl < lo.g)) lo = { g:gl, d:b1[s][X + '1'] - S0[X + '1'] };
              if (gh >= -0.5 && gh <= 30 && (!hi || gh < hi.g)) hi = { g:gh, d:b1[s][X + '0'] - S0[X + '0'] }; }); });
          if (fl && X === 'x') { var L2 = null, H2 = null; Object.keys(b1).forEach(function(s){ var S0 = b0[s]; if (!S0 || ovA(B, S0, 'z') <= 1 || ovA(B, S0, 'y') <= -0.5) return; var gl = B.x0 - S0.x1, gh = S0.x0 - B.x1;
              if (gl >= -0.5 && gl <= 30 && (!L2 || gl < L2.g)) L2 = { g:gl, d:b1[s].x1 - S0.x1 }; if (gh >= -0.5 && gh <= 30 && (!H2 || gh < H2.g)) H2 = { g:gh, d:b1[s].x0 - S0.x0 }; });
            if (L2 && H2 && q.w + H2.d - L2.d >= 1) { n.x = L2.d; w = r1(q.w + H2.d - L2.d); return; } }
          if (!lo && !hi) Object.keys(b1).forEach(function(s){ var S0 = b0[s]; if (lo || Math.abs(B.y0 - S0.y1) > 1 || ovA(B, S0, 'x') <= 1 || ovA(B, S0, 'z') <= 1) return; lo = { d:b1[s][X + '0'] - S0[X + '0'] + ((b1[s][X + '1'] - b1[s][X + '0']) - (S0[X + '1'] - S0[X + '0'])) / 2 }; });   // 載って いる 石の 真ん中に ついて 行く
          n[X] = lo ? lo.d : hi ? hi.d : DL[X] / 2; });
        var x0 = B.x0 + n.x, z0 = B.z0 + n.z;
        p[k] = Object.assign({}, q, { w:w, offX:r1(x0 - c.W / 2), offZ:r1(c.D / 2 - (z0 + q.d)) });
        b0[k] = B; b1[k] = { x0:x0, x1:x0 + w, y0:B.y0, y1:B.y0 + q.h, z0:z0, z1:z0 + q.d }; });
      if (dH) SK.forEach(function(k){ var q = p[k], fl = F.parts[k] || {}, y = q.setAt.y || 0, h = q.h;
        if (fl.h || mmR(fl, 'h')) h = r1(h + dH); else if (y > 0) y += dH; p[k] = Object.assign({}, q, { h:h, offY:r1(y) }); b1[k].y0 = y; b1[k].y1 = y + h; });
      var hp = []; function ov2(A, B){ return { x:Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), y:Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0), z:Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0) }; }
      for (var i2 = 0; i2 < SK.length; i2++) for (var j2 = i2 + 1; j2 < SK.length; j2++) { var u1 = ov2(b1[SK[i2]], b1[SK[j2]]); if (!(u1.x > 0.5 && u1.y > 0.5 && u1.z > 0.5)) continue; var u0 = ov2(b0[SK[i2]], b0[SK[j2]]); if (u0.x > 0.5 && u0.y > 0.5 && u0.z > 0.5) continue; hp.push([SK[i2], SK[j2]]); }
      PK.forEach(function(k){ var q = p[k], fl = F.parts[k]; if (!q || !fl) return;
        ['w', 'd', 'h'].forEach(function(f){ if (fl.max && +fl.max[f] > 0 && q[f] > +fl.max[f] + 0.5) ng.push(q.name + '：' + FL[f] + ' ' + q[f] + ' は ' + fl.max[f] + ' まで（' + r1(q[f] - fl.max[f]) + ' mm 長い）');
          if (fl.min && +fl.min[f] > 0 && q[f] < +fl.min[f] - 0.5) ng.push(q.name + '：' + FL[f] + ' ' + q[f] + ' は ' + fl.min[f] + ' から（' + r1(fl.min[f] - q[f]) + ' mm 足りない）'); }); });
      return { id:fs.id, W:c.W, D:c.D, H:c.H, dW:dW, dD:dD, dH:dH, hitP:hp, solve:true };
    }
    // ── 奥行の 増減は 階段（前の 石）で 受ける（2026-12-04 本人「1B」。例 1705 → 1805 なら 階段が ＋100）──
    // 地面に 置く 前の 階段が ある 外柵だけ：階段の 奥行が 伸び、階段を またぐ 石（腰石横）も 同じ だけ 伸び、階段より 後ろの 石は 後ろへ 動く。中（石塔設置枠）の 奥行は 変わらない
    var stepBack = null, NR = !!st.noRule, RL = NR ? { step:true, floor:true } : F.rule || { step:false, floor:false }, GROW = { x:0, z:0 };   // NR＝前の 自動（自動の 中身を 調べる とき）
    // v0.8.220（2026-12-10 本人「決まり事 無しで 試すで 動いて しまう」）：決まり（rx／rz・幅／奥行の 最小・最大）が 無い 石は 伸びず、外柵の 真ん中に ついて 動く（外柵は 標準の まま 真ん中）。伸びる 石が 無い 向きは ✕
    function hasR(fl, A){ var f = A === 'x' ? 'w' : 'd'; return !!((A === 'x' ? fl.rx : fl.rz) || (fl.min && +fl.min[f] > 0) || (fl.max && +fl.max[f] > 0)); }   // 前の ☑ w／d・ax／az は 既定が セットに 書き込まれて いる ので 決まりと 見ない
    function noR(fl, A){ return !NR && !hasR(fl || {}, A); }   // NR＝部材ごとの 決まりを 見ない（自動の 中身を 調べる とき）
    if (RL.step !== false) Object.keys(v.parts || {}).forEach(function(k){ var q = p[k], o = v.parts[k]; if (!q || !q.setAt || !/^階段/.test(q.name || '') || (q.setAt.y || 0) > 0.5 || q.setAt.z > 1) return;
      stepBack = Math.max(stepBack == null ? 0 : stepBack, q.setAt.z + o.d); });
    function zStep(k, a, o){ var z0 = a.z, z1 = a.z + o.d;
      if (/^階段/.test(p[k].name || '') && z0 <= 1) return { z:0, d:dD };
      if (z0 < stepBack - 1 && z1 > stepBack + 1) return { z:0, d:dD };
      if (z0 >= stepBack - 1) return { z:dD, d:0 };
      return { z:0, d:0 }; }
    function place(k, x, w){ var q = p[k], o = v.parts[k], fl = F.parts[k] || {}, a = q.setAt, y = a.y, z = a.z, d = q.d, h = q.h;
      var mv = fitMove(F, fs.size, k, { x:a.x, y:a.y, z:a.z, w:q.w, d:q.d });
      if (fl.rz && !NR) { if (fl.rz === 'G') d += dD; else z += dD * RF[fl.rz]; }   // 決まり（v0.8.182）
      else if (stepBack != null) { var zs = zStep(k, a, o); z += zs.z; d += zs.d; }
      else if (noR(fl, 'z')) z += dD / 2;   // 決まり なし：伸びず 真ん中に（v0.8.220）
      else if (fl.d || (!NR && ((fl.min && +fl.min.d > 0) || (fl.max && +fl.max.d > 0)))) d += dD; else z += dD * mv.fz;
      if (d - q.d > 0.5 || d - q.d < -0.5) GROW.z = 1;
      if (fl.h) h += dH; else if (mv.y) y += dH;
      if (dW || dD || dH) p[k] = Object.assign({}, q, { w:r1(w), d:r1(d), h:r1(h), offX:r1(x - c.W / 2), offY:r1(y), offZ:r1(c.D / 2 - (z + d)) });
      b1[k] = { x0:x, x1:x + w, y0:y, y1:y + h, z0:z, z1:z + d }; }
    Object.keys(v.parts || {}).forEach(function(k){
      var q = p[k], o = v.parts[k]; if (!q || !q.setAt) return;
      if (kanaQ(q)) { kana.push(k); return; }   // 金具は 石を 動かした あとに 付く 石に ついて 動かす（v0.8.102）
      var fl = F.parts[k] || {}, a = q.setAt, x = a.x, w = q.w;
      b0[k] = { x0:a.x, x1:a.x + o.w, y0:a.y, y1:a.y + o.h, z0:a.z, z1:a.z + o.d };
      if (/^敷石/.test(q.name || '') && (!fl.rx || NR) && RL.floor !== false) { floor.push(k); return; }   // 中の 床（敷石）は 両隣の 石が 決まって から
      var mv = fitMove(F, fs.size, k, { x:a.x, y:a.y, z:a.z, w:q.w, d:q.d });
      if (fl.rx && !NR) { if (fl.rx === 'G') w += dW; else x += dW * RF[fl.rx]; }   // 決まり（v0.8.182）
      else if (noR(fl, 'x')) x += dW / 2;   // 決まり なし：伸びず 真ん中に（v0.8.220）
      else if (fl.w || (!NR && ((fl.min && +fl.min.w > 0) || (fl.max && +fl.max.w > 0)))) w += dW; else x += dW * mv.fx;
      if (w - q.w > 0.5 || w - q.w < -0.5) GROW.x = 1;
      place(k, x, w);
    });
    // ── 間口の 増減は 外柵の 中の 床で 受ける（2026-12-04 本人。砂利の 外柵は 砂利、敷石の 外柵は 敷石が 広がる）──
    // 敷石の 左右の 端は、となりの 石（20 mm 以内・奥行が 重なる）の 面と 同じ だけ 動く。となりが 無い 端は 左の 半分＝動かない、右の 半分＝間口の 増減 ぶん
    floor.forEach(function(k){ var q = p[k], a = q.setAt, B = b0[k], m = [null, null];
      Object.keys(b1).forEach(function(s){ var S0 = b0[s], S1 = b1[s]; if (!S0 || ovl(B, S0, 'z') <= 1) return;
        var gl = B.x0 - S0.x1, gr = S0.x0 - B.x1;
        if (gl >= -0.5 && gl <= 20 && (m[0] == null || gl < m[0].g)) m[0] = { g:gl, d:S1.x1 - S0.x1 };
        if (gr >= -0.5 && gr <= 20 && (m[1] == null || gr < m[1].g)) m[1] = { g:gr, d:S1.x0 - S0.x0 }; });
      var m0 = m[0] ? m[0].d : (B.x0 < fs.size.W / 2 ? 0 : dW), m1 = m[1] ? m[1].d : (B.x1 > fs.size.W / 2 ? dW : 0);
      if (Math.abs(m1 - m0) > 0.5) GROW.x = 1; place(k, a.x + m0, q.w + m1 - m0); });
    if (!NR) { if (Math.abs(dW) > 0.5 && !GROW.x) ng.push(v.label + '：間口 ' + (dW > 0 ? '+' : '') + dW + ' mm 合わない（伸びる 決まりの 石が ない。決まりを 入れる）');
      if (Math.abs(dD) > 0.5 && !GROW.z) ng.push(v.label + '：奥行 ' + (dD > 0 ? '+' : '') + dD + ' mm 合わない（伸びる 決まりの 石が ない。決まりを 入れる）'); }
    // 階段の 奥行に 最小（2026-12-04 本人 150）。下回れば ✕
    var smin = jointOf(st).stepMin;
    if (stepBack != null) Object.keys(v.parts || {}).forEach(function(k){ var q = p[k]; if (!q || !/^階段/.test(q.name || '') || !b1[k] || b1[k].z0 > 1) return;
      if (q.d < smin - 0.5) ng.push(q.name + '：奥行 ' + r1(q.d) + ' は ' + smin + ' から（' + r1(smin - q.d) + ' mm 足りない）'); });
    // ── 金具（2026-11-24 本人「設置寸法を 変えると L 字金具が ずれて エラー」）──
    // 前は 金具も 石と 同じに 自分の 位置で 動き方（左・中・右）を 決めて いた ので、角の 金具は「中」で 動かず、外へ 動く 腰石横から 離れた。
    // いまは 向き（左右・前後・高さ）ごとに、その 向きで 接して いる 石（図面の ままの 箱で 20 mm 以内）の 面と 同じ だけ 動く。
    // 接する 石が 無い 向きは、ほかの 向きで 付いて いる 石の 動きに ならう（それも 無ければ 前の 動き方）
    var AX = [['x', 'w', 'fx'], ['y', 'h', 'y'], ['z', 'd', 'fz']], b0k = {};
    function ovl(A, B, X){ return Math.min(A[X + '1'], B[X + '1']) - Math.max(A[X + '0'], B[X + '0']); }
    kana.forEach(function(k){
      var q = p[k], o = v.parts[k], a = q.setAt, B = { x0:a.x, x1:a.x + o.w, y0:a.y, y1:a.y + o.h, z0:a.z, z1:a.z + o.d }, dl = {}, any = null;
      AX.forEach(function(e){ var X = e[0], best = null;
        Object.keys(b0).forEach(function(s){ var S0 = b0[s], S1 = b1[s];
          if (!AX.every(function(e2){ return e2[0] === X || ovl(B, S0, e2[0]) > -0.5; })) return;
          [[X + '1', X + '0'], [X + '0', X + '1']].forEach(function(f){   // 石の 面 f[0] に 金具の 面 f[1] が 向かい合う
            var gap = f[0].charAt(1) === '1' ? B[f[1]] - S0[f[0]] : S0[f[0]] - B[f[1]];
            if (gap < -0.5 || gap > 20) return; if (!best || gap < best.gap) best = { gap:gap, s:s, d:S1[f[0]] - S0[f[0]] }; }); });
        if (best) { dl[X] = best.d; if (!any) any = best.s; } });
      var mv = fitMove(F, fs.size, k, { x:a.x, y:a.y, z:a.z, w:o.w, d:o.d }), x = a.x, y = a.y, z = a.z;
      if (dl.x != null) x += dl.x; else if (any) x += b1[any].x0 - b0[any].x0 + ((b1[any].x1 - b1[any].x0) - (b0[any].x1 - b0[any].x0)) * ((x - b0[any].x0) / Math.max(1, b0[any].x1 - b0[any].x0)); else x += dW * mv.fx;
      if (dl.z != null) z += dl.z; else if (any) z += b1[any].z0 - b0[any].z0 + ((b1[any].z1 - b1[any].z0) - (b0[any].z1 - b0[any].z0)) * ((z - b0[any].z0) / Math.max(1, b0[any].z1 - b0[any].z0)); else z += dD * mv.fz;
      if (dl.y != null) y += dl.y; else if (any) y += b1[any].y0 - b0[any].y0; else if (mv.y) y += dH;
      if (dW || dD || dH) p[k] = Object.assign({}, q, { offX:r1(x - c.W / 2), offY:r1(y), offZ:r1(c.D / 2 - (z + q.d)) });
      b1[k] = { x0:x, x1:x + q.w, y0:y, y1:y + q.h, z0:z, z1:z + q.d }; b0k[k] = B;
    });
    Object.keys(b0k).forEach(function(k){ b0[k] = b0k[k]; });
    // 外柵が 狭く なって 部材 どうしが 新しく ぶつかる（図面では ぶつからない）＝✕ と 何 mm（カロートと 腰石 など。位置を 調整する）
    var ks = Object.keys(b1), hitP = [];
    function ov(A, B){ return { x:Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), y:Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0), z:Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0) }; }
    if (dW || dD || dH) for (var i = 0; i < ks.length; i++) for (var j = i + 1; j < ks.length; j++) {
      var o1 = ov(b1[ks[i]], b1[ks[j]]); if (!(o1.x > 0.5 && o1.y > 0.5 && o1.z > 0.5)) continue;
      var o0 = ov(b0[ks[i]], b0[ks[j]]); if (o0.x > 0.5 && o0.y > 0.5 && o0.z > 0.5) continue;
      hitP.push([ks[i], ks[j]]);
    }
    Object.keys(v.parts || {}).forEach(function(k){ var q = p[k], fl = F.parts[k]; if (!q || !fl) return;
      ['w', 'd', 'h'].forEach(function(f){
        if (fl.max[f] != null && q[f] > fl.max[f]) ng.push(q.name + '：' + FL[f] + ' ' + q[f] + ' は ' + fl.max[f] + ' まで（' + r1(q[f] - fl.max[f]) + ' mm 長い）');
        if (fl.min[f] != null && q[f] < fl.min[f]) ng.push(q.name + '：' + FL[f] + ' ' + q[f] + ' は ' + fl.min[f] + ' から（' + r1(fl.min[f] - q[f]) + ' mm 足りない）');
      }); });
    return { id:fs.id, W:c.W, D:c.D, H:c.H, dW:dW, dD:dD, dH:dH, hitP:hitP };
  }

  // ── 外柵の ない 石塔の セットを 敷地に 合わせる（v0.8.148 本人「自動計算は 敷地と 接して いる 部材を 対象に。ここでは 芝台」）──
  // st.tfit[セットの id] = { W, D }（［▶ 自動で 設計する］が 入れる）。セットの 図面の 座標（左・前・下）で 決める：
  //  ① 敷地に 接する 石＝地面に 置く 石で、セットの 外の 輪郭（左・右・前・後）に 接する もの（芝台前・横・後、拝石）
  //  ② 接する 石は 向き（左右・前後）ごとに：両側が 輪郭か 接する 石に つながる＝輪郭の 中で 並ぶ 石。真ん中を またげば 伸ばす（芝台前・後の 幅、芝台横の 奥行）、
  //     またがなければ その 側に ついて 動く（右の 芝台横・芝台後）。片側だけ つながる＝その 側に ついて 動く、どちらも なし＝真ん中に ついて 動く（拝石の 左右）
  //  ③ 接しない 石（中台・上台・竿・水鉢・香炉 …）は 大きさを 変えない。触れ合う もの どうしを ひと まとまりに し、下で 支える 接する 石が 1 つなら その 石に、
  //     いくつも なら 真ん中に ついて 動く（香炉は 拝石に、中台・水鉢 などは 真ん中に）
  // 外柵の セットの 前の 階段（地面・前の 端）の 後ろの 面（セットの 座標）。無ければ null
  function stepOf(f){ var sb = null; Object.keys(f && f.parts || {}).forEach(function(k){ var q = f.parts[k], a = q.setAt; if (!a || !/^階段/.test(q.name || '') || (a.y || 0) > 0.5 || a.z > 1) return; sb = Math.max(sb == null ? 0 : sb, a.z + q.d); }); return sb; }
  // 石塔の セットの 地面に 置く 石（金具 以外）の 外形（セットの 座標）。{ x0, z0, W, D }
  function towerExt(v, p){ var X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
    Object.keys(v && v.parts || {}).forEach(function(k){ var q = (p && p[k]) || v.parts[k], o = q, a = q && q.setAt; if (!a || (a.y || 0) > 1 || kanaQ(q) || kiseiQ(q)) return;   // 大きさは 今の 石（差し替え）・既製品（香炉皿など）は 外す（点検 3・5）
      X0 = Math.min(X0, a.x); X1 = Math.max(X1, a.x + o.w); Z0 = Math.min(Z0, a.z); Z1 = Math.max(Z1, a.z + o.d); });
    return X1 > X0 && Z1 > Z0 ? { x0:X0, z0:Z0, W:r1(X1 - X0), D:r1(Z1 - Z0) } : null; }
  // 差し替えた 形も 入れた 石塔の 外形（自動設計・設置寸法の 標準。点検 3）
  function towerExtSt(v, st){ if (!v || !v.parts) return null; var p = {}; Object.keys(v.parts).forEach(function(k){ p[k] = Object.assign({}, v.parts[k]); }); swapEarly(st || {}, p); return towerExt(v, p); }
  // ── 条件で 自動設計（v0.8.210・2026-12-09 本人「ある程度 条件は 入れられた ので 自動設計を 詰めたい。伸ばす 順序を 無効化して 今 ある 条件で 自動で 設計」）──
  //   石塔の セットが ts.range.strict（大きさの 範囲を 入れた）の とき。変数＝各 石の 左右・前後の 面（中心が 原点・+z が 前）。
  //   守る：大きさの 範囲（空欄＝標準・両方 空欄＝不変・金具／既製品は 不変）、位置の 決まり（ts.cons・左右の 組も）、標準で 敷地の 線に 接して いた 面は 新しい 線に、
  //   標準で 接して いた（目地 0〜30）石どうしの 間は そのまま。なるべく：1 つの 石に 載る 石は その 石との 中心の ずれを 保つ。
  //   解き方：標準の 形を 新しい 敷地へ 比例で 広げて から、条件を 少しずつ 満たす 方へ 直す（平均して 動かす ので 左右は 対に なる）。守れない 条件は ✕（consCheck・rngCheck）
  function towerSolve(v, ts, B, ks, ring, S, c, p, chg){
    var Wn = c.W, Dn = c.D, V = {}, V0 = {}, K = [], CS = [], RNG = (ts.range && ts.range.parts) || {};
    ks.forEach(function(k){ var b = B[k]; V0[k] = { x0:b.x0 - S.x / 2, x1:b.x1 - S.x / 2, z0:S.z / 2 - b.z1, z1:S.z / 2 - b.z0, y0:b.y0, y1:b.y1 };
      V[k] = { x0:V0[k].x0 * Wn / S.x, x1:V0[k].x1 * Wn / S.x, z0:V0[k].z0 * Dn / S.z, z1:V0[k].z1 * Dn / S.z }; K.push(k); });
    function add(t, terms, cst, w){ CS.push({ t:t, a:terms, c:cst, w:w || 1 }); }
    function ovl(a, b, X){ return Math.min(a[X + '1'], b[X + '1']) - Math.max(a[X + '0'], b[X + '0']); }
    var EDGE = { x0:-Wn / 2, x1:Wn / 2, z0:-Dn / 2, z1:Dn / 2 }, EDGE0 = { x0:-S.x / 2, x1:S.x / 2, z0:-S.z / 2, z1:S.z / 2 };
    var MK0 = function(k){ var m = /^(.*)_([LR])$/.exec(k || ''); return m ? m[1] + '_' + (m[2] === 'L' ? 'R' : 'L') : k; };   // 左右の 組は 片方だけ 範囲が あれば 両方に（v0.8.211：表は 1 行で 左の 値を 見せて いた）
    K.forEach(function(k){ var q = p[k], o = RNG[k] || RNG[MK0(k)] || {}, fixd = kanaQ(q) || kiseiQ(q);
      [['x', 'w'], ['z', 'd']].forEach(function(e){ var A = e[0], f = e[1], std = V0[k][A + '1'] - V0[k][A + '0'], lo = o.min && +o.min[f] > 0 ? +o.min[f] : null, hi = o.max && +o.max[f] > 0 ? +o.max[f] : null;
        if (fixd || o.fix) { lo = hi = std; } else { if (lo == null) lo = Math.min(std, hi != null ? hi : std); if (hi == null) hi = Math.max(std, lo); }
        if (Math.abs(hi - lo) < 0.5) add('eq', [[k, A + '1', 1], [k, A + '0', -1]], lo, 1);
        else { add('ge', [[k, A + '1', 1], [k, A + '0', -1]], lo, 1); add('ge', [[k, A + '1', -1], [k, A + '0', 1]], -hi, 1); } });
      if (ring[k]) ['x0', 'x1', 'z0', 'z1'].forEach(function(F){ if (Math.abs(V0[k][F] - EDGE0[F]) <= 1) add('eq', [[k, F, 1]], EDGE[F], 1); }); });
    // 接して いた 石どうし（横・前後。高さも 重なる）の 間は 保つ
    K.forEach(function(i){ K.forEach(function(j){ if (i >= j) return; var a = V0[i], b = V0[j];
      ['x', 'z'].forEach(function(A){ var O = A === 'x' ? 'z' : 'x'; if (ovl(a, b, O) <= 1 || ovl(a, b, 'y') <= 1) return;
        var g1 = b[A + '0'] - a[A + '1'], g2 = a[A + '0'] - b[A + '1'];
        if (g1 >= -1 && g1 <= 30) add('eq', [[j, A + '0', 1], [i, A + '1', -1]], g1, 1);
        else if (g2 >= -1 && g2 <= 30) add('eq', [[i, A + '0', 1], [j, A + '1', -1]], g2, 1); }); }); });
    // 1 つの 石に 載る 石は その 石との 中心の ずれを 保つ（弱い）
    K.forEach(function(k){ var a = V0[k]; if (a.y0 <= 1) return; var sup = K.filter(function(j){ var b = V0[j]; return j !== k && Math.abs(a.y0 - b.y1) <= 1 && ovl(a, b, 'x') > 1 && ovl(a, b, 'z') > 1; }); if (sup.length !== 1) return; var s0 = V0[sup[0]];
      ['x', 'z'].forEach(function(A){ add('eq', [[k, A + '0', 0.5], [k, A + '1', 0.5], [sup[0], A + '0', -0.5], [sup[0], A + '1', -0.5]], (a[A + '0'] + a[A + '1'] - s0[A + '0'] - s0[A + '1']) / 2, 0.05); }); });
    // 位置の 決まり（kumitate.html の csEval と 同じ 向き）
    var CF = { F:'z1', B:'z0', L:'x0', R:'x1' }, CD = { F:1, B:-1, R:1, L:-1 }, MK = function(k){ var m = /^(.*)_([LR])$/.exec(k || ''); return m ? m[1] + '_' + (m[2] === 'L' ? 'R' : 'L') : k; }, SW = function(x){ return { L:'R', R:'L' }[x] || x; };
    var CL = []; (ts.cons || []).forEach(function(c0){ CL.push(c0); if (c0.lr) { var m = JSON.parse(JSON.stringify(c0)); m.a.k = MK(m.a.k); m.a.f = SW(m.a.f); if (m.b.site) m.b.site = SW(m.b.site); else { m.b.k = MK(m.b.k); m.b.f = SW(m.b.f); } m.dir = SW(m.dir); if (m.a.k !== c0.a.k || (m.b.k && m.b.k !== c0.b.k)) CL.push(m); } });
    CL.forEach(function(r){ if (!r.a || !V[r.a.k] || !CF[r.a.f] || r.op === 'size') return; var fa = CF[r.a.f], A = fa[0], terms = [[r.a.k, fa, 1]], cb = 0, cb0 = 0, mm = +r.mm || 0;
      if (r.b.site) { var fs = CF[r.b.site]; if (!fs || fs[0] !== A) return; cb = EDGE[fs]; cb0 = EDGE0[fs]; } else { var fb = CF[r.b.f]; if (!V[r.b.k] || !fb || fb[0] !== A) return; terms.push([r.b.k, fb, -1]); cb0 = V0[r.b.k][fb]; }
      if (r.op === 'eq') { var sg = V0[r.a.k][fa] - cb0 >= -0.5 ? 1 : -1; add('eq', terms.map(function(t){ return [t[0], t[1], t[2] * sg]; }), mm + sg * cb, 1); return; }
      var d = CD[r.dir]; if (!d || CSA(r.dir) !== A) return; var sgn = r.op === 'le' ? -1 : 1;   // (a − b)·d ≥ mm ／ ≤ mm
      add('ge', terms.map(function(t){ return [t[0], t[1], t[2] * d * sgn]; }), sgn * mm + d * sgn * cb, 1); });
    function CSA(dir){ return dir === 'F' || dir === 'B' ? 'z' : 'x'; }
    // 少しずつ 直す（Gauss-Seidel：条件を 順に 満たす 方へ 動かす。行き・帰りを 交互に、左右の 組と 真ん中の 石は 毎回 左右を そろえる）
    var PR = [], MID = [], out0 = 0;
    K.forEach(function(k){ var m = /^(.*)_L$/.exec(k); if (m && V[m[1] + '_R']) { var R0 = V0[m[1] + '_R'], L0 = V0[k]; if (Math.abs(L0.x0 + R0.x1) < 1 && Math.abs(L0.x1 + R0.x0) < 1) PR.push([k, m[1] + '_R']); }
      else if (!/_[LR]$/.test(k) && Math.abs(V0[k].x0 + V0[k].x1) < 1) MID.push(k); });
    function sym(){ PR.forEach(function(q){ var L = V[q[0]], R = V[q[1]], a = (L.x0 - R.x1) / 2, b = (L.x1 - R.x0) / 2, z0 = (L.z0 + R.z0) / 2, z1 = (L.z1 + R.z1) / 2; L.x0 = a; R.x1 = -a; L.x1 = b; R.x0 = -b; L.z0 = R.z0 = z0; L.z1 = R.z1 = z1; });
      MID.forEach(function(k){ var h = (V[k].x1 - V[k].x0) / 2; V[k].x0 = -h; V[k].x1 = h; }); }
    // 伸ばす 順番（v0.8.213 本人「順番を 復活。部材の 名前を 登録。決まりで エラーが 出たら 次の 部材」）：
    // 段 s までの 石だけ 動かせる。s より 前の 段は 範囲の 端へ 引く（弱い）、s の 段は 残りを 受ける、s より 後ろは 標準の まま（守る）。
    // 守れない（範囲の 端・位置の 決まり）ときは 次の 段へ。幅（x）と 奥行（z）は 条件が 別なので 別々に 進める
    var VS = JSON.parse(JSON.stringify(V)), ORD = (ts.range && ts.range.order) || {}, GR = {}, dlA = { x:Wn - S.x, z:Dn - S.z };
    ['x', 'z'].forEach(function(A){ var O = ORD[A] || {}, used = {}, G = [], f = A === 'x' ? 'w' : 'd'; if (O.mode === 'off') { GR[A] = []; return; }
      var can = function(k){ var q = p[k], o = RNG[k] || RNG[MK0(k)] || {}; if (!V0[k] || kanaQ(q) || kiseiQ(q) || o.fix) return false; return !!((o.min && +o.min[f] > 0) || (o.max && +o.max[f] > 0)); };
      (O.g || []).forEach(function(L){ var M = L.filter(function(k){ return K.indexOf(k) >= 0 && !used[k] && can(k); }); M.forEach(function(k){ used[k] = 1; }); if (M.length) G.push(M); });
      K.forEach(function(k){ if (used[k] || !can(k)) return; var bk = k.replace(/_[LR]$/, ''), hit = G.filter(function(L){ return L.some(function(j){ return j.replace(/_[LR]$/, '') === bk; }); })[0]; used[k] = 1; if (hit) hit.push(k); else G.push([k]); });
      GR[A] = G;
      if (G.length > 1) K.forEach(function(k){ VS[k][A + '0'] = V0[k][A + '0']; VS[k][A + '1'] = V0[k][A + '1']; }); });   // 順番の ある 向きは 標準の 位置から 動かし 始める（比率で 全部を 伸ばさない）
    function stageCS(A, st0){ var G = GR[A], f = A === 'x' ? 'w' : 'd', X = []; if (G.length < 2) return X;
      G.forEach(function(L, i){ L.forEach(function(k){ var std = V0[k][A + '1'] - V0[k][A + '0'], T = [[k, A + '1', 1], [k, A + '0', -1]];
        if (i > st0) X.push({ t:'eq', a:T, c:std, w:1 });   // まだ 番で ない：標準の まま
        else if (i > 0 && st0 > 0) X.push({ t:'eq', a:T, c:std, w:0.2 * i / st0 }); }); });   // 番の 来た 石：後ろの 番ほど 標準へ 強く 引く（前の 番が 先に 端まで 動く）
      return X; }
    var worst = 0, wA = { x:0, z:0 };
    function solve(sx, sz){ Object.keys(VS).forEach(function(k){ V[k] = Object.assign({}, VS[k]); }); sym();
      var ALL = CS.concat(stageCS('x', sx), stageCS('z', sz)), HARD = ALL.filter(function(C){ return C.w >= 1; });
      for (var it = 0; it < 6000; it++) { worst = 0; var ph = it < 1500 ? ALL : HARD, L2 = it % 2 ? ph.slice().reverse() : ph;   // 1500 回 まで 弱い 条件も、あとは 守る 条件だけ
        L2.forEach(function(C){ var r = -C.c, n2 = 0; C.a.forEach(function(t){ r += t[2] * V[t[0]][t[1]]; n2 += t[2] * t[2]; }); if (C.t === 'ge' && r >= 0) return; if (!n2 || Math.abs(r) < 0.001) return; if (C.w >= 1) worst = Math.max(worst, Math.abs(r));
          C.a.forEach(function(t){ V[t[0]][t[1]] -= C.w * r * t[2] / n2; }); });
        sym(); if (worst < 0.05 && it > 1500) break; }
      wA = { x:0, z:0 }; HARD.forEach(function(C){ var r = -C.c; C.a.forEach(function(t){ r += t[2] * V[t[0]][t[1]]; }); if (C.t === 'ge' && r >= 0) return; var A = C.a[0][1][0]; wA[A] = Math.max(wA[A], Math.abs(r)); }); }
    var sx = 0, sz = 0; solve(sx, sz);
    for (var gu = 0; gu < 40; gu++) { var nx = wA.x >= 0.5 && sx < GR.x.length - 1, nz = wA.z >= 0.5 && sz < GR.z.length - 1; if (!nx && !nz) break; if (nx) sx++; if (nz) sz++; solve(sx, sz); }
    worst = Math.max(wA.x, wA.z);
    out0 = worst; var RD = function(x){ return (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 2) / 2; }; K.forEach(function(k){ ['x', 'z'].forEach(function(A){ var a = V[k][A + '0'], z = V[k][A + '1'], sz = Math.round((z - a) * 2) / 2; if (A === 'x' && a < 0 && z > 0) { V[k].x0 = -sz / 2; V[k].x1 = sz / 2; return; } if (A === 'x' && z <= 0) { V[k].x1 = RD(z); V[k].x0 = V[k].x1 - sz; } else { V[k][A + '0'] = RD(a); V[k][A + '1'] = V[k][A + '0'] + sz; } }); });   // 0.5 mm 単位（標準の 位置に 0.5 が ある ため）
    var out = { W:Wn, D:Dn, dW:r1(Wn - S.x), dD:r1(Dn - S.z), parts:[], solve:true, left:r1(out0) };
    if (out0 >= 0.5) chg.push('条件を 全部は 守れない（範囲・決まりを 見直す。✕ の 所）');
    K.forEach(function(k){ var q = p[k], x = V[k], w = r1(x.x1 - x.x0), d = r1(x.z1 - x.z0), w0 = r1(V0[k].x1 - V0[k].x0), d0 = r1(V0[k].z1 - V0[k].z0), gw = r1(w - w0), gd = r1(d - d0);
      if (Math.abs(gw) >= 0.5 || Math.abs(gd) >= 0.5) { out.parts.push(k); chg.push(q.name + ' ' + [Math.abs(gw) >= 0.5 ? '幅 ' + w0 + ' → ' + w : '', Math.abs(gd) >= 0.5 ? '奥行 ' + d0 + ' → ' + d : ''].filter(Boolean).join('・') + '（条件で 自動）'); }
      p[k] = Object.assign({}, q, { w:Math.abs(gw) >= 0.5 ? w : q.w, d:Math.abs(gd) >= 0.5 ? d : q.d, offX:r1(x.x0), offZ:r1(x.z0) }, (Math.abs(gw) >= 0.5 || Math.abs(gd) >= 0.5) ? { tfg:{ w:gw, d:gd } } : {}); });
    return out;
  }
  // 拝石エリアが ある ときに 石塔の 合わせから 外す 石（拝石と その 子孫。v0.8.266 本人「石塔設置エリアの 奥行 920 なのに 芝台が 908」）：
  //   拝石は あとで 拝石エリアへ 移る（areaSub）。前は 拝石 込みの 外形で エリアに 合わせ、芝台が 伸びなかった
  function haiOut(st, v, p){ var o = {}; if (!haiOn(st) || !v || !v.parts) return o;
    var P = function(k){ return (p && p[k]) || v.parts[k] || {}; }, hk = Object.keys(v.parts).filter(function(k){ var q = P(k); return q.role === '拝石' || /^拝石(?!台)/.test(q.name || ''); });
    if (!hk.length) return o; hk.forEach(function(k){ o[k] = 1; });
    var oyaOf = function(k){ return st.oya && Object.prototype.hasOwnProperty.call(st.oya, k) ? st.oya[k] : (P(k).oya || ''); };
    Object.keys(v.parts).forEach(function(k){ var c = oyaOf(k), n = 0; while (c && n++ < 20) { if (o[c] && hk.indexOf(c) >= 0) { o[k] = 1; return; } c = oyaOf(c); } });
    return o; }
  function vOut(v, o){ if (!v || !Object.keys(o).length) return v; var q = {}; Object.keys(v.parts || {}).forEach(function(k){ if (!o[k]) q[k] = v.parts[k]; }); return Object.assign({}, v, { parts:q }); }
  function towerFit(data, st, p, chg, ng){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence], fen = !!(f && f.set);   // 外柵の セットが ある ときは 外柵（fitFence）が 合わせる
    var v = (data.partsData.TOWER_VARIANTS || {})[st.sel.tower], ts = v && v.set; if (!ts || !ts.size) return null;
    v = vOut(v, haiOut(st, v, p));   // 拝石エリアが ある ときは 拝石（と 子）を 外して 合わせる（v0.8.266）
    // 外柵の 中では 石塔設置枠に 入らない ときだけ 奥行を 縮める（st.wfit[セットの id].D。枠より 小さい 石塔は 伸ばさない。2026-12-05 本人）
    var TIN = fen && st.__tin && st.__tin.id === ts.id ? st.__tin : null, E0 = towerExt(v, null), c = TIN ? { W:TIN.W, D:TIN.D } : fen ? (st.wfit && st.wfit[ts.id] && st.wfit[ts.id].D > 0 && E0 ? { W:E0.W, D:st.wfit[ts.id].D } : null) : (st.tfit && st.tfit[ts.id]) || (E0 ? { W:E0.W, D:E0.D } : null);   // 外柵なしで 合わせない ときも 敷地の 中心へ（v0.8.205：標準で 芝台が 設置寸法の 線から 前へ 27 ずれて いた）
    if (!c || !(c.W > 0) || !(c.D > 0)) return null;
    // 大きさは セットに 登録した size では なく、地面に 置く 石の 実際の 外形で 見る（v0.8.154：和型9寸パッカーは size 850 だが 芝台は 910 で、
    // 敷地 900 に 合わせると 850 → 900 の ＋50 を 910 に 足して 960 に なり 敷地から はみ出した）
    // 合わせ方（どの 石が 伸びるか・どれだけ）は セットの 図面の 大きさ・置き場所で 決める。差し替えた 石は 伸びる 向きでは 元の 石と 同じ 大きさに なる（点検 3）
    var B = {}, ring = {}, ks = [], E = towerExt(v, null); if (!E) return null;
    var S = { x:E.W, z:E.D }, dl = { x:r1(c.W - S.x), z:r1(c.D - S.z) }; if (!dl.x && !dl.z && fen) return null;
    Object.keys(v.parts || {}).forEach(function(k){ var q = p[k], o = v.parts[k]; if (!q || !o.setAt) return; var a = o.setAt;
      B[k] = { x0:a.x - E.x0, x1:a.x + o.w - E.x0, y0:a.y || 0, y1:(a.y || 0) + o.h, z0:a.z - E.z0, z1:a.z + o.d - E.z0 }; ks.push(k);
      if (B[k].y0 <= 1 && !kanaQ(q) && !kiseiQ(q) && (B[k].x0 <= 1 || B[k].x1 >= S.x - 1 || B[k].z0 <= 1 || B[k].z1 >= S.z - 1)) ring[k] = 1; });
    function ov(a, b, X){ return Math.min(a[X + '1'], b[X + '1']) - Math.max(a[X + '0'], b[X + '0']); }
    if ((!fen || TIN) && ts.range && ts.range.strict && !st.noRule && (dl.x || dl.z)) { return towerSolve(v, ts, B, ks, ring, S, c, p, chg); }
    // v0.8.220（2026-12-10 本人「決まり事 無しで 試すで 動いて しまう。決まりが 無ければ 動かさない」）：範囲も 部材ごとの 決まり（rx／rz）も 無い 石塔は 伸ばさず 敷地の 真ん中へ。合わない 分は ✕
    var RU0 = (ts.range && ts.range.parts) || {};
    if (!fen && !st.noRule && (dl.x || dl.z) && !Object.keys(RU0).some(function(k){ var o = RU0[k] || {}; return o.rx || o.rz || o.fix || (o.min && Object.keys(o.min).length) || (o.max && Object.keys(o.max).length); })) {
      ks.forEach(function(k){ var q = p[k], b = B[k]; p[k] = Object.assign({}, q, { offX:r1(b.x0 + dl.x / 2 - c.W / 2), offZ:r1(c.D / 2 - (b.z0 + dl.z / 2 + q.d)) }); });
      if (ng) { if (Math.abs(dl.x) > 0.5) ng.push((v.label || '石塔') + '：間口 ' + (dl.x > 0 ? '+' : '') + dl.x + ' mm 合わない（伸びる 決まりの 石が ない。決まりを 入れる）');
        if (Math.abs(dl.z) > 0.5) ng.push((v.label || '石塔') + '：奥行 ' + (dl.z > 0 ? '+' : '') + dl.z + ' mm 合わない（伸びる 決まりの 石が ない。決まりを 入れる）'); }
      return null; }   // v0.8.210 条件で 自動（伸ばす 順番は 使わない）
    var mv = {};   // 鍵 → { x:{ s:ずれ, g:伸び }, z:{…} }
    Object.keys(ring).forEach(function(k){ var b = B[k], m = mv[k] = {};
      ['x', 'z'].forEach(function(A){ var O = A === 'x' ? 'z' : 'x', D = dl[A], lo = b[A + '0'] <= 1, hi = b[A + '1'] >= S[A] - 1;
        Object.keys(ring).forEach(function(j){ if (j === k || ov(b, B[j], O) <= 1) return;
          var gl = b[A + '0'] - B[j][A + '1'], gh = B[j][A + '0'] - b[A + '1'];
          if (gl >= -1 && gl <= 30) lo = true; if (gh >= -1 && gh <= 30) hi = true; });
        var mid = S[A] / 2, cen = (b[A + '0'] + b[A + '1']) / 2;
        if (lo && hi) m[A] = b[A + '0'] < mid - 1 && b[A + '1'] > mid + 1 ? { s:0, g:D } : { s:cen < mid ? 0 : D, g:0, e:cen < mid ? 'lo' : 'hi' };
        else m[A] = { s:lo ? 0 : hi ? D : D / 2, g:0, e:lo ? 'lo' : hi ? 'hi' : '' }; }); });
    // 差し替えた 石が 伸びない 向きで 大きい／小さい：敷地の 端に そろえ、内側で 接して 伸びる 石を その 分 縮める（点検 3：芝台後を 奥行 200 に → 芝台横が 20 短く）
    Object.keys(ring).forEach(function(k){ var sw = p[k].swd; if (!sw) return; var b = B[k];
      ['x', 'z'].forEach(function(A){ var m = mv[k][A], dv = A === 'x' ? sw.w : sw.d, O = A === 'x' ? 'z' : 'x'; if (!dv || m.g || (m.e !== 'lo' && m.e !== 'hi')) return;
        m.al = m.e;
        Object.keys(ring).forEach(function(j){ if (j === k || ov(b, B[j], O) <= 1) return; var n = mv[j][A]; if (!n.g) return;
          var gap = m.e === 'hi' ? b[A + '0'] - B[j][A + '1'] : B[j][A + '0'] - b[A + '1']; if (gap < -1 || gap > 30) return;
          mv[j] = Object.assign({}, mv[j]); mv[j][A] = m.e === 'hi' ? { s:n.s, g:n.g - dv } : { s:n.s + dv, g:n.g - dv }; }); }); });
    // 接しない 石の まとまり（触れ合う・積む＝30 mm 以内）
    var rest = ks.filter(function(k){ return !ring[k]; }), grp = {}, gid = 0;
    function near(a, b){ var X = ['x', 'y', 'z'], g = X.map(function(A){ return -ov(a, b, A); }); return g.filter(function(x){ return x > 30; }).length === 0 && g.filter(function(x){ return x > -1; }).length <= 1; }
    rest.forEach(function(k){ if (grp[k] != null) return; var st2 = [k]; grp[k] = ++gid;
      while (st2.length) { var a = st2.pop(); rest.forEach(function(j){ if (grp[j] == null && near(B[a], B[j])) { grp[j] = gid; st2.push(j); } }); } });
    var gm = {};
    for (var g = 1; g <= gid; g++) { var sup = {};
      rest.forEach(function(k){ if (grp[k] !== g) return; Object.keys(ring).forEach(function(j){ if (Math.abs(B[k].y0 - B[j].y1) <= 1 && ov(B[k], B[j], 'x') > 1 && ov(B[k], B[j], 'z') > 1) sup[j] = 1; }); });
      var sl = Object.keys(sup);
      gm[g] = sl.length === 1 ? { x:{ s:mv[sl[0]].x.s + mv[sl[0]].x.g / 2, g:0 }, z:{ s:mv[sl[0]].z.s + mv[sl[0]].z.g / 2, g:0 } } : { x:{ s:dl.x / 2, g:0 }, z:{ s:dl.z / 2, g:0 } }; }
    rest.forEach(function(k){ mv[k] = gm[grp[k]]; });
    var RU = (!st.noRule && ts.range && ts.range.parts) || {};   // 部材ごとの 決まり（v0.8.182）
    ks.forEach(function(k){ var ru = RU[k]; if (!ru || !mv[k]) return; var m = mv[k] = { x:mv[k].x, z:mv[k].z };
      [['x', 'rx', RX], ['z', 'rz', RZ]].forEach(function(e){ var r = ru[e[1]], D = dl[e[0]]; if (!e[2].test(r || '')) return; m[e[0]] = r === 'G' ? { s:0, g:D } : { s:D * RF[r], g:0 }; }); });
    // 大きさの 範囲（v0.8.206・本人「最小・最大が 空欄なら 不変、最大だけ なら 標準〜最大」）：ts.range.strict の とき 伸びる 向きに 範囲が 無い 石は 伸びず 中心で 動く
    var STR = !!(ts.range && ts.range.strict), RNG0 = (ts.range && ts.range.parts) || {};
    function lim(k, f, cur, up){ var mk = /^(.*)_([LR])$/.exec(k), R = RNG0[k] || (mk && RNG0[mk[1] + '_' + (mk[2] === 'L' ? 'R' : 'L')]) || {}, v = up ? R.max && +R.max[f] : R.min && +R.min[f]; if (R.fix) return cur; return v > 0 ? v : STR ? cur : null; }
    ks.forEach(function(k){ if (!mv[k]) return; var m = null;
      [['x', 'w'], ['z', 'd']].forEach(function(e){ var A = e[0], D = dl[A], g = mv[k][A] && mv[k][A].g; if (!D || !mv[k][A]) return; var cur = B[k][A + '1'] - B[k][A + '0'], L = lim(k, e[1], cur, D > 0);
        if (g && L != null && Math.abs(L - cur) < 0.5) { m = m || (mv[k] = { x:mv[k].x, z:mv[k].z }); m[A] = { s:m[A].s + m[A].g / 2, g:0 }; }
        else if (!g && STR && L != null && Math.abs(L - cur) >= 0.5 && !kanaQ(p[k]) && !kiseiQ(p[k])) { m = m || (mv[k] = { x:mv[k].x, z:mv[k].z }); m[A] = { s:0, g:D }; } }); });   // 範囲の ある 石は 伸びる 石に（割り振りは 下の 伸ばす 順番）
    // ── 伸ばす 順番（v0.8.203・2026-12-09 本人「敷地の 奥行が 広がった 場合、どの 部材から 大きく するのか、または 同じ 比率で 大きく するのか」）──
    // ts.range.order[x|z] = { mode:'seq'|'ratio', g:[[鍵…], …]（左右の 組は 1 つの 段）, w:[%…] }。段ごとの 伸び（seq＝前の 段が 最大（最小）に なって から 次、ratio＝比率）を 決め、
    // 座標の 伸ばし方 F（段の 範囲の 中で 比例・段より 先は 全部）で、段の 石は 伸び、ほかの 石は 中心の 動きで 動く（決まりで 左・中・右に 付く 石は そのまま）
    var ORD = (!st.noRule && ts.range && ts.range.order) || {}, RNG = (ts.range && ts.range.parts) || {};
    [['x', 'w', 'rx'], ['z', 'd', 'rz']].forEach(function(e){ var A = e[0], f = e[1], O = ORD[A], D = dl[A]; if (STR && !(O && /^(seq|ratio)$/.test(O.mode))) O = Object.assign({}, O, { mode:'seq' }); if (!O || !/^(seq|ratio)$/.test(O.mode) || !D) return;
      var used = {}, G = (O.g || []).map(function(L){ return (L || []).filter(function(k){ return mv[k] && B[k] && B[k].y0 <= 1 && !(lim(k, f, B[k][A + '1'] - B[k][A + '0'], D > 0) != null && Math.abs(lim(k, f, B[k][A + '1'] - B[k][A + '0'], D > 0) - (B[k][A + '1'] - B[k][A + '0'])) < 0.5) && !used[k] && (used[k] = 1); }); }).filter(function(L){ return L.length; }), W0 = [];
      (O.g || []).forEach(function(L, i){ if ((L || []).some(function(k){ return mv[k] && B[k]; })) W0.push(+((O.w || [])[i]) || 0); });
      ks.forEach(function(k){ if (used[k] || !mv[k] || !mv[k][A] || !mv[k][A].g || B[k].y0 > 1) return; used[k] = 1;   // 段は 地面の 石だけ（v0.8.207：上の 石は 下の 伸びに 合わせて 伸びる）。段に 無い 伸びる 石は 後ろに 足す（重なる 範囲は 同じ 段）
        var hit = G.filter(function(L){ return L.some(function(j){ return ov(B[k], B[j], A) > 1; }); })[0]; if (hit) hit.push(k); else { G.push([k]); W0.push(0); } });
      if (!G.length) { if (STR) chg.push((A === 'z' ? '奥行' : '間口') + 'に 伸びる 部材が ない（' + r1(D) + ' mm 合わない。範囲を 入れる）'); return; }
      var rg = G.map(function(L){ return { lo:Math.min.apply(null, L.map(function(k){ return B[k][A + '0']; })), hi:Math.max.apply(null, L.map(function(k){ return B[k][A + '1']; })),
        cap:Math.min.apply(null, L.map(function(k){ var cur = B[k][A + '1'] - B[k][A + '0'], L = lim(k, f, cur, D > 0); return L != null ? Math.max(0, D > 0 ? L - cur : cur - L) : Infinity; })) }; });
      var left = Math.abs(D), sg = D > 0 ? 1 : -1;
      if (O.mode === 'ratio') { var sw = W0.reduce(function(a, b){ return a + b; }, 0); rg.forEach(function(r, i){ r.g = sw > 0 ? D * W0[i] / sw : D / rg.length; }); }
      else { rg.forEach(function(r){ var t = Math.min(left, r.cap); r.g = sg * t; left -= t; }); if (left > 0.05) rg[rg.length - 1].g += sg * left; }   // 最後の 段は 最大を 越えても 残りを（範囲の ✕ が 出る）
      function F(z){ var t = 0; rg.forEach(function(r){ t += r.g * Math.max(0, Math.min(1, (z - r.lo) / Math.max(1, r.hi - r.lo))); }); return t; }
      ks.forEach(function(k){ if (!mv[k]) return; var ru = RU[k], b = B[k]; if (ru && /^[LCRFB]$/.test(ru[e[2]] || '')) return;
        var m = mv[k] = Object.assign({}, mv[k]), inG = G.some(function(L){ return L.indexOf(k) >= 0; }) || (B[k].y0 > 1 && mv[k][A] && mv[k][A].g);
        m[A] = inG ? { s:r1(F(b[A + '0'])), g:r1(F(b[A + '1']) - F(b[A + '0'])) } : { s:r1(F((b[A + '0'] + b[A + '1']) / 2)), g:0 }; });
      chg.push((A === 'z' ? '奥行' : '間口') + 'の 伸びを ' + (O.mode === 'seq' ? '順番に' : '比率で') + '：' + rg.map(function(r, i){ return G[i].map(function(k){ return p[k].name || k; })[0] + ' ' + r1(r.g); }).join('・'));
    });
    // 部材ごとの 大きさの 範囲（石塔：ts.range.parts[鍵].min/max {w,d,h}。外柵は normFit の 範囲で 見る）は compute の 後で 見る
    var out = { W:c.W, D:c.D, dW:dl.x, dD:dl.z, parts:[] };
    ks.forEach(function(k){ var q = p[k], b = B[k], m = mv[k]; if (!m) return;
      var sw = q.swd || { w:0, d:0 }, w = m.x.g ? r1(q.w - sw.w + m.x.g) : q.w, d = m.z.g ? r1(q.d - sw.d + m.z.g) : q.d, x = b.x0 + m.x.s + (m.x.g ? 0 : m.x.al === 'lo' ? 0 : m.x.al === 'hi' ? -sw.w : -sw.w / 2), z = b.z0 + m.z.s + (m.z.al === 'hi' ? -sw.d : 0);   // 差し替えた 石：伸びない 向きは 形の 大きさで 幅の 中心・前の 面 そろえ
      if (m.x.g || m.z.g) { out.parts.push(k); chg.push(q.name + ' ' + [m.x.g ? '幅 ' + q.w + ' → ' + w : '', m.z.g ? '奥行 ' + q.d + ' → ' + d : ''].filter(Boolean).join('・') + (fen ? '（石塔設置枠に 入れる）' : '（設置寸法に 接する）')); }
      p[k] = Object.assign({}, q, { w:w, d:d, offX:r1(x - c.W / 2), offZ:r1(c.D / 2 - (z + d)) }, m.x.g || m.z.g ? { tfg:{ w:m.x.g, d:m.z.g } } : {}); });
    return dl.x || dl.z ? out : null;
  }
  // 外柵を 合わせて ぶつかった 組（fitFence の hitP）を、手で 動かした 位置（st.mv・st.over）と 目地の きまりの あとで 見直す。
  // まだ ぶつかって いる 組だけ ✕。前は 手で 動かす 前の 位置で 見て いて、敷石を 10 寄せて 目地 6 に しても「横 4 mm ぶつかる」と 出た（v0.8.90）
  function fitHitNg(ff, p, ng){
    if (!ff || !ff.hitP || !ff.hitP.length) return;
    function bx(q){ return { x0:q.offX || 0, x1:(q.offX || 0) + q.w, y0:q.offY || 0, y1:(q.offY || 0) + q.h, z0:q.offZ || 0, z1:(q.offZ || 0) + q.d }; }
    function ov(A, B, X){ return Math.min(A[X + '1'], B[X + '1']) - Math.max(A[X + '0'], B[X + '0']); }
    ff.hitP.forEach(function(pr){ var P = p[pr[0]], Q = p[pr[1]]; if (!P || !Q || P.visible === false || Q.visible === false) return;
      var a = bx(P), b = bx(Q), ox = ov(a, b, 'x'), oy = ov(a, b, 'y'), oz = ov(a, b, 'z'); if (!(ox > 0.5 && oy > 0.5 && oz > 0.5)) return;
      ng.push(P.name + ' と ' + Q.name + ' が ぶつかる（' + (ox <= oz ? '横 ' + r1(ox) : '奥行 ' + r1(oz)) + ' mm。位置を 調整）'); });
  }

  // ── 1 本の 石の 長さに 上限（墓所ごと st.site.maxLen）──
  // 2026-12-05 本人「今の 部材を 縮めて 2 個に すると 階段の 面取りや 合わせ面の 磨きの 指示が おかしく なるので 違う。細かい ルールが ある」
  // → 割り方の ルールを 聞く まで 割らない。上限を 超える 外柵の 石は ✕ と 何 mm だけ（v0.8.150）
  function splitLong(st, p, ng){
    var mx = +((st.site || {}).maxLen); if (!(mx > 0)) return;
    Object.keys(p).forEach(function(k){ var q = p[k]; if (!q || q.visible === false || q.grp !== 'fence' || kanaQ(q)) return;
      var L = Math.max(q.w, q.d); if (L > mx + 0.5) ng.push(q.name + '：長さ ' + r1(L) + ' は 上限 ' + mx + ' を ' + r1(L - mx) + ' mm 超える（割り方を 決めて ください）'); });
  }
  // ── 石塔設置枠（2026-12-05 本人）＝外柵の 内側：左右は 腰石横の 内の 面、奥は 腰石後の 前の 面、前は 中仕切の 後ろ＋かかり 30（無ければ 階段・腰石前の 後ろの 面）。
  // 塔婆立が 無い 墓所は 腰石後の 後ろの 端まで（ext）。座標は 箱（boxes：+z が 前）
  function wakuOf(data, st, p, boxes){
    var f = (data.partsData.FENCE_VARIANTS || {})[st.sel.fence]; if (!f || !f.set) return null;
    var ks = Object.keys(p).filter(function(k){ var q = p[k]; return boxes[k] && q.grp === 'fence' && q.visible !== false && !kanaQ(q); });
    var nm = function(re){ return ks.filter(function(k){ return re.test(p[k].name || ''); }); };
    var bk = nm(/^腰石後/), sd = nm(/^腰石横/), fr = nm(/^階段/).filter(function(k){ return boxes[k].y0 <= (boxes[k].y0 + 1) && (p[k].offY || 0) < 0.5; }).concat(nm(/^腰石前/));
    if (!bk.length || !sd.length) return null;
    var z0 = Math.max.apply(null, bk.map(function(k){ return boxes[k].z1; })), zb = Math.min.apply(null, bk.map(function(k){ return boxes[k].z0; }));
    var all = ks.map(function(k){ return boxes[k]; }), X0 = Math.min.apply(null, all.map(function(b){ return b.x0; })), X1 = Math.max.apply(null, all.map(function(b){ return b.x1; })), Z1 = Math.max.apply(null, all.map(function(b){ return b.z1; }));
    var L = sd.filter(function(k){ var b = boxes[k]; return (b.x0 + b.x1) / 2 < (X0 + X1) / 2; }), R = sd.filter(function(k){ var b = boxes[k]; return (b.x0 + b.x1) / 2 >= (X0 + X1) / 2; });
    var x0 = L.length ? Math.max.apply(null, L.map(function(k){ return boxes[k].x1; })) : X0, x1 = R.length ? Math.min.apply(null, R.map(function(k){ return boxes[k].x0; })) : X1;
    // 前＝中仕切（階段の 2 段目）が あれば その 後ろの 面＋拝石の かかり 30（2026-12-05 本人「中仕切の 石 全体では なく、拝石が かかる 30 mm 部分のみ」）。無ければ 階段（腰石前）の 後ろの 面
    // 外柵の セットに 登録した 前の 石（f.set.waku = { front:石の 鍵, over:かかる mm }）が あれば それ（2026-12-05 本人「外柵に よって 中仕切に かけたり 別の 石に なるので セットに 登録」）
    var fw = f.set.waku || {}, fs0 = fw.front ? ks.filter(function(k){ return k === fw.front; }) : [], ov = fw.over != null && fw.over !== '' ? +fw.over : jointOf(st).kakari;
    var nk = fs0.length ? fs0 : nm(/^中仕切/), z1 = nk.length ? Math.min.apply(null, nk.map(function(k){ return boxes[k].z0; })) + (fs0.length ? ov : jointOf(st).kakari) : fr.length ? Math.min.apply(null, fr.map(function(k){ return boxes[k].z0; })) : Z1, z1x = 0, y = Math.max.apply(null, bk.map(function(k){ return boxes[k].y1; }));
    var toba = Object.keys(p).some(function(k){ return p[k].visible !== false && boxes[k] && tobaQ(p[k]); });
    // セットを 直す 画面（st.sePlan）：塔婆エリアを 登録した 外柵は、塔婆柱が まだ 無くても 塔婆が 入った ときの 形で 見せる。塔婆柱 なしの 奥行は o.noT（v0.8.315）
    // お墓（st.tobaA＝1）も 同じ：塔婆柱を 入れる 前から セットの 塔婆エリアを とって おく（v0.8.316・2026-12-22 本人「モデリングでは 塔婆エリアを 読み込んで いません」）
    var noT = null, plan = !toba && (!!st.sePlan || st.tobaA === 1) && !!(f.set.waku && f.set.waku.toba); if (plan) { var w0 = wakuOf(data, Object.assign({}, st, { sePlan:0, tobaA:0 }), p, boxes); noT = w0 ? w0.D : null; toba = true; }
    var o = { x0:r1(x0), x1:r1(x1), z0:r1(z0), z1:r1(z1), W:r1(x1 - x0), D:r1(z1 - z0), y:r1(y), front:nk.length ? p[nk[0]].name || '' : '', toba:toba, ext:toba ? null : { z0:r1(zb), z1:r1(z1), D:r1(z1 - zb) } };
    // 塔婆設置位置（v0.8.221・2026-12-10 本人「石塔設置と 同様に 塔婆設置位置を。塔婆が 無い 場合は 奥行を 0 に」）：fw.toba = { F:{k,f,o}, B:{k,f,o} }（前後 だけ）。
    //   塔婆が 無い（見える 塔婆の 石が ない）ときは 前＝後ろ（奥行 0）。石塔設置枠の 辺は '#toba' を 基準に できる（後ろ＝塔婆設置位置の 前 など）
    var tb = fw.toba, tz = null;
    if (tb && tb.F && tb.B && boxes[tb.F.k] && boxes[tb.B.k]) { var bF = boxes[tb.F.k], bB = boxes[tb.B.k], zF = (tb.F.f === 'b' ? bF.z0 : bF.z1) + (+tb.F.o || 0), zB = (tb.B.f === 'f' ? bB.z1 : bB.z0) - (+tb.B.o || 0);
      var zF0 = zF; if (!toba) zF = zB; tz = { ez0:r1(Math.min(zB, zF0)), ez1:r1(Math.max(zB, zF0)), eD:r1(Math.abs(zF0 - zB)), x0:r1(X0), x1:r1(X1), z0:r1(Math.min(zB, zF)), z1:r1(Math.max(zB, zF)), D:r1(Math.abs(zF - zB)), on:toba, y:r1(y) }; if (plan) tz.plan = true; }
    var AT = areaOfK(st, 'areaT'); if (AT && toba) tz = { x0:AT.x0, x1:AT.x1, z0:AT.z0, z1:AT.z1, D:AT.D, on:true, y:r1(y), man:true };   // 手で 直した 塔婆エリアが 塔婆設置位置（v0.8.270 案 B 段 3「塔婆エリアを 1 つに」）
    o.tz = tz; if (plan) { o.plan = true; o.noT = noT; }
    return wakuRule(fw, o, p, boxes, toba, (X0 + X1) / 2, tz);
  }
  // ── 外柵の セットに 登録した 石塔設置枠の 条件（v0.8.187・2026-12-06 本人「前は 中仕切の 後ろから 前へ 30、後ろは 腰石の 前側、横は 最小 カロートの 外側・最大 腰石の 内側。
  //    固定と 最小・最大を 選べる ように。塔婆建が 無く なると 腰石の 後ろ側まで。条件を 追加できる ように」）
  //   S.waku.e = { F|B|S:{ m:'fix'|'rng', a:{ k:石の 鍵, f:面, o:広げる mm }, b:{…} } }（fix＝a だけ、rng＝a 最小・b 最大）
  //   面：前後＝'f' 前の 面／'b' 後ろの 面、横＝'i' 内側／'o' 外側。o＝枠が 広がる 向きに mm（−で 狭める）。横は 外柵の 真ん中で 左右 対称
  //   S.waku.c = [ { w:'notoba'|'toba', e:'F'|'B'|'S', m, a, b } ]：条件に 合えば その 辺を 置きかえる（後ろの ものが 先）
  //   どこも 登録 なし＝前の 自動（中仕切＋かかり・腰石後の 前・腰石横の 内側・塔婆立なしは 腰石後の 上まで）
  var WK_EDGE = { F:1, B:1, S:1 };
  function wakuRule(fw, o, p, boxes, toba, cx, tz){
    var E = {}, has = false; Object.keys(WK_EDGE).forEach(function(k){ var e = fw.e && fw.e[k]; if (e && e.m && e.a && e.a.k) { E[k] = e; has = true; } });
    (fw.c || []).forEach(function(c){ if (!c || !WK_EDGE[c.e] || !c.a || !c.a.k) return; if ((c.w === 'notoba' && !toba) || (c.w === 'toba' && toba)) { E[c.e] = c; has = true; } });
    if (!has) return o;
    function pos(ed, r){ if (r.k === '#cx') return ed === 'S' ? Math.max(5, +r.o || 0) : null;   // 横：外柵の 真ん中から 片側 o mm（v0.8.314 エリアの カードの 間口）
      var b = r.k === '#toba' ? tz : boxes[r.k]; if (!b || (r.k !== '#toba' && (!p[r.k] || p[r.k].visible === false))) return null; var g = +r.o || 0; if (r.k === '#toba' && ed === 'S') return null;
      if (ed === 'F') return (r.f === 'b' ? b.z0 : b.z1) + g;
      if (ed === 'B') return (r.f === 'f' ? b.z1 : b.z0) - g;
      var dl = Math.abs(b.x0 - cx), dr = Math.abs(b.x1 - cx), inn = Math.min(dl, dr), out = Math.max(dl, dr);
      if (b.x0 < cx && b.x1 > cx) inn = 0;   // 真ん中を またぐ 石：内側＝0
      return (r.f === 'o' ? out : inn) + g; }
    function rng(ed){ var e = E[ed]; if (!e) return null; var a = pos(ed, e.a), b = e.m === 'rng' && e.b && e.b.k ? pos(ed, e.b) : null; if (a == null) return null; return { lo:a, hi:b == null ? a : b }; }
    var F = rng('F'), B = rng('B'), S = rng('S'), z1 = F ? F.lo : o.z1, z0 = B ? B.lo : o.z0, z1x = F ? F.hi : null, z0x = B ? B.hi : null;
    if (S) { var hmin = Math.min(S.lo, S.hi), hmax = Math.max(S.lo, S.hi); o.x0 = r1(cx - hmax); o.x1 = r1(cx + hmax); o.W = r1(2 * hmax); o.wmin = hmin < hmax - 0.5 ? r1(2 * hmin) : null; o.cx = r1(cx); }
    o.z0 = r1(z0); o.z1 = r1(z1); o.D = r1(z1 - z0);
    if (B || F) { var ez0 = z0x != null ? Math.min(z0x, z0) : (B ? z0 : o.ext ? o.ext.z0 : z0), ez1 = z1x != null ? Math.max(z1x, z1) : z1;
      o.ext = ez0 < z0 - 0.5 || ez1 > z1 + 0.5 ? { z0:r1(ez0), z1:r1(ez1), D:r1(ez1 - ez0) } : null; }
    else if (o.ext) o.ext = { z0:o.ext.z0, z1:o.z1, D:r1(o.z1 - o.ext.z0) };
    o.fix = { F:!!(E.F && E.F.m !== 'rng'), B:!!(E.B && E.B.m !== 'rng') };   // v0.8.228 固定の 辺（石塔を そこに そろえる）
    o.rule = true; return o;
  }
  // 石塔の セットの 必要な 奥行（拝石・開口 込み）と 最小設置奥行（S.waku = { need, min }。無ければ 芝台の 奥行＋拝石（最小 開口＋かかり 30。セットの 拝石が 長ければ それ）、最小は 伸び縮みの 範囲から）
  function towerNeed(data, st, tk){
    var t = (data.partsData.TOWER_VARIANTS || {})[tk], ts = t && t.set; if (!ts || !ts.size) return null;
    var w = ts.waku || {}, hA = haiOn(st, data), hai = 0, z0 = Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity, op = jointOf(st).open;
    Object.keys(t.parts || {}).forEach(function(k){ var q = t.parts[k], a = q.setAt; if (!a || (a.y || 0) > 0.5 || kanaQ(q)) return;
      x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x + q.w);
      if (/^拝石(?!台)/.test(q.name || '')) { if (!hA) hai = Math.max(hai, q.d); return; }   // 拝石エリアが ある ときは 拝石は そちらへ 入る ので 石塔設置枠の 奥行に 数えない（v0.8.253）
      z0 = Math.min(z0, a.z); z1 = Math.max(z1, a.z + q.d); });
    var hmin = r1(op + jointOf(st).kakari), shiba = z1 > z0 ? r1(z1 - z0) : ts.size.D, calc = hai > 0 ? r1(shiba + Math.max(hmin, hai)) : shiba,   // 石塔は 拝石が ある もの と パッカー（拝石なし＝芝台の 寸法が 設置寸法）の 2 種類（2026-12-05 本人）
         // 拝石は 開口の 上に かかる：最小の 拝石＝開口 270＋かかり 30（2026-12-05 本人）。セットの 拝石が 長ければ それ
       need = calc;
    // v0.8.200（2026-12-09 本人「石塔設置枠は マスター登録には 要らない。最初の 設置枠は 標準 だから」）：必要な 奥行・最小設置奥行の 欄を 外し、
    //   設置寸法の 表から 決める。必要な 奥行＝標準（芝台＋拝石）、最小設置奥行＝必要な 奥行 −（標準 − 設置寸法の 最小 奥行）。前に 入れた S.waku.need/min は 使わない（JSON には 残る）
    var E = towerExt(t, null), sD = E ? E.D : shiba, rg = (ts.range && ts.range.D) || {}, rmin = +rg.min > 0 ? +rg.min : Math.round(sD - 100),   // 空欄＝標準 −100（設置寸法の 表と 同じ）
        min = r1(need - Math.max(0, sD - rmin));
    return { need:need, min:Math.min(min, need), calc:calc, shiba:shiba, hai:hai > 0 ? Math.max(hmin, hai) : 0, hmin:hmin, set:false, setMin:false, wd:x1 > x0 ? r1(x1 - x0) : ts.size.W };
  }
  // 石塔が 枠に 入るか：入る＝そのまま（小さい 石塔は 伸ばさない）／塔婆立なしは 腰石後へ のせる（back）／最小設置奥行までなら 芝台を 縮める（shrink）／入らない＝非推奨（lv 2・short）
  function wakuJudge(wk, nd){
    if (!wk || !nd) return null;
    var A = wk.D, o = { need:nd.need, min:nd.min, waku:A, back:0, shrink:0, short:0, lv:0, wide:0, narrow:0 };
    // 横（v0.8.187）：枠の 横 最大より 広い／最小より 狭い ときは 知らせる だけ（2026-12-06 本人「アラートを 上げる だけ。設置した 後 手で 調整する ことも ある」）
    if (wk.rule && nd.wd > 0) { if (nd.wd > wk.W + 0.5) o.wide = r1(nd.wd - wk.W); if (wk.wmin && nd.wd < wk.wmin - 0.5) o.narrow = r1(wk.wmin - nd.wd); }
    if (nd.need <= A + 0.5) return o;
    if (wk.ext) { var E = wk.ext.D, bk = wk.ext.z0 != null ? wk.z0 - wk.ext.z0 : E - A; o.back = r1(Math.max(0, Math.min(nd.need - A, bk))); if (nd.need <= E + 0.5) return o; A = E; }
    if (nd.min <= A + 0.5) { o.shrink = r1(nd.need - A); return o; }
    o.back = 0; o.lv = 2; o.short = r1(nd.need - A); return o;
  }

  // セットの 部材の 形（buzai/1）を 箱の 大きさに 合わせる（幅・奥行・高さ → params W・D・H）
  function syncShapes(p, st){
    Object.keys(p).forEach(function(k){
      var q = p[k], def = q.shape; if (!def || (st.shapes && st.shapes[k]) || !def.params) return;
      if (q.rot || q.tilt || q.roll) return;   // 向けた 部材：箱は 向けた 形を 囲む 箱 なので 形の 幅・奥行・高さに 入れない（v0.8.100）
      var cur = shapeSize(def); if (cur && cur.w === q.w && cur.d === q.d && cur.h === q.h) return;
      var nd = setSize(clone(def), q.w, q.d, q.h);
      p[k] = Object.assign({}, q, { shape:nd });
    });
  }

  function pv(def, id){ var q = def && def.params && def.params[id]; if (!q) return NaN; return +(q.value != null ? q.value : q.default); }
  // 3D の 手順（押し引き・押し出し）で 部材の 箱（params W・D・H）より 外へ 出た 分（v0.8.155 本人「3D で 大きく した 部材は 全部 3D の 外形に」）
  //   { x0:左, x1:右, d0:前, d1:奥, h0:下, h1:上 }（mm・0 以上）。無ければ null。部材の 大きさ（shapeSize）＝箱＋この 分＝3D の 外形
  //   params は 今まで どおり 元の 箱（3D の 手順の 式 W/2 など が 使う）。大きさ → params は setSize で 引いて 入れる
  function growOf(def){ return BZ.grow ? BZ.grow(def) : null; }   // 3D の 手順で 箱より 外へ 出た 分（buzai-engine BZ.grow・v0.8.155）
  function shapeSize(def){ if (!def || def.schema !== 'buzai/1') return null; var w = pv(def, 'W'), d = pv(def, 'D'), h = pv(def, 'H'); if (!(w > 0 && d > 0 && h > 0)) return null;
    var g = growOf(def); if (g) { w += g.x0 + g.x1; d += g.d0 + g.d1; h += g.h0 + g.h1; } return { w:w, d:d, h:h }; }
  // 大きさ（3D の 外形）→ params W・D・H（元の 箱）。nd は 書き換える 写し
  function setSize(nd, w, d, h){ var g = growOf(nd), v = { W:w, D:d, H:h }; if (g) { v.W -= g.x0 + g.x1; v.D -= g.d0 + g.d1; v.H -= g.h0 + g.h1; }
    ['W', 'D', 'H'].forEach(function(n){ if (nd.params && nd.params[n] && v[n] > 0) nd.params[n].value = Math.round(v[n] * 10) / 10; }); return nd; }

  // ── 足した 部材（部材マスターの 部材を 1 つずつ。セットに 入れない。2026-11-10 本人「支点を クリックで、2 点なら 中間が 接点、オフセット・回転は 手入力」）──
  // fr = { key, name, role, cg, shape（buzai/1 の 写し）, self:[{f:[fx,fy,fz]}], tgt:{ pts:[{key, f:[…]}] }, off:{x,y,z}, rot }
  //   f＝部材の 箱の 中の 割合（0〜1。x 左→右・y 下→上・z 奥→前）。回す 前の 箱で 見る
  //   置き場所：自分の 支点（self の 平均）が 相手の 支点（tgt の 点の 平均。点ごとに 部材が ちがって よい）＋オフセットに 重なる
  //   off：x＝右へ・y＝上へ・z＝奥へ（mm）。rot＝上から 見て 左回り（度）、自分の 支点を 中心に。箱は 回した 形を 囲む 箱（干渉も その 箱）
  //   相手を 決めて いない 部材は 墓所の 前に 並べる
  function rotY(x, z, deg){ var a = (deg || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x:x * c + z * s, z:-x * s + z * c }; }
  function frameOf(res, k){
    if (k === '#site') { var st = res.site; return st && st.W > 0 && st.D > 0 ? { cx:0, y0:0, cz:0, w:+st.W, h:1, d:+st.D, rot:0 } : null; }   // 敷地（原点 中心・地面）の 点：f＝[左0〜右1, 高さ mm, 奥0〜前1]（v0.8.231。f[1]＝高さ mm は エリアの 点 v0.8.307）
    var b = res.boxes[k], p = res.parts[k]; if (!b || !p) return null;
    var rot = +p.rot || 0, w = rot ? p.ow || p.w : b.x1 - b.x0, d = rot ? p.od || p.d : b.z1 - b.z0;   // ow・od＝セットに 入れた 回した 金具の 回す 前（v0.8.100）
    return { cx:(b.x0 + b.x1) / 2, y0:b.y0, cz:(b.z0 + b.z1) / 2, w:w, h:b.y1 - b.y0, d:d, rot:rot };
  }
  function framePt(F, f){ var x = (f[0] - 0.5) * F.w, z = (f[2] - 0.5) * F.d, r = rotY(x, z, F.rot); return { x:F.cx + r.x, y:F.y0 + f[1] * F.h, z:F.cz + r.z }; }
  function meanF(pts){ var s = [0, 0, 0]; pts.forEach(function(q){ for (var i = 0; i < 3; i++) s[i] += +q.f[i] || 0; }); return s.map(function(v){ return v / pts.length; }); }
  function freeSize(fr){ return shapeSize(fr.shape) || { w:+fr.w || 300, d:+fr.d || 300, h:+fr.h || 300 }; }
  function placeFree(res, free, site){
    if (site && site.W > 0 && site.D > 0) res.site = { W:+site.W, D:+site.D };   // 置く 先に 敷地の 隅・辺の 中心（v0.8.231）
    free = free || []; if (!free.length) { anchorHoles(res); return res; }   // セットに 入れた 金具の 穴（足した 部材が 0 でも。v0.8.94）
    var zmax = 0, n0 = 0, base = Object.keys(res.boxes);
    base.forEach(function(k){ zmax = Math.max(zmax, res.boxes[k].z1); });
    res.free = {};
    // 置く 先が 足した 部材の ものは その 部材の あとに 計算する（後から 足した 部材を 親に 選ぶと 外れて いた。v0.8.272）
    var fk = {}; free.forEach(function(fr){ fk[fr.key] = 1; });
    var fo = [], fdone = {}, frest = free.map(function(fr, i){ return { fr:fr, i:i }; }), guard = 0;
    while (frest.length && guard++ < 500) { var nx = frest.filter(function(o){ return !(o.fr.tgt && o.fr.tgt.pts || []).some(function(q){ return q && fk[q.key] && !fdone[q.key] && q.key !== o.fr.key; }); });
      if (!nx.length) nx = [frest[0]]; nx.forEach(function(o){ fdone[o.fr.key] = 1; fo.push(o); }); frest = frest.filter(function(o){ return !fdone[o.fr.key]; }); }
    fo.forEach(function(o){ var fr = o.fr, fi = o.i;
      var sz = oriSize(freeSize(fr), fr), w = sz.w, h = sz.h, d = sz.d, rot = +fr.rot || 0, C = null, o = fr.off || {}, msg = '';
      var tp = (fr.tgt && fr.tgt.pts || []).filter(function(q){ return q && q.key && (res.boxes[q.key] || (q.key === '#site' && res.site)); });
      // 相手の 部材が 無く なった（消した・セットを 替えた など）：前は 墓所の 前に 並べて 動かせ なかった（部材構成に「→（無い 部材）」）。
      //   v0.8.98：最後に 置いた 置く 先の 点（fr.lastT・世界の 座標）に 止めて、移動の 矢印（off）で 動かせる ように。lastT が 無い 古い データは 今の 並べた 場所に 止める
      var miss = !!(fr.tgt && fr.tgt.pts && fr.tgt.pts.length && tp.length < fr.tgt.pts.length), hasSelf = !!(fr.self && fr.self.length);
      var fix = !miss && !tp.length && hasSelf && fr.fixT && isFinite(+fr.fixT.x);   // 親から 外した 足した 部材：その 場所に 止める（v0.8.177）
      if (fix) fr.lastT = fr.fixT;
      var f = hasSelf ? meanF(fr.self) : [0.5, 0, 0.5], r = rotY((f[0] - 0.5) * w, (f[2] - 0.5) * d, rot);
      if (!miss && tp.length && hasSelf) {
        var T = { x:0, y:0, z:0 }; tp.forEach(function(q){ var P = framePt(frameOf(res, q.key), q.f); T.x += P.x / tp.length; T.y += P.y / tp.length; T.z += P.z / tp.length; });
        fr.lastT = { x:r1(T.x), y:r1(T.y), z:r1(T.z) };
        C = { x:T.x + (+o.x || 0) - r.x, y:T.y + (+o.y || 0) - f[1] * h, z:T.z - (+o.z || 0) - r.z };
      } else if ((miss || fix) && hasSelf) {
        var L = fr.lastT;
        if (!L || !isFinite(+L.x) || !isFinite(+L.y) || !isFinite(+L.z)) {   // 古い データ：墓所の 前の 並べた 場所を 置く 先に する
          var R = { x:fi * 500, y:0, z:zmax + 400 + d / 2 };   // 並びの 順（ほかの 部材と 重ならない ように 足した 順の 場所）
          L = fr.lastT = { x:r1(R.x - (+o.x || 0) + r.x), y:r1(R.y - (+o.y || 0) + f[1] * h), z:r1(R.z + (+o.z || 0) + r.z) };
        }
        C = { x:+L.x + (+o.x || 0) - r.x, y:+L.y + (+o.y || 0) - f[1] * h, z:+L.z - (+o.z || 0) - r.z };
      } else {   // まだ 置いて いない：墓所の 前に 並べる
        C = { x:n0 * 500, y:0, z:zmax + 400 + d / 2 }; n0++;
      }
      if (msg) (res.ng = res.ng || []).push(msg);
      var a = rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), ex = (c * w + s * d) / 2, ez = (s * w + c * d) / 2;
      res.boxes[fr.key] = { x0:r1(C.x - ex), y0:r1(C.y), z0:r1(C.z - ez), x1:r1(C.x + ex), y1:r1(C.y + h), z1:r1(C.z + ez) };
      var cat = fr.cat && fr.cat.kind ? fr.cat : null, CG = { tower:'tower', fence:'fence', boshi:'boshi', toba:'fence', crypt:'crypt' }, cg = cat ? CG[cat.kind] || 'tower' : fr.cg || 'tower';   // 部材構成で 移した 分類（石塔・外柵…）
      res.parts[fr.key] = { name:fr.name || (fr.shape && fr.shape.name) || '部材', kind:cat ? cat.kind : 'free', tgroup:cat && cat.group || '', cg:cg, grp:cg, role:fr.role || '', w:w, d:d, h:h, rot:rot, tilt:(+fr.tilt || 0) & 3, roll:(+fr.roll || 0) & 3,
        shape:fr.shape || null, partId:fr.shape && fr.shape.id || '', kakou:fr.shape && fr.shape.kakou || '', mirror:!!(fr.shape && fr.shape.__mirror), free:true, placed:!!(hasSelf && (tp.length || miss || fix)), lost:miss, visible:true };
      var hk = tp.length && tp[0].key !== '#site' && tp.every(function(q){ return q.key === tp[0].key; }) ? tp[0].key : '';   // 親＝置く 先が 1 つの 部材（v0.8.177）
      if (hk && !miss) { res.parts[fr.key].host = hk; res.parts[fr.key].hostMan = true; }
      res.parts[fr.key].nochk = fr.nochk != null ? fr.nochk : ''; res.parts[fr.key].jmode = fr.jmode || ''; res.parts[fr.key].nck = nochkOf(res.nochkM, fr.key, res.parts[fr.key]) ? 1 : 0;
      res.free[fr.key] = fr;
    });
    anchorHoles(res);
    res.hits = interferences(res.parts, res.boxes, 1, res.p0);   // セットの 中の 組も 見る（p0 が 無いと 同じ セットの 組を ぜんぶ 飛ばして いた。v0.8.144）
    return res;
  }
  // ── 向き（2026-11-24 本人「L 金具を 回して 角に 置けるように」）：roll＝前から 見て 90° ずつ（裏返す＝2）、tilt＝横に 倒す 90° ずつ（前へ）、そのあと rot（上から）
  //   部材の 中の 点 → roll（Z 軸）→ tilt（X 軸）→ rot（Y 軸）。箱の 大きさは 倒した 後の 形を 囲む 箱
  function oriSize(sz, fr){ var t = (+fr.tilt || 0) & 3, r = (+fr.roll || 0) & 3, w = sz.w, h = sz.h, d = sz.d, x;
    if (r & 1) { x = w; w = h; h = x; } if (t & 1) { x = h; h = d; d = x; } return { w:w, h:h, d:d }; }
  function q90(v, n, ax){ var a = v.slice(); for (var i = 0; i < (n & 3); i++) { var b = a.slice();
      if (ax === 'z') { b[0] = -a[1]; b[1] = a[0]; } else { b[1] = -a[2]; b[2] = a[1]; } a = b; } return a; }
  // 部材の 中の 点（x＝左右 中心 0・y＝下 0・z＝前が ＋、中心 0）→ 世界
  function oriPt(p, b, v){ var q = q90(q90([v[0], v[1] - p.h0 / 2, v[2]], p.roll, 'z'), p.tilt, 'x'), r = rotY(q[0], q[2], p.rot);
    return [(b.x0 + b.x1) / 2 + r.x, b.y0 + (b.y1 - b.y0) / 2 + q[1], (b.z0 + b.z1) / 2 + r.z]; }
  function oriDir(p, v){ var q = q90(q90(v, p.roll, 'z'), p.tilt, 'x'), r = rotY(q[0], q[2], p.rot); return [r.x, q[1], r.z]; }

  // ── アンカーの 穴（2026-11-24 本人「アンカーの 穴付き 金具を 部材に して、置くと 石の 穴が 決まる」）──
  // 金具の 部材（buzai/1）に bolts：[{ id, name, p:[x, y, d]（x＝左右 中心 0・y＝下から・d＝前から 奥へ）, n:[x,y,z]（ボルトの 向き・z＝前が ＋）, dia, depth }]
  // 置いた 金具の ボルトの 根元（金具の 外の 面）から 向きの 先に ある 石（すき間 ANC_GAP 以内）に 穴を 開ける。
  // 穴は この 案件の 形（res.parts[k].shape の 写し）にだけ 入れ、マスターは 変えない。動かすと 作り直す（ついて 動く）
  var ANC_GAP = 20, ANC_EDGE = 10;
  function circ(cx, cy, r){ var o = []; for (var i = 0; i < 24; i++) { var a = i / 24 * Math.PI * 2; o.push([r1(cx + r * Math.cos(a)), r1(cy + r * Math.sin(a))]); } return o; }
  // 金具を ボルトの 向きに 石まで 寄せる（すき間 0）。前の 目地 6 の まま セットに 入った 金具・設置寸法で 少し 離れた 金具も 石に じかに（v0.8.102）
  function snapKana(res){
    Object.keys(res.parts).forEach(function(fk){
      var fp = res.parts[fk], sh = fp.shape, bl = sh && sh.bolts, fb = res.boxes[fk]; if (!bl || !bl.length || !fb || !(fp.free || fp.setId)) return;
      var D0 = pv(sh, 'D'), H0 = pv(sh, 'H'); if (!(D0 > 0 && H0 > 0)) return;
      var P = { h0:H0, roll:fp.roll || 0, tilt:fp.tilt || 0, rot:fp.rot || 0 }, sh3 = [null, null, null], lo = ['x0', 'y0', 'z0'], hi = ['x1', 'y1', 'z1'];
      bl.forEach(function(bt){
        var bp = bt.p || [0, 0, 0], W0 = oriPt(P, fb, [+bp[0] || 0, +bp[1] || 0, D0 / 2 - (+bp[2] || 0)]), dv = oriDir(P, bt.n || [0, -1, 0]), ax = 0;
        for (var i = 1; i < 3; i++) if (Math.abs(dv[i]) > Math.abs(dv[ax])) ax = i;
        if (Math.abs(dv[ax]) < 0.99) return; var sg = dv[ax] < 0 ? -1 : 1, best = null;
        Object.keys(res.boxes).forEach(function(k){
          if (k === fk) return; var q = res.parts[k], b = res.boxes[k]; if (!q || !b || q.shape && q.shape.bolts && q.shape.bolts.length || BL_KISEI(q)) return;
          if (q.rot && Math.abs(q.rot % 90) > 0.01) return;
          var face = sg < 0 ? b[hi[ax]] : b[lo[ax]], gap = sg < 0 ? W0[ax] - face : face - W0[ax];
          if (gap < -2 || gap > ANC_GAP) return;
          for (var j = 0; j < 3; j++) if (j !== ax && (W0[j] < b[lo[j]] - 0.01 || W0[j] > b[hi[j]] + 0.01)) return;
          if (!best || gap < best) best = gap; });
        if (best != null && best > 0.5 && (sh3[ax] == null || Math.abs(best) < Math.abs(sh3[ax] / sg))) sh3[ax] = sg * best; });
      var nb = Object.assign({}, fb), ch = 0;
      sh3.forEach(function(d, i){ if (d == null) return; nb[lo[i]] = r1(nb[lo[i]] + d); nb[hi[i]] = r1(nb[hi[i]] + d); ch = 1; });
      if (ch) { res.boxes[fk] = nb; (res.snapK = res.snapK || {})[fk] = sh3; }
    });
  }
  // 前の 位置の アンカーの 穴（anc:1）を 外す（v0.8.110・2026-11-26 本人「金具の 位置を 変えたのに 加工図面が 変わらない」）。
  //   ［〇〇家の 墓に 保存］で 穴の 入った 形が ST.shapes に 残り、金具を 動かすと 前の 穴＋新しい 穴に なって いた。穴は 毎回 今の 金具から 作り直す
  //   外した 穴は shape.__ancOld（面ごと）に 残す：保存した 加工図面（sketch）に かかれた 前の 穴を 図面化で 消す ため（zumen-km.js kmAncSheet）
  function stripAnc(sh){ var c = sh && (sh.components || [])[0], v = c && c.shape && c.shape.views, n = 0, old = {}; if (!v) return 0; delete sh.__ancOld;
    ['front', 'side', 'top'].forEach(function(f){ var o = v[f]; if (!o) return; ['holes', 'cuts'].forEach(function(t){ if (!o[t]) return; var a = o[t].filter(function(h){ return !h.anc; });
      if (t === 'holes') o[t].forEach(function(h){ if (h.anc) (old[f] = old[f] || []).push(h); });
      n += o[t].length - a.length; o[t] = a; }); });
    if (n) sh.__ancOld = old; return n; }
  function anchorHoles(res){
    snapKana(res);
    Object.keys(res.parts).forEach(function(k){ var q = res.parts[k], sh = q && q.shape; if (!sh || sh.bolts && sh.bolts.length || !JSON.stringify(sh.components || []).match(/"anc":1/)) return;
      q.shape = JSON.parse(JSON.stringify(sh)); q.ancOld = stripAnc(q.shape); delete q.shape.__anc; q.anc = 0; });
    res.anc = []; var add = {};
    Object.keys(res.parts).forEach(function(fk){
      var fp = res.parts[fk], sh = fp.shape, bl = sh && sh.bolts, fb = res.boxes[fk]; if (!bl || !bl.length || !fb || !(fp.free || fp.setId)) return;   // セットに 入れた 金具も 穴を 開ける（v0.8.94 本人「穴が 消えました」）
      var D0 = pv(sh, 'D'), H0 = pv(sh, 'H'); if (!(D0 > 0 && H0 > 0)) return;
      var P = { h0:H0, roll:fp.roll || 0, tilt:fp.tilt || 0, rot:fp.rot || 0 };
      bl.forEach(function(bt, bi){
        var bp = bt.p || [0, 0, 0], n = bt.n || [0, -1, 0], dia = +bt.dia || 8, dep = +bt.depth || 55, nm = bt.name || ('ボルト ' + (bi + 1));
        var W0 = oriPt(P, fb, [+bp[0] || 0, +bp[1] || 0, D0 / 2 - (+bp[2] || 0)]), dv = oriDir(P, n), ax = 0;
        for (var i = 1; i < 3; i++) if (Math.abs(dv[i]) > Math.abs(dv[ax])) ax = i;
        var sg = dv[ax] < 0 ? -1 : 1, row = { key:fk, bolt:bi, name:nm, dia:dia, depth:dep, p:W0, dir:[ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0], hit:null, warn:'' };
        if (Math.abs(dv[ax]) < 0.99) { row.warn = '斜めの ボルトは まだ 穴に できません'; res.anc.push(row); return; }
        var best = null, lo = ['x0', 'y0', 'z0'], hi = ['x1', 'y1', 'z1'];
        Object.keys(res.boxes).forEach(function(k){
          if (k === fk) return; var q = res.parts[k], b = res.boxes[k]; if (!q || !b || q.shape && q.shape.bolts && q.shape.bolts.length || BL_KISEI(q)) return;
          if (q.rot && Math.abs(q.rot % 90) > 0.01) return;
          var face = sg < 0 ? b[hi[ax]] : b[lo[ax]], gap = sg < 0 ? W0[ax] - face : face - W0[ax];
          if (gap < -2 || gap > ANC_GAP) return;
          for (var j = 0; j < 3; j++) if (j !== ax && (W0[j] < b[lo[j]] - 0.01 || W0[j] > b[hi[j]] + 0.01)) return;
          if (!best || gap < best.gap) best = { k:k, gap:gap, face:face };
        });
        if (!best) { row.warn = '当たる 石が ありません'; res.anc.push(row); return; }
        var E = W0.slice(); E[ax] = best.face;
        var hk = best.k, b = res.boxes[hk], th = b[hi[ax]] - b[lo[ax]], ed = Infinity;
        for (var j2 = 0; j2 < 3; j2++) if (j2 !== ax) ed = Math.min(ed, E[j2] - b[lo[j2]], b[hi[j2]] - E[j2]);
        row.hit = hk; row.hitName = res.parts[hk].name; row.gap = r1(best.gap); row.E = E;   // E＝石の 面の 穴の 中心（測定の 点 v0.8.84）
        if (best.gap > 0.5) row.warn = '金具が 石から ' + r1(best.gap) + ' mm 離れて いる（金具は 目地 なし・石に じかに）';   // v0.8.99 セットに 前の 目地の まま 入った 金具も わかる ように
        if (ed - dia / 2 < ANC_EDGE) row.warn = (row.warn ? row.warn + '・' : '') + '石の 端に 近い（' + r1(ed) + ' mm）';
        if (dep >= th - 5) row.warn = (row.warn ? row.warn + '・' : '') + '深さが 石の 厚み（' + r1(th) + '）に 近い';
        (add[hk] = add[hk] || []).push({ E:E, dir:row.dir, dia:dia, depth:dep, name:nm, from:fp.name });
        res.anc.push(row);
      });
    });
    Object.keys(add).forEach(function(k){ var q = res.parts[k]; if (!q.shape) q.shape = boxShape(q); else q.shape = JSON.parse(JSON.stringify(q.shape));
      var ok = 0; add[k].forEach(function(a){ if (putHole(q, res.boxes[k], a)) ok++; });
      q.shape.__anc = add[k].map(function(a){ return { name:a.name, from:a.from, dia:a.dia, depth:a.depth }; }); q.anc = ok; });
  }
  function BL_KISEI(q){ var BL = typeof window !== 'undefined' && window.BL; return BL && BL.isKisei ? BL.isKisei(q) : !!q.kisei; }
  // 形の 無い 石（箱）は 箱の 形（views）を 作って 穴を 入れる
  function boxShape(q){ var W = q.w, D = q.d, H = q.h;
    return { schema:'buzai/1', id:q.partId || '', name:q.name, dims:{}, drawing:{ dims:[] }, params:{ W:{ name:'幅', value:W, default:W }, D:{ name:'奥行', value:D, default:D }, H:{ name:'高さ', value:H, default:H } },
      components:[{ id:'body', name:q.name, shape:{ type:'views', views:{ base:{ W:W, D:D, H:H }, front:{ out:[[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]] } } }, at:{ y:0, front:0 } }] }; }
  // 世界の 穴（入口 E・向き dir）→ 石の 図の 座標（正面 [x,y]・側面 [d,y]・天面 [x,d]）。図は 元の 大きさ（views.base）の 座標で 持つ（端から mm で 守る fit L）
  function putHole(q, b, a){
    var sh = q.shape, c = (sh.components || [])[0]; if (!c || !c.shape) return false;
    if (c.shape.type === 'box' && sh.components.length === 1) { var W1 = pv(sh, 'W'), H1 = pv(sh, 'H'), D1 = pv(sh, 'D'); c.shape = { type:'views', views:{ base:{ W:W1, D:D1, H:H1 }, front:{ out:[[-W1 / 2, 0], [W1 / 2, 0], [W1 / 2, H1], [-W1 / 2, H1]] } } }; }
    var v = c.shape.views; if (c.shape.type !== 'views' || !v || !v.front) return false;
    var W = pv(sh, 'W'), D = pv(sh, 'D'), H = pv(sh, 'H'); if (!(W > 0 && D > 0 && H > 0)) return false;
    var bs = v.base || { W:W, D:D, H:H }, rot = +q.rot || 0;
    var cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, L = rotY(a.E[0] - cx, a.E[2] - cz, -rot), Ld = rotY(a.dir[0], a.dir[2], -rot);
    var x = L.x, y = a.E[1] - b.y0 - (+(c.at && c.at.y) || 0), dd = D / 2 - L.z, dn = [Math.round(Ld.x), Math.round(a.dir[1]), Math.round(Ld.z)];
    var xb = x + W / 2 - bs.W / 2, r = a.dia / 2, fit = { x:'L', y:'L' }, hole;
    if (dn[1] < 0) { v.top = v.top || {}; (v.top.holes = v.top.holes || []).push(hole = { pts:circ(xb, dd, r), depth:a.depth, fit:fit, anc:1 }); }
    else if (dn[1] > 0) { v.top = v.top || {}; var kx = W / bs.W, kd = D / bs.D, ky = H / bs.H; (v.top.cuts = v.top.cuts || []).push(hole = { pts:circ(x, dd, r).map(function(p){ return [p[0] / kx, p[1] / kd]; }), y0:0, y1:a.depth / ky, anc:1 }); }
    else if (dn[2] < 0) { (v.front.holes = v.front.holes || []).push(hole = { pts:circ(xb, y, r), depth:a.depth, fit:fit, anc:1 }); }
    else if (dn[2] > 0) { (v.front.holes = v.front.holes || []).push(hole = { pts:circ(xb, y, r), depth:a.depth, from:'back', fit:fit, anc:1 }); }
    else if (dn[0] !== 0) { if (!v.side || !v.side.out) { v.side = v.side || {}; v.side.out = [[0, 0], [bs.D, 0], [bs.D, bs.H], [0, bs.H]]; }
      (v.side.holes = v.side.holes || []).push(hole = { pts:circ(dd, y, r), depth:a.depth, from:dn[0] > 0 ? 'left' : 'right', fit:fit, anc:1 }); }
    return !!hole;
  }

  // ── 才数と 見積（単価が 無ければ 才数だけ）──
  // 部材の 分け方：石塔＝cg tower（納骨室は 入れない）、墓誌＝墓誌の 部材、外柵＝のこり（外柵・塔婆立など。納骨室は 入れない）
  function saiGroups(res){
    var g = { tower:[], fence:[], boshi:[], crypt:[] };
    Object.keys(res.boxes).forEach(function(k){
      var p = res.parts[k], row = { key:k, name:p.name, w:p.w, h:p.h, d:p.d, sai:sai(p.w, p.d, p.h) };
      if (p.kisei || p.role === '香炉皿') return;   // 既製品（香炉皿など）は 石の 才数に 入れない（2026-11-18）
      if (p.noZu) return;   // 加工図面へ 出力しない 部材（もう ある 石・修繕。v0.8.120）は 才数・見積に 入れない
      if (kanaQ(p)) return;   // 金具（足した・セットに 入った・回した どれでも）も 才数に 入れない（v0.8.101 本人「金具は 石材では ない」）
      if (p.kind === 'boshi' || p.cg === 'boshi') g.boshi.push(row);
      else if (p.kind === 'crypt' || p.cg === 'crypt') g.crypt.push(row);
      else if (p.cg === 'tower') g.tower.push(row);
      else g.fence.push(row);
    });
    function sum(a){ return a.reduce(function(s, r){ return s + r.sai; }, 0); }
    return { rows:g, tower:sum(g.tower), fence:sum(g.fence), boshi:sum(g.boshi), crypt:sum(g.crypt) };
  }
  function stoneU(s){ return s ? (s.overseas || 0) + (s.domestic || 0) : 0; }
  function estimate(res, st, tanka){
    var sg = saiGroups(res), out = { sai:sg, ok:!!(tanka && tanka.stones && tanka.estimate) };
    if (!out.ok) return out;
    var se = tanka.estimate, S = function(id){ return tanka.stones.filter(function(x){ return x.id === id; })[0] || tanka.stones[0]; };
    var tS = S(st.stone.tower), fS = S(st.stone.fence), bS = S(st.stone.boshi);
    var tU = stoneU(tS), t = {};
    t.stone = roundUp(sg.tower * tU * (1 + (se.stoneMargin || 0) / 100));
    t.kin = roundUp(((se.hanaRyu || 0) * (se.hanaCount || 0) + (se.kosakara || 0) + (se.kanki || 0)) * (1 + (se.kinkuMargin || 0) / 100));
    t.hakobi = roundUp(((se.hakobi_highway || 0) + (se.hakobi_mileage ? (se.hakobi_dist || 0) * (se.hakobi_fuel || 0) / se.hakobi_mileage : 0) + (se.hakobi_truck || 0) + (se.hakobi_labor || 0)) * (se.hakobi_count || 1));
    t.sekkei = roundUp((se.sekkei_h || 0) * (se.sekkei_unit || 0));
    t.suitsuke = (se.suitsuke_unit || 0) * (((se.suitsuke_by_type || {})[st.sel.tower] || {}).days || 1);
    t.subtotal = t.stone + t.kin + t.hakobi + t.sekkei + t.suitsuke;
    t.stU = tU;
    var f = null;
    if (st.sel.fence && st.sel.fence !== 'none') {
      f = {}; var fU = stoneU(fS);
      f.stone = roundUp(sg.fence * fU * (1 + (se.fence_stoneMargin || 0) / 100));
      f.kin = roundUp(((se.fence_tobakanamonoUnit || 0) * (se.fence_tobakanamonoCount || 0) + (se.fence_caulk || 0) * (se.fence_caulkCount || 0) + (se.fence_secchakuzai || 0) * (se.fence_secchakuCount || 0) + (se.fence_kuji || 0) * (se.fence_kujiCount || 0)) * (1 + (se.fence_kanamonoMargin || 0) / 100));
      f.suitsuke = (se.fence_suitsuke_unit || 0) * (se.fence_suitsuke_days || 0);
      var vol = (st.site.W * st.site.domeT * st.site.domeH * 2 + st.site.D * st.site.domeT * st.site.domeH * 2) / 1e9;
      f.zando = se.fence_zandobu_enabled ? roundUp(vol * (se.fence_zandobu_unit || 0)) : 0;
      f.subtotal = f.stone + f.kin + f.suitsuke + f.zando; f.stU = fU;
    }
    var b = null;
    if (sg.boshi > 0) { b = { stU:stoneU(bS) }; b.stone = roundUp(sg.boshi * b.stU * (1 + (se.stoneMargin || 0) / 100)); b.subtotal = b.stone; }
    out.tower = t; out.fence = f; out.boshi = b;
    out.total = t.subtotal + (f ? f.subtotal : 0) + (b ? b.subtotal : 0);
    return out;
  }

  // ── 自動で 設計する（案を 並べる）──
  // 外柵 × 石塔 の 組を 1 つずつ 計算して、収まるか（✓ ok・⚠ adjust・✕ ng）と 何 mm かを 出す。石塔の 大きさは 勝手に 変えない
  //（奥行の 伸び縮みを 持つ セットだけ、外柵の 置き場所に 合わせて 奥行を 変える 案を 出す）
  // opts = { towers:[鍵…]（なければ 全部）, fences:[鍵…] }
  function footprint(res, cg){
    var b = null; Object.keys(res.boxes).forEach(function(k){ var p = res.parts[k], x = res.boxes[k]; if ((p.cg === 'tower') !== (cg === 'tower')) return;
      if (!b) b = { x0:x.x0, x1:x.x1, z0:x.z0, z1:x.z1 }; else { b.x0 = Math.min(b.x0, x.x0); b.x1 = Math.max(b.x1, x.x1); b.z0 = Math.min(b.z0, x.z0); b.z1 = Math.max(b.z1, x.z1); } });
    return b;
  }
  function autoDesign(data, st, opts){
    opts = opts || {};
    var TV = data.partsData.TOWER_VARIANTS || {}, FV = data.partsData.FENCE_VARIANTS || {};
    var towers = opts.towers || Object.keys(TV).filter(function(k){ return k !== 'none'; });
    var fences = opts.fences || Object.keys(FV).filter(function(k){ return k !== 'none'; });
    var out = [];
    towers.forEach(function(tk){ fences.forEach(function(fk){
      var t = TV[tk], f = FV[fk]; if (!f) return; t = t || { label:'石塔 なし', parts:{} };
      var fs = f.set, ts = t.set, pl = fs && fs.place && fs.place.tower;
      if (fs && TV[tk] && !ts) return; // 外柵の セットには セットの 石塔だけ 置ける（置き場所が 決まって いる ため）
      var s2 = clone(st); s2.sel.tower = tk; s2.sel.fence = fk; s2.site.adj = 0; s2.fit = clone(st.fit || {});
      var lv = 0, notes = [], changes = [], dD = 0;
      function say(l, m){ lv = Math.max(lv, l); notes.push({ lv:l, msg:m }); }
      // 外柵の セット：範囲（fit）の 中で 敷地に 合わせる。範囲を 越えたら ✕ と 何 mm
      if (fs && fs.size && fs.fit) {
        var F = fs.fit, c = fitCur(fs, st), LB = { W:'間口', D:'奥行', H:'腰石の 高さ' }, FL = { W:'w', D:'d', H:'h' };
        [['W', s2.site.W], ['D', s2.site.D]].forEach(function(a){
          var k = a[0], to = a[1], R = F[k];
          if (!R.auto) {
            var df = r1(to - c[k]);
            if (df < 0) say(2, '設置寸法が 足りない：' + LB[k] + ' ' + (-df) + ' mm（外柵の ' + LB[k] + 'は 自動で 変えない 設定）');
            else if (df > 0) say(1, '設置寸法が 余る：' + LB[k] + ' ' + df + ' mm（外柵の ' + LB[k] + 'は 自動で 変えない 設定）');
            return;
          }
          if (to < R.min) { say(2, '外柵の ' + LB[k] + 'は ' + R.min + ' から（設置寸法が ' + r1(R.min - to) + ' mm 足りない）→ 最小を 直すか、別の 外柵'); to = R.min; }
          else if (to > R.max) { say(2, '外柵の ' + LB[k] + 'は ' + R.max + ' まで（' + r1(to - R.max) + ' mm 足りない）→ 最大を 直すか、別の 外柵'); to = R.max; }
          c[k] = to;
        });
        ['W', 'D', 'H'].forEach(function(k){ var d = r1(c[k] - F[k].std); if (!d) return;
          var sb = k === 'D' ? stepOf(f) : null;   // 奥行は 階段で 受ける（階段と それを またぐ 石が 伸びる）
          var gn = Object.keys(F.parts).filter(function(pk){ var q = f.parts[pk]; if (!q) return false; if (sb != null) { var a = q.setAt || {}; return (/^階段/.test(q.name || '') && a.z <= 1) || (a.z < sb - 1 && a.z + q.d > sb + 1); } return F.parts[pk][FL[k]]; }).map(function(pk){ return f.parts[pk].name; });
          changes.push('外柵 ' + LB[k] + ' ' + F[k].std + ' → ' + c[k] + (gn.length ? '（' + gn.join('・') + ' ' + (d > 0 ? '+' : '') + d + '）' : '')); });
        s2.fit[fs.id] = c; dD = r1(c.D - F.D.std);
      } else if (fs && fs.size) {
        var dW = r1(s2.site.W - fs.size.W), dD0 = r1(s2.site.D - fs.size.D);
        if (dW < 0 || dD0 < 0) say(2, '設置寸法が 足りない：' + (dW < 0 ? '間口 ' + (-dW) + ' mm ' : '') + (dD0 < 0 ? '奥行 ' + (-dD0) + ' mm' : '') + '（外柵 ' + fs.size.W + '×' + fs.size.D + '）');
        else if (dW > 0 || dD0 > 0) say(1, '設置寸法が 余る：' + (dW > 0 ? '間口 ' + dW + ' mm ' : '') + (dD0 > 0 ? '奥行 ' + dD0 + ' mm' : '') + '（この 外柵は 伸びない）');
      }
      // 外柵の セットが ない 石塔の セット：敷地に 接する 部材（芝台）を 敷地の 大きさに（v0.8.148）
      if (!fs && ts && ts.size && tk !== 'none') {
        var AA = areaOf(st), sw = AA ? AA.W : s2.site.W, sdd = AA ? AA.D : s2.site.D; s2.tfit = clone(st.tfit || {}); s2.tfit[ts.id] = { W:sw, D:sdd };   // v0.8.241 石塔設置エリアが あれば その 大きさ
        var TE = towerExtSt(t, st) || { W:ts.size.W, D:ts.size.D };
        if (sw !== TE.W || sdd !== TE.D) changes.push('石塔 ' + TE.W + '×' + TE.D + ' → ' + sw + '×' + sdd + (AA ? '（石塔設置エリアに' : '（設置寸法に') + ' 接する 部材の 大きさを 変え、ほかは 真ん中に ついて 動く）');
      }
      // 石塔の 奥行：外柵の 置き場所（後ろ z・前の 限り front）に 入るか。入らなければ 伸び縮みの ある セットだけ 縮める（伸ばしは しない）
      var sd = ts && ts.stretch && ts.stretch.depth, wj = null;
      // 石塔設置枠（2026-12-05 本人）：枠＝外柵の 内側、石塔ごとの 必要な 奥行と 比べる。小さい 石塔は 伸ばさない・塔婆立なしは 腰石後へ のせる・
      // 最小設置奥行までは 芝台を 縮める・それでも 入らない ときは 非推奨（選べる）と 足りない 量
      if (pl && ts && ts.size) {
        s2.wfit = clone(s2.wfit || {}); delete s2.wfit[ts.id];
        var r0 = compute(data, s2), nd = towerNeed(data, s2, tk); wj = wakuJudge(r0.waku, nd);
        if (wj) {
          if (wj.wide) say(1, '石塔の 横 ' + nd.wd + ' が 石塔設置枠の 横 ' + r0.waku.W + ' より ' + wj.wide + ' mm 広い');
          if (wj.narrow) say(1, '石塔の 横 ' + nd.wd + ' が 石塔設置枠の 横 最小 ' + r0.waku.wmin + ' より ' + wj.narrow + ' mm 狭い');
          if (wj.lv === 2) say(2, '石塔 非推奨：' + wj.short + ' mm 長い（必要な 奥行 ' + wj.need + (wj.min < wj.need ? '・最小 ' + wj.min : '') + '・石塔設置枠 ' + (r0.waku.ext ? r0.waku.ext.D + (r0.waku.rule ? '（最大）' : '（腰石後の 上まで）') : r0.waku.D) + '）');
          else {
            if (wj.back || wj.shrink) s2.wfit[ts.id] = { back:wj.back || 0, D:wj.shrink ? r1((towerExtSt(t, st) || ts.size).D - wj.shrink) : 0 };
            if (wj.back) { var ty = Infinity; Object.keys(t.parts || {}).forEach(function(k){ var b = r0.boxes[k]; if (b) ty = Math.min(ty, b.y0); });
              changes.push('石塔を 後ろへ ' + wj.back + ' mm（塔婆立なし：腰石後の 上に のせる）');
              if (isFinite(ty) && Math.abs(ty - (r0.waku.ybase != null ? r0.waku.ybase : r0.waku.y)) > 0.5) say(1, '石塔の 底 ' + r1(ty) + ' と 腰石後の 上 ' + r0.waku.y + ' が ' + r1(Math.abs(ty - r0.waku.y)) + ' mm ちがう（高さを 確かめて）'); }
            if (wj.shrink) changes.push('石塔の 奥行 ' + wj.need + ' → ' + r1(wj.need - wj.shrink) + '（石塔設置枠 に 入れる・最小 ' + wj.min + '）');
            if (!wj.back && !wj.shrink && wj.waku - wj.need > 0.5) notes.push({ lv:0, msg:'石塔設置枠 ' + wj.waku + ' に ' + r1(wj.waku - wj.need) + ' mm 余裕（必要な 奥行 ' + wj.need + '）' });
          }
        }
      }
      if (!wj && pl && ts && ts.size && pl.front != null) {
        // 前に ある 拝石（外柵では 拝石台の 上に のる）は 石塔の 奥行に 入れない
        var hz = ts.size.D, fp = Object.keys(t.parts || {}).filter(function(k){ return /^拝石(?!台)/.test(t.parts[k].name || ''); })[0];
        var hd = fp && fs.fit && Object.keys(f.parts || {}).some(function(k){ return /^拝石台/.test(f.parts[k].name || ''); }) ? t.parts[fp].d : 0;
        var avail = r1(pl.z + dD - pl.front + hd), std = sd && sd.std || hz;
        if (std > avail) {
          var lo = sd && sd.min != null ? sd.min : std;
          if (sd && avail >= lo) { s2.site.adj = r1(avail - std); var gn2 = (sd.grow || []).map(function(g){ var k = String(g).split('.')[0]; return t.parts[k] ? t.parts[k].name : k; });
            changes.push('石塔 奥行 ' + std + ' → ' + avail + '（' + gn2.join('・') + ' ' + r1(avail - std) + '）'); }
          else say(2, '石塔の 奥行が ' + r1(std - avail) + ' mm 長い（置ける 奥行 ' + avail + '）');
        } else if (std < avail) notes.push({ lv:0, msg:'石塔の 前に ' + r1(avail - std) + ' mm 空き' });
      }
      if (pl && ts && ts.size) {
        if (pl.w_max != null && ts.size.W > pl.w_max) say(2, '石塔の 幅が ' + r1(ts.size.W - pl.w_max) + ' mm 広い（' + pl.w_max + ' まで）');
        if (pl.w_min != null && ts.size.W < pl.w_min) say(2, '石塔の 幅が ' + r1(pl.w_min - ts.size.W) + ' mm 狭い（' + pl.w_min + ' から）');
      }
      var res = compute(data, s2), isT = function(k){ return res.parts[k].cg === 'tower'; };
      // 石塔と 外柵の 重なり＝収まらない（何 mm）。石塔 どうし・外柵 どうしの 重なりは 元の データの くせ（⚠）
      var cross = res.hits.filter(function(h){ return isT(h.a) !== isT(h.b); }), inner = res.hits.length - cross.length;
      if (cross.length) { var w = cross.slice().sort(function(x, y){ return Math.min(y.ox, y.oz) - Math.min(x.ox, x.oz); })[0];
        say(2, '石塔と 外柵が ' + cross.length + ' か所 重なる（いちばん 大きいのは ' + w.nameA + '↔' + w.nameB + '：' + (w.oz <= w.ox ? '奥行 ' + w.oz : '横 ' + w.ox) + ' mm）'); }
      if (inner) say(1, '元の データの 中で 重なる 所が ' + inner + ' か所（部材の 置き方を 見直す 必要）');
      (res.notes || []).forEach(function(m){ say(1, m); });
      (res.ng || []).forEach(function(m){ say(2, m); });
      (res.chg || []).forEach(function(m){ changes.push(m); });
      // 石塔が 外柵の 外へ はみ出すか（何 mm）
      var ft = footprint(res, 'tower'), ff = footprint(res, 'fence');
      if (ft && ff) { var ov = Math.max(ff.x0 - ft.x0, ft.x1 - ff.x1, ff.z0 - ft.z0, ft.z1 - ff.z1);
        if (ov > 0.5) say(2, '石塔が 外柵の 外へ ' + r1(ov) + ' mm はみ出す'); }
      var sg = saiGroups(res);
      out.push({ tower:tk, fence:fk, label:(f.label || fk) + ' ＋ ' + (t.label || tk || '石塔 なし'), lv:lv, notes:notes, changes:changes, fit:fs && fs.fit ? s2.fit[fs.id] : null, fenceId:fs && fs.fit ? fs.id : '', tfit:s2.tfit && ts ? s2.tfit[ts.id] || null : null, wfit:wj && s2.wfit ? s2.wfit[ts.id] || null : undefined, waku:wj, towerId:ts ? ts.id : '', adj:s2.site.adj || 0, sai:sg.tower + sg.fence, hits:res.hits.length, cur:tk === st.sel.tower && fk === st.sel.fence });
    }); });
    out.sort(function(a, b){ return a.lv - b.lv || (b.cur ? 1 : 0) - (a.cur ? 1 : 0) || a.sai - b.sai; });
    return out;
  }

  // ── 保存の 形（kumitate/1）──
  function newState(data){
    var first = function(kind, pref){ var v = variants(data, kind); return v[pref] ? pref : Object.keys(v)[0]; };
    return { schema:'kumitate/1', name:'', sel:{ tower:first('tower', 'wa_8sun'), fence:first('fence', 'design1'), boshi:first('boshi', 'none'), toba:first('toba', 'none'), crypt:'' },
      site:{ W:1500, D:1800, domeH:330, domeT:150, adj:0 }, over:{}, shapes:{}, stone:{ tower:'', fence:'', boshi:'' } };
  }

  return { SHAKU:SHAKU, sai:sai, shapeSize:shapeSize, growOf:growOf, setSize:setSize, glOf:glOf, fixJoints:fixJoints, evalExpr:evalExpr, formula:formula, KINDS:KINDS, variants:variants, gather:gather, pos:pos,
    applyDim:applyDim, applyPos:applyPos, towerNeed:towerNeed, wakuJudge:wakuJudge, areaOf:areaOf, areaOfK:areaOfK, tobaLim:tobaLim, jointOf:jointOf, addSets:addSets, normFit:normFit, towerExt:towerExt, towerExtSt:towerExtSt, fitMove:fitMove, fitCur:fitCur, setSelId:setSelId, setToVariant:setToVariant, interferences:interferences, compute:compute, placeFree:placeFree, shapeOver:shapeOver, solidBox:solidBox, cutStarts:cutStarts, anchorHoles:anchorHoles, stripAnc:stripAnc, oriSize:oriSize, oriPt:oriPt, frameOf:frameOf, framePt:framePt, rotY:rotY, nochkOf:nochkOf, autoDesign:autoDesign, saiGroups:saiGroups, estimate:estimate, newState:newState };
})();
if (typeof module !== 'undefined') module.exports = KM;
