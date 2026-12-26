// 石の 図面（zumen.html）：2D の 図を 指して 言葉で 直す（AI・v0.9.237）
// 本人（2026-12-26）「2次元の絵を指して、指示することはできますか／不具合的なものを直す、寸法を指示して、数値を変更したモデルを作る」→ 案 OK
//   ［並べる］の 左の 2D で 寸法・文字・線を［◎ 指す］。寸法の 数（op dim）は、寸法の 両端が 何か（外の端・穴の まん中・削りの 端・手順・面）を アプリが 調べて 3D の 形を 直す
//   図だけの 直し（離す・字・消す）は 図（D）を じかに 直し、直した 所を 覚える（PT＝[{ k, id, a:前, b:後 }]）→［やめる］・Ctrl+Z で 戻す
// D・V・cv・dimGeom などは zumen.html の もの。K＝zumen-3dedit.js が 渡す もの、B＝zumen-kotoba.js の 中の 仕事
export function create2(K, B){
  var ctx = K.ctx, DI = null, BENT = {}, NMV = { front:'正面図', side:'右側面図', top:'平面図', back:'背面図', left:'左側面図', bottom:'下面図' }, EPS = 0.7;
  var r1 = function(x){ return Math.round(x * 10) / 10; }, ENDN = [['左の端', '右の端'], ['前の端', '後ろの端'], ['下の端', '上の端']], AXN = ['左右', '前後', '上下'];
  function has(){ return typeof D !== 'undefined' && document.body.classList.contains('d3s') && PD && PD.mod && PD.mod.camOf; }
  function views(){ var o = {}; D.ents.forEach(function(e){ if (e.pv && SK_HV[e.pv] && !e.iso) o[e.pv] = 1; }); return Object.keys(o); }
  function maps(){ var M = {}; views().forEach(function(v){ try { var m = d3ViewMap(v); if (m) M[v] = m; } catch (e) {} }); return M; }
  function viewAt(M, ps, t){ return Object.keys(M).filter(function(v){ var E = M[v].E; return ps.every(function(q){ return q.x >= E.x0 - t && q.x <= E.x1 + t && q.y >= E.y0 - t && q.y <= E.y1 + t; }); })[0] || null; }
  function val(d){ return dimGeom(d).val; }

  // ── 寸法の 端が 何か ── { k:'out'|'fig'|'step'|'pp'|'face', … , nm } と 今の 場所 co(end)
  function endOf(v, m, i, c, q){ var g = B.geo(), near = function(a, b){ return Math.abs(a - b) < EPS; }, L, face = function(x){ return m && Math.abs(m.dt(x, m.cam.d)) > 0.99; }, pick = function(X, at){ if (X.length < 2) return X; var s = X.filter(function(x){ var w = m.to(at(x)); return Math.hypot(w.x - q.x, w.y - q.y) < 1.5; }); return s.length ? s : X; };
    var out = near(c, g.B[0][i]) ? 0 : near(c, g.B[1][i]) ? 1 : -1; if (out >= 0) return { k:'out', w:out, nm:ENDN[i][out] };
    var nf = { top:[0, 0, 1], front:[0, 1, 0], side:[1, 0, 0] };
    L = g.G.filter(function(x){ return !x.cor && near(x.at[i], c) && ({ top:[0, 1], front:[0, 2], side:[1, 2] })[x.f].indexOf(i) >= 0; }); var Lf = L.filter(function(x){ return face(nf[x.f]); }); if (Lf.length) L = Lf; L = pick(L, function(x){ return x.at; });
    if (L.length) return { k:'fig', w:'c', L:L.map(ref), nm:L.map(function(x){ return x.nm; }).join('と') + 'のまん中' };
    L = g.S.filter(function(s){ return s.box && one(s) && inPlane(s, i) && near(mid(s, i), c); }); L = pick(L, function(s){ return [0, 1, 2].map(function(j){ return mid(s, j); }); });
    if (L.length) return { k:'step', w:'c', L:L.map(function(s){ return s.i; }), nm:L.map(function(s){ return s.nm; }).join('と') + 'のまん中' };
    var pf = profEnd(v, m, i, c, q); if (pf && pf.on) return pf;   // 外形の 角の ちょうど 上に ある 端は 外形
    for (var w = 0; w < 2; w++) { L = g.G.filter(function(x){ return near(x.box[w][i], c) && !near(x.box[w][i], g.B[w][i]); }); if (L.length) { L = L.slice(0, 1).concat(L.slice(1).filter(function(x){ return x.f === L[0].f && x.a === L[0].a; })); return { k:'fig', w:w, L:L.map(ref), nm:L.map(function(x){ return x.nm; }).join('と') + 'の' + ENDN[i][w].replace('の端', '') + 'のふち' }; } }
    L = g.S.filter(function(s){ if (s.op.t !== 'pp' || s.op.off || s.op.bad || s.op.d === 'thru') return false; var F = K.plFrame(s.op.pl); return Math.abs(F.n[i]) > 0.99 && near(F.o[i] + F.n[i] * K.ev(s.op.d), c); }); if (L.length) return { k:'pp', L:[L[0].i], nm:L[0].nm + 'の面' };
    for (w = 0; w < 2; w++) { L = g.S.filter(function(s){ return s.box && one(s) && near(s.box[w][i], c); }); if (L.length) return { k:'step', w:w, L:[L[0].i], nm:L[0].nm + 'のふち' }; }
    if (pf) return pf;
    L = g.F.filter(function(f){ return f.flat && Math.abs(f.n[i]) > 0.999 && near(f.at[i], c) && !B.stepOf(f); }); if (L.length) return { k:'face', L:L.map(function(f){ return { n:f.n.slice(), at:f.at.slice() }; }), nm:L.map(function(f){ return f.nm; }).slice(0, 2).join('と') };
    return null; }
  // 外形（正面図・側面図の 線＝views.front.out・side.out）の 段・曲線の 角。f＝どの 外形・q＝点の 何番目の 数か・L＝同じ 所の 点の 番号
  var PAX = { front:[0, 2], side:[1, 2], top:[0, 1] }, SEE = { front:['front'], back:['front'], side:['side'], left:['side'], top:['top', 'front', 'side'], bottom:['top', 'front', 'side'] };
  function outs(){ var m = ctx.getM(), s = m.BZ.scaleViews(K.view(), m.W, m.D, m.H), o = {}; ['front', 'side', 'top'].forEach(function(f){ if (s[f] && s[f].out) o[f] = s[f].out; }); return o; }
  function profEnd(v, m, i, c, q){ var O = outs(), r = null, S = ctx.getM(), j, cj = null; if (K.view().lathe) return null;
    SEE[v].forEach(function(f){ var P = O[f], a = PAX[f].indexOf(i), b = 1 - a; if (r || !P || a < 0) return; var dv = Math.min.apply(null, P.map(function(p){ return Math.abs(p[a] - c); })); if (dv > 0.3) return; var c1 = P.filter(function(p){ return Math.abs(Math.abs(p[a] - c) - dv) < 1e-9; })[0][a];
      j = PAX[f][b]; ['x', 'y'].forEach(function(k){ var u = m.cam[k][j]; if (Math.abs(u) > 0.99) cj = (q[k] - m.to([0, 0, 0])[k]) / u; });
      var N = P.map(function(p, n){ return n; }).filter(function(n){ return Math.abs(P[n][a] - c1) < 0.05; }), near = cj == null || i === 2 ? N[0] : N.slice().sort(function(x, y){ return Math.abs(P[x][b] - cj) - Math.abs(P[y][b] - cj); })[0];
      r = { k:'prof', f:f, a:a, L:run(P, near, a), nm:i === 2 ? '下から' + r1(c1) + 'の段' : ENDN[i][c1 < (i ? S.D / 2 : 0) ? 0 : 1].replace('の端', '') + '側の' + (P[near][1] < 0.05 ? '下の角' : P[near][1] > S.H - 0.05 ? '上の角' : '角（下から' + r1(P[near][1]) + '）'), on:cj != null && Math.abs(P[near][b] - cj) < 1 }; if (f === 'top') r.nm = '平面の' + ENDN[i][c1 < (i ? S.D / 2 : 0) ? 0 : 1].replace('の端', '') + '側の角'; });
    return r; }
  // n の 点と 続けて 同じ 数の 点
  function run(P, n, a){ var N = P.length, L = [n], k; for (k = 1; k < N && Math.abs(P[(n + k) % N][a] - P[n][a]) < 0.05; k++) L.push((n + k) % N); for (k = 1; k < N && L.length < N && Math.abs(P[(n - k + N) % N][a] - P[n][a]) < 0.05; k++) L.unshift((n - k + N) % N); return L; }
  // 左右（前後）の 反対側に 同じ 形の 角が あれば その 点の 番号
  function mirror(P, L, a, S){ var R = []; return L.every(function(n){ var c = (a.i === 0 ? 0 : S.D) - P[n][a.a], b = 1 - a.a, k = -1; P.forEach(function(p, x){ if (Math.abs(p[a.a] - c) < 0.1 && Math.abs(p[b] - P[n][b]) < 0.1) k = x; }); if (k < 0) return false; R.push(k); return true; }) && !R.some(function(n){ return L.indexOf(n) >= 0; }) ? R : null; }
  // 角を s だけ 動かす：高さは 正面と 側面の 同じ 高さの 点を ぜんぶ、横は その 角と 反対側。となりの 角までの 曲線は 伸び縮みで つなぐ
  function profMove(e, i, s){ var bent = false; B.step(function(u){ B.rebase(); var V = K.view(), S = ctx.getM(), J = [], c0 = V[e.f].out[e.L[0]][e.a], RD = function(x){ return Math.round(x * 1000) / 1000; }, kn = [];
      DI && DI.L.forEach(function(x){ if (x.ax === i && x.e) x.e.forEach(function(q){ if (q && q.k === 'prof') { q.L.forEach(function(n){ var p = V[q.f].out[n]; if (p) kn.push([p[q.a], p[1 - q.a], q.f]); }); } }); });
      if (i === 2) ['front', 'side'].forEach(function(f){ var P = V[f] && V[f].out; if (!P) return; var done = {}; P.forEach(function(p, n){ if (Math.abs(p[1] - c0) > 0.05 || done[n]) return; var L = run(P, n, 1); L.forEach(function(k){ done[k] = 1; }); J.push({ P:P, a:1, L:L, s:s }); }); });
      else { var P0 = V[e.f].out, M2 = mirror(P0, e.L, { a:e.a, i:i }, S); J.push({ P:P0, a:e.a, L:e.L, s:s }); if (M2) J.push({ P:P0, a:e.a, L:run(P0, M2[0], e.a), s:-s }); }
      J.forEach(function(q){ q.O = q.P.map(function(p){ return p.slice(); }); }); var hi = i === 0 ? S.W / 2 : i === 1 ? S.D : S.H, lo = i === 0 ? -hi : 0;
      J.forEach(function(q){ var O = q.O, N = O.length, a = q.a, c = O[q.L[0]][a], z = c + q.s, set = {}; q.L.forEach(function(n){ set[n] = 1; }); if (z < lo - 0.01 || z > hi + 0.01) throw new Error('石の 外に 出ます');
        var knot = function(n){ var A = O[(n - 1 + N) % N], p = O[n], C = O[(n + 1) % N], t = Math.abs(Math.atan2((p[0] - A[0]) * (C[1] - p[1]) - (p[1] - A[1]) * (C[0] - p[0]), (p[0] - A[0]) * (C[0] - p[0]) + (p[1] - A[1]) * (C[1] - p[1]))); return t > 0.6 || (p[a] - A[a]) * (C[a] - p[a]) <= 1e-9 || kn.some(function(k){ if (i === 2) return Math.abs(k[0] - p[a]) < 0.05; return k[2] === e.f && Math.abs(k[1] - p[1 - a]) < 0.05 && (Math.abs(k[0] - p[a]) < 0.05 || Math.abs((i ? S.D : 0) - k[0] - p[a]) < 0.05); }); };
        [1, -1].forEach(function(d){ var n = d > 0 ? q.L[q.L.length - 1] : q.L[0], Q = [], k; n = (n + d + N) % N; while (!knot(n) && Q.length < N && !set[n]) { Q.push(n); n = (n + d + N) % N; } k = O[n][a];
          if (!set[n] && Math.abs(c - k) > 0.05 && (z - k) * (c - k) < 0.01) throw new Error('となりの 段を 越えます（そこまで ' + r1(Math.abs(c - k)) + ' mm）');
          Q.forEach(function(x){ if (Math.abs(c - k) > 0.05) q.P[x][a] = RD(k + (O[x][a] - k) * (z - k) / (c - k)); }); }); });
      J.forEach(function(q){ q.L.forEach(function(n){ q.P[n][q.a] = RD(q.O[n][q.a] + q.s); }); });
      J.map(function(q){ return q.P; }).filter(function(P, n, L){ return L.indexOf(P) === n; }).forEach(function(P){ var n = arcs(J.filter(function(q){ return q.P === P; })[0].O, P, S.W / 2); if (V.bow && V.bow.arch > 0 && V.front.out === P && n.some(function(k){ return Math.abs(k[0] - V.bow.arch) < 0.7; })) V.bow.arch = RD(n.filter(function(k){ return Math.abs(k[0] - V.bow.arch) < 0.7; })[0][1]); });   // 天端の 弓形（bow.arch＝左右の 端で 下がる mm）も 合わせる
      J.forEach(function(q){ if (cross(q.P) && !cross(q.O)) throw new Error('外形の 線が 重なります'); });
      bent = J.some(function(q){ return q.P.some(function(p, n){ return !J.some(function(k){ return k.P === q.P && k.L.indexOf(n) >= 0; }) && Math.hypot(p[0] - q.O[n][0], p[1] - q.O[n][1]) > 0.05; }); });
      if (i === 2) { var h = function(y){ return Math.abs(y - c0) < 0.05 ? RD(y + s) : y; }; if (V.kobako) { V.kobako.y0 = h(V.kobako.y0); V.kobako.y1 = h(V.kobako.y1); } ((V.top || {}).cuts || []).forEach(function(k){ k.y0 = h(k.y0); k.y1 = h(k.y1); }); }
      V.rev = (V.rev || 0) + 1; B.refit(u); });
    var c1 = co(e, i); if (!B.geo().FA.some(function(f){ return Math.abs(f.b[0][i] - c1) < 0.3 || Math.abs(f.b[1][i] - c1) < 0.3; })) throw new Error('3D の 形が その 数に なりません'); return bent; }
  // 角から 角まで が 1 つの 円弧だった 所（弓形の 上など）は、直した あとも 1 つの 円弧に（伸び縮みの ままだと だ円に なり 3D の 面が 分かれる）
  function circ(a, b, c){ var d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-6) return null; var q = function(p){ return p[0] * p[0] + p[1] * p[1]; }, x = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / d, y = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / d; return { x:x, y:y, r:Math.hypot(a[0] - x, a[1] - y) }; }
  function arcs(O, P, hw){ var N = O.length, cn = [], A0 = [], sg = function(c){ return c.r > hw ? c.r - Math.sqrt(c.r * c.r - hw * hw) : -1; }; O.forEach(function(p, n){ var A = O[(n - 1 + N) % N], C = O[(n + 1) % N], t = Math.atan2((p[0] - A[0]) * (C[1] - p[1]) - (p[1] - A[1]) * (C[0] - p[0]), (p[0] - A[0]) * (C[0] - p[0]) + (p[1] - A[1]) * (C[1] - p[1])), l0 = Math.hypot(p[0] - A[0], p[1] - A[1]), l1 = Math.hypot(C[0] - p[0], C[1] - p[1]); if (Math.abs(t) > 0.3 || t < -0.005 || Math.max(l0, l1) > Math.min(l0, l1) * 2.5) cn.push(n); });
    cn.forEach(function(a, w){ var b = cn[(w + 1) % cn.length], m = (b - a + N) % N, R = [], k; if (m < 4 || Math.abs(O[a][0] - O[b][0]) > 0.1 && Math.abs(O[a][1] - O[b][1]) > 0.1) return; for (k = 0; k <= m; k++) R.push((a + k) % N); if (R.every(function(n){ return Math.hypot(O[n][0] - P[n][0], O[n][1] - P[n][1]) < 1e-6; })) return; var h = R[Math.round(m / 2)], z = R[m], c0 = circ(O[a], O[h], O[z]); if (!c0 || R.some(function(n){ return Math.abs(Math.hypot(O[n][0] - c0.x, O[n][1] - c0.y) - c0.r) > 0.1; })) return; var c1 = circ(P[a], P[h], P[z]); if (!c1) return; A0.push([sg(c0), sg(c1)]);
      var an = function(c, p, t0){ var t = Math.atan2(p[1] - c.y, p[0] - c.x) - t0; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return t; }, u0 = Math.atan2(O[h][1] - c0.y, O[h][0] - c0.x), u1 = Math.atan2(P[h][1] - c1.y, P[h][0] - c1.x), k0 = [an(c0, O[a], u0), an(c0, O[z], u0)], k1 = [an(c1, P[a], u1), an(c1, P[z], u1)];
      R.slice(1, -1).forEach(function(n){ if (n === h) return; var t = an(c0, O[n], u0), j = R.indexOf(n) < R.indexOf(h) ? 0 : 1, f = u1 + t / k0[j] * k1[j]; P[n][0] = Math.round((c1.x + c1.r * Math.cos(f)) * 1000) / 1000; P[n][1] = Math.round((c1.y + c1.r * Math.sin(f)) * 1000) / 1000; }); }); return A0; }
  function cross(P){ var N = P.length, o = function(a, b, c){ return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }; for (var i = 0; i < N; i++) for (var j = i + 2; j < N; j++) { if (!i && j === N - 1) continue; var a = P[i], b = P[i + 1], c = P[j], d = P[(j + 1) % N]; if (o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6) return true; } return false; }
  // 両端が 左右（前後）の 反対どうし（例 224）
  function pair(E, i){ var S = ctx.getM(), P, m; if (i === 2 || E[0].k !== 'prof' || E[1].k !== 'prof' || E[0].f !== E[1].f) return false; P = outs()[E[0].f]; m = mirror(P, E[1].L, { a:E[1].a, i:i }, S); return !!m && Math.abs(P[E[0].L[0]][E[0].a] - P[m[0]][E[0].a]) < 0.1; }
  function sym(e, i){ if (e.k !== 'prof' || i === 2) return ''; return mirror(outs()[e.f], e.L, { a:e.a, i:i }, ctx.getM()) ? i ? '（前後とも）' : '（左右とも）' : ''; }
  function ref(x){ return { f:x.f, a:x.a, j:x.j }; }
  function one(s){ return (s.op.t === 'cut' || s.op.t === 'ext') && s.op.sk && s.op.sk.length === 1 && s.op.sk[0].c && !s.op.skRef && !s.op.rg; }
  function inPlane(s, i){ return Math.abs(K.plFrame(s.op.pl).n[i]) < 0.5; }
  function mid(s, j){ return (s.box[0][j] + s.box[1][j]) / 2; }
  function figNow(r){ return B.geo().G.filter(function(x){ return x.f === r.f && x.a === r.a && x.j === r.j; })[0]; }
  function faceOf(o, i){ var b = null, bd = 60; B.geo().F.forEach(function(f){ if (!f.flat || f.n[0] * o.n[0] + f.n[1] * o.n[1] + f.n[2] * o.n[2] < 0.999) return; var d = Math.hypot.apply(null, [0, 1, 2].filter(function(j){ return j !== i; }).map(function(j){ return f.at[j] - o.at[j]; })); d += Math.abs(f.at[i] - o.at[i]) * 0.2; if (d < bd) { bd = d; b = f; } }); return b; }
  function co(e, i){ var g = B.geo(), x; if (!e || !g) return null; if (e.k === 'prof') { x = outs()[e.f]; return x && x[e.L[0]] ? x[e.L[0]][e.a] : null; } if (e.k === 'out') return g.B[e.w][i]; if (e.k === 'fig') { x = figNow(e.L[0]); return x ? e.w === 'c' ? x.at[i] : x.box[e.w][i] : null; }
    if (e.k === 'step') { x = g.S[e.L[0]]; return x && x.box ? e.w === 'c' ? mid(x, i) : x.box[e.w][i] : null; } if (e.k === 'pp') { x = g.S[e.L[0]]; if (!x || x.op.t !== 'pp') return null; var F = K.plFrame(x.op.pl); return F.o[i] + F.n[i] * K.ev(x.op.d); } x = faceOf(e.L[0], i); return x ? x.at[i] : null; }

  // ── 一覧 ── d＝寸法・t＝文字・l＝線（試しの 前の 図で 作って 覚える）
  function info(){
    if (DI && (DI.hold || DI.ver === VER && DI.sh === B.geo().sh)) return DI; if (!has() || !B.geo()) return null; var M = maps(), L = [], m = ctx.getM();
    D.dims.forEach(function(d){ if (d.frame || !d.a || !d.b || d.layer && !layerOf(d.layer).on) return; var s = String(dimGeom(d).text.s).split('\n')[0].replace(/\s*[（(][\d.]+[）)]\s*$/, ''), x = { id:'d' + d.id, d:d, v0:r1(val(d)), at:[dimGeom(d).text.p.x, 0, dimGeom(d).text.p.y] }, v = d.pv && M[d.pv] ? d.pv : viewAt(M, [d.a, d.b], 3);
      if (d.iso) { var o = [m.W, m.D, m.H].map(function(q, i){ return Math.abs(q - (d.rev ? d.rev.val : x.v0 * (d.k || 1))) < EPS || Math.abs(q - x.v0) < EPS ? i : -1; }).filter(function(i){ return i >= 0; }); x.nm = '立体の絵の寸法' + s; x.iso = 1; if (o.length === 1) { x.ax = o[0]; x.e = [{ k:'out', w:0, nm:ENDN[o[0]][0] }, { k:'out', w:1, nm:ENDN[o[0]][1] }]; x.v0 = r1([m.W, m.D, m.H][o[0]]); } L.push(x); return; }
      x.v = v; x.nm = (v ? NMV[v] + 'の' : '') + '寸法' + s.replace(/　/g, ' ');
      if (v && (d.mode === 'hole' || d.mode === 'dia' || d.mode === 'rad')) { var c = d.mode === 'dia' ? { x:(d.a.x + d.b.x) / 2, y:(d.a.y + d.b.y) / 2 } : d.a, h = holeAt(M[v], c); if (h) x.hole = h; }
      else if (v && (d.mode === 'h' || d.mode === 'v')) { var k = d.mode === 'h' ? 'x' : 'y', u = M[v].cam[k], i = [0, 1, 2].filter(function(j){ return Math.abs(u[j]) > 0.99; })[0]; if (i != null) { var o0 = M[v].to([0, 0, 0]), C = [d.a, d.b].map(function(q){ return (q[k] - o0[k]) / u[i]; }), Q = [d.a, d.b]; if (C[0] > C[1]) { C.reverse(); Q.reverse(); }
        x.ax = i; x.c = C; x.e = C.map(function(c, w){ return endOf(v, M[v], i, c, Q[w]); }); } }
      L.push(x); });
    L.forEach(function(x){ if (x.e && x.e[0] && x.e[1]) { var a = co(x.e[0], x.ax), b = co(x.e[1], x.ax); if (a == null || b == null) x.e = [null, null]; else x.w0 = b - a; } });
    D.ents.forEach(function(e){ if (e.t !== 'text' || e.frame || e.iso || e.sec || !e.s || !visible(e)) return; var v = e.pv && M[e.pv] ? e.pv : null, h = v && /[φΦ⌀深]|\d\s*[×xX]\s*\d/.test(e.s) ? holeAt(M[v], e.p, 120) : null; L.push({ id:'t' + e.id, t:e, v:v, hole:h, nm:(v ? NMV[v] + 'の' : '') + '文字「' + String(e.s).replace(/[\s　]+/g, ' ').slice(0, 20) + '」', at:[e.p.x, 0, e.p.y] }); });
    B.number(L); return DI = { ver:VER, sh:B.geo().sh, L:L, M:M }; }
  function holeAt(m, c, far){ var g = B.geo(), best = null, bd = far || 1.5, nf = { top:[0, 0, 1], front:[0, 1, 0], side:[1, 0, 0] }; g.G.forEach(function(x){ if (Math.abs(m.dt(nf[x.f], m.cam.d)) < 0.99) return; var w = m.to(x.at), d = Math.hypot(w.x - c.x, w.y - c.y); if (d < bd) { bd = d; best = { k:'g', r:ref(x), id:x.id, nm:x.nm }; } });
    g.S.forEach(function(s){ if (!s.box || !one(s) || Math.abs(m.dt(K.plFrame(s.op.pl).n, m.cam.d)) < 0.99) return; var w = m.to([0, 1, 2].map(function(j){ return mid(s, j); })), d = Math.hypot(w.x - c.x, w.y - c.y); if (d < bd) { bd = d; best = { k:'s', i:s.i, id:s.id, nm:s.nm }; } }); return best; }
  function line(e){ if (!e || e.iso || e.frame) return null; var I = info(), M = I && I.M, v = e.pv, b = skBox([e]), m = M && M[v]; if (!m) return null; var w = b.x1 - b.x0, h = b.y1 - b.y0, tp = e.t === 'circle' ? '円 φ' + r1(e.r * 2) : e.t === 'arc' ? '円弧 R' + r1(e.r) : e.t === 'pl' ? '折れ線' : h < 0.3 ? '横線 ' + r1(w) : w < 0.3 ? '縦線 ' + r1(h) : '斜めの線 ' + r1(Math.hypot(w, h));
    // どこの 線か：左下から の mm
    return { id:'l' + e.id, l:e, v:v, nm:NMV[v] + 'の' + (/隠れ/.test(e.layer) ? '点線の' : e.layer === SK_CL ? '中心線の' : '') + tp + '（左から' + r1(b.x0 - m.E.x0) + '・下から' + r1(b.y0 - m.E.y0) + '）', at:[b.x0, 0, b.y0], tx:e.layer }; }
  function byId(id){ if (!/^[dtl]\d/.test(id) || !has()) return null; var I = info(); if (!I) return null; if (id[0] === 'l') return line(D.ents.filter(function(e){ return 'l' + e.id === id; })[0]); return I.L.filter(function(x){ return x.id === id; })[0] || null; }

  // ── ◎ 指す（2D）──
  function hit(ev){ if (!has() || !info()) return null; var r = cv.getBoundingClientRect(), p = S2W(ev.clientX - r.left, ev.clientY - r.top), d = hitDim(p), tol = 6 / V.s, x, i, e; if (d) { x = byId('d' + d.id); return x ? { nm:x.nm, id:x.id, p:null } : null; }
    for (i = D.ents.length - 1; i >= 0; i--) { e = D.ents[i]; if (e.t === 'text' && !e.frame && !e.iso && visible(e) && hitEnt(e, p, 2 / V.s)) { x = byId('t' + e.id); if (x) return { nm:x.nm, id:x.id, p:null }; } }
    var best = null, bl = Infinity; D.ents.forEach(function(q){ if (q.t === 'text' || q.frame || q.iso || q.sec || q.mg || !visible(q) || !hitEnt(q, p, tol)) return; var b = skBox([q]), l = Math.hypot(b.x1 - b.x0, b.y1 - b.y0); if (l < bl) { bl = l; best = q; } }); x = line(best); return x ? { nm:x.nm, id:x.id, p:null } : null; }
  function box(x){ var P0; if (x.d) P0 = textBox(dimGeom(x.d).text); else if (x.t) P0 = textBox(x.t); else return null; return aabb(P0); }
  function aabb(P0){ var b = { x0:Infinity, y0:Infinity, x1:-Infinity, y1:-Infinity }; P0.forEach(function(q){ b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.y0 = Math.min(b.y0, q.y); b.y1 = Math.max(b.y1, q.y); }); return b; }
  function over(c, marks, T){ if (!has()) return; c.save();
    marks.forEach(function(m){ var x = byId(m.id); if (!x) return; c.strokeStyle = m.col; c.fillStyle = m.col; if (x.l) { c.globalAlpha = .85; c.lineWidth = 5; c.beginPath(); pathEnt(c, V, x.l); c.stroke(); return; } var b = box(x), p = W2S(V, { x:b.x0, y:b.y1 }), q = W2S(V, { x:b.x1, y:b.y0 }); c.globalAlpha = .18; c.fillRect(p[0] - 3, p[1] - 3, q[0] - p[0] + 6, q[1] - p[1] + 6); c.globalAlpha = 1; c.lineWidth = 2.5; c.strokeRect(p[0] - 3, p[1] - 3, q[0] - p[0] + 6, q[1] - p[1] + 6); });
    // 試し：形が 変わって 数が 変わる 寸法に「451 → 400」
    if (T && DI) { c.globalAlpha = 1; var th = 13; c.font = '700 ' + th + 'px "Yu Gothic","Meiryo",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      DI.L.forEach(function(x){ if (!x.d || x.iso || D.dims.indexOf(x.d) < 0) return; var n = now(x), tx = n != null && Math.abs(n - x.v0) > 0.05 ? r1(x.v0) + ' → ' + r1(n) : null, mv = !tx && (T.pt || []).some(function(p){ return p.k === 'dim' && p.id === x.d.id; }); if (!tx && !mv) return; var b = box(x), p = W2S(V, { x:b.x0, y:b.y1 }), q = W2S(V, { x:b.x1, y:b.y0 });
        c.strokeStyle = '#d96f12'; c.lineWidth = 2.5; c.strokeRect(p[0] - 3, p[1] - 3, q[0] - p[0] + 6, q[1] - p[1] + 6); if (!tx) return; var w = Math.max(c.measureText(tx).width + 12, q[0] - p[0] + 6), h = Math.max(th * 1.6, q[1] - p[1] + 6), cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2; if (q[1] - p[1] > q[0] - p[0]) { w = c.measureText(tx).width + 12; h = th * 1.6; } c.fillStyle = '#d96f12'; c.fillRect(cx - w / 2, cy - h / 2, w, h); c.fillStyle = '#fff'; c.fillText(tx, cx, cy); }); }
    c.restore(); }
  function now(x){ if (!x.e || !x.e[0] || !x.e[1]) return null; var a = co(x.e[0], x.ax), b = co(x.e[1], x.ax); if (a == null || b == null) return null; return x.v0 + (b - a) - x.w0; }

  // ── 直す ──
  // 寸法の 数 → 形：動かす 端（a＝小さい 側・b＝大きい 側）を 決めて、その 端の 物を 動かす
  function dim(o, x, v, rows){ var u = K.snapU(), e0 = JSON.stringify(x.e || null); BENT = {}; try { dim1(o, x, v, rows); } catch (e) { K.restU(u, 1); B.stale(); x.e = JSON.parse(e0); throw e; } }
  // 曲線の 形が 変わった 図に R の 寸法が あれば 知らせる（R の 数は 図の 寸法で、形から 出て いない）
  function rNote(rows){ Object.keys(BENT).forEach(function(f){ info().L.forEach(function(x){ if (x.d && x.d.mode === 'rad' && !x.hole && !x.iso && (x.v === f) && !rows.some(function(r){ return r[0] === x.nm; })) rows.push([x.nm, '曲線が変わります。数を見直してください', '', '']); }); }); BENT = {}; }
  function dim1(o, x, v, rows){ if (!x.d) throw new Error('寸法では ありません'); if (x.d.rev) throw new Error('改訂の 寸法は 言葉では 直せません');
    if (x.hole) { var f = o.field === 'depth' ? 'depth' : x.d.mode === 'rad' ? 'r' : 'dia', t = B.byId(x.hole.id); if (!t) throw new Error('穴が 見つからない'); var q = { field:f, mode:o.mode, thru:o.thru, value:o.value }; if (x.hole.k === 'g') B.figSet(q, t, v, rows); else B.stepSet(q, t, v, rows); return; }
    if (!x.e) throw new Error(x.iso ? '立体の 絵の この 寸法は 直せません。正面図などの 寸法を 指して ください' : 'この 寸法は 言葉では 直せません（斜めの 寸法など）'); if (!x.e[0] || !x.e[1]) throw new Error('この 寸法が 形の どこを 測って いるか 分かりません（' + (x.e[0] || x.e[1] || { nm:'両端' }).nm + (x.e[0] || x.e[1] ? ' の 反対側' : '') + '）');
    var i = x.ax, cur = r1(now(x)), z = Math.round((o.mode === 'by' ? cur + v : v) * 100) / 100, dl = z - now(x); if (!(z > 0)) throw new Error('数が 0 以下に なります'); if (Math.abs(dl) < 0.01) throw new Error('もう ' + z + ' です');
    var E = x.e, pr = pair(E, i), nm0 = null, w = o.field === 'a' ? 0 : o.field === 'b' ? 1 : null, out = E.map(function(e){ return e.k === 'out'; }); if (out[0] && out[1]) { var m = ctx.getM(); B.size(i, [m.W, m.D, m.H][i] + dl); }
    else if (pr) { w = 1; move(E[1], i, dl / 2); }
    else { if (w == null) { if (out[0]) w = 1; else if (out[1]) w = 0; else throw new Error('どちらを 動かすか 言って ください（' + E[0].nm + '／' + E[1].nm + '）'); } if (out[w]) throw new Error('外の 端では なく ' + E[1 - w].nm + 'を 動かす 寸法です。石の 大きさを 変える ときは その 寸法を 指して ください');
      nm0 = sym(E[w], i); move(E[w], i, w ? dl : -dl); }
    var a1 = now(x); if (a1 == null || Math.abs(a1 - z) > 0.3) throw new Error('言われた 数に なりません（' + (a1 == null ? '端が 無く なる' : r1(a1) + ' に なる') + '）');
    rows.push([x.nm, out[0] && out[1] ? '大きさ' : pr ? (i ? '前後' : '左右') + 'の角を同じだけ動かす' : E[w].nm.replace('のまん中', '').replace(/(上|右|左|正)の?面の/g, '') + 'を動かす' + (nm0 || ''), cur, r1(z)]); rNote(rows); }
  function dirOf(i, s){ return [['left', 'right'], ['front', 'back'], ['down', 'up']][i][s > 0 ? 1 : 0]; }
  function move(e, i, s){ var tmp = [], c0 = co(e, i);
    if (e.k === 'fig') { e.L.forEach(function(r){ var g = figNow(r); if (!g) throw new Error('穴・削りが 見つからない'); if (e.w === 'c') B.figSet({ field:'move', dir:dirOf(i, s), mode:'to' }, g, Math.abs(s), tmp); else figEdge(g, i, e.w, c0 + s, tmp); }); return; }
    if (e.k === 'step') { e.L.forEach(function(n){ var S = B.geo().S[n]; if (e.w === 'c') B.stepSet({ field:'move', dir:dirOf(i, s), mode:'to' }, S, Math.abs(s), tmp); else stepEdge(S, i, e.w, s, tmp); }); return; }
    if (e.k === 'prof') { if (profMove(e, i, s)) BENT[e.f] = BENT[i === 2 ? 'side' : e.f] = 1; return; }
    if (e.k === 'pp') { var S1 = B.geo().S[e.L[0]], F = K.plFrame(S1.op.pl), d = K.ev(S1.op.d) + s * Math.sign(F.n[i]); B.step(function(){ var L = K.view().ops; if (Math.abs(d) < 0.01) L.splice(S1.i, 1); else L[S1.i].d = Math.round(d * 1000) / 1000; }); return; }
    var f = e.L.map(function(q){ return faceOf(q, i); }); if (f.some(function(q){ return !q; })) throw new Error('面が 見つからない'); B.push(f, Math.round(s * Math.sign(f[0].n[i]) * 1000) / 1000); e.L.forEach(function(q){ q.at[i] += s; }); }
  // 図の 穴・削りの ふちを 動かす
  function figEdge(g, i, w, c, tmp){ var AX = { top:[0, 1], front:[0, 2], side:[1, 2] }[g.f], q = AX.indexOf(i), H = ctx.getM().H; if (!g.free) throw new Error(g.nm + 'は 言葉では 直せません（2D の 図で 直して ください）');
    if (q < 0) { if (g.a === 'cuts' && g.f === 'top') { B.figSet(w ? { field:'start', from1:'down', mode:'to' } : { field:'start', from1:'down', mode:'to' }, g, c, tmp); return; } if (g.dp == null) throw new Error(g.nm + 'の この ふちは 動かせません'); B.figSet({ field:'depth', mode:'to' }, g, g.box[1][i] - g.box[0][i] + (w ? 1 : -1) * (c - g.box[w][i]), tmp); return; }
    if (g.R) { B.figSet({ field:'r', mode:'to' }, g, Math.abs(c - g.c[q]), tmp); return; } if (g.dia) throw new Error('丸い 穴は まん中の 寸法か 直径で 直して ください');
    var old = g.box[w][i]; B.step(function(u){ B.rebase(); var h = K.view()[g.f][g.a][g.j], n = 0; h.pts.forEach(function(p){ if (Math.abs(p[q] - old) < 0.3) { p[q] = Math.round(c * 1000) / 1000; n++; } }); if (n < 2 || (w ? c <= g.box[0][i] : c >= g.box[1][i])) throw new Error(g.nm + 'の ふちを そこまで 動かせません'); K.view().rev = (K.view().rev || 0) + 1; B.refit(u); }); }
  function stepEdge(S, i, w, s, tmp){ if (!inPlane(S, i)) { var n = K.plFrame(S.op.pl).n[i], top = S.op.t === 'cut' ? (n > 0 ? 0 : 1) : (n > 0 ? 1 : 0); if (w !== top) throw new Error(S.nm + 'の ふちは 動かせません'); B.stepSet({ field:'depth', mode:'by' }, S, (w ? 1 : -1) * s, tmp); return; }
    if (S.op.sk[0].k !== 'rect') throw new Error('丸い 穴は まん中の 寸法か 直径で 直して ください'); var F = K.plFrame(S.op.pl), kx = Math.abs(F.x[i]) > 0.5; B.stepSet({ field:kx ? 'w' : 'h', mode:'by' }, S, (w ? 1 : -1) * s, tmp); B.stepSet({ field:'move', dir:dirOf(i, s), mode:'to' }, B.geo().S[S.i], Math.abs(s) / 2, tmp); }

  // 図だけの 直し：前と 後を 覚える
  function rec(T, k, o, fn){ var a = JSON.stringify(o); fn(); (T.pt = T.pt || []).push({ k:k, id:o.id, a:a, b:JSON.stringify(o) }); }
  function del(T, x, rows){ var o = x.d || x.t || x.l; if (x.iso) throw new Error('立体の 絵の 寸法は 形から 出ます'); var hd = null; if (x.l && x.l.inner) { var m = info().M[x.v], b = skBox([x.l]); hd = { v:x.v, t:x.l.t, b:[b.x0 - m.E.x0, b.y0 - m.E.y0, b.x1 - m.E.x0, b.y1 - m.E.y0].map(r1) }; if (!D.info) D.info = {}; D.info.hideLn = (D.info.hideLn || []).concat(hd); }
    (T.pt = T.pt || []).push({ k:x.d ? 'dim' : 'ent', id:o.id, a:JSON.stringify(o), b:null, hd:hd }); if (x.d) { D.dims = D.dims.filter(function(q){ return q !== o; }); if (o.a3) { D.info.a3made = (D.info.a3made || []); if (D.info.a3made.indexOf(o.a3) < 0) D.info.a3made.push(o.a3); } } else D.ents = D.ents.filter(function(q){ return q !== o; }); rows.push([x.nm, '消す', '', '']); }
  function text(T, x, s, rows){ s = String(s || '').trim(); if (!s) throw new Error('入れる 字が ありません'); var o = x.t; if (!o) throw new Error('字を 直せるのは 文字だけです。寸法の 数は 形を 変えて 直します'); var a = o.s; rec(T, 'ent', o, function(){ o.s = s; }); rows.push([x.nm, '字', a.replace(/[\s　]+/g, ' '), s]); }
  // 重なりを 離す：寸法線を 外へ（または 言われた 向きへ）少しずつ 動かし、ほかの 字・線と 重ならない 所で 止める
  function spread(T, o, x, v, rows){ if (x.iso) throw new Error('立体の 絵の 寸法は 動かせません'); if (x.l) throw new Error('線は 動かせません（形を 直すか 消します）'); var th = x.d ? dimGeom(x.d).text.h : x.t.h, f = skSheet(), n = f && f.sheet ? f.sheet.n : 1, I = info(), E = x.v && I.M[x.v] ? I.M[x.v].E : null, u, cand = [], q = x.d || x.t, DX = { left:[-1, 0], right:[1, 0], up:[0, 1], down:[0, -1] };
    if (o.dir && !DX[o.dir]) throw new Error('図の 中では 上下左右で 言って ください'); if (x.d && x.d.mode !== 'h' && x.d.mode !== 'v' && x.d.mode !== 'hole' && x.d.mode !== 'rad') throw new Error('この 寸法は 言葉では 動かせません');
    if (o.dir) cand = [DX[o.dir]]; else if (x.d && (x.d.mode === 'h' || x.d.mode === 'v')) { var k = x.d.mode === 'h' ? 'y' : 'x', c = E ? (E[k + '0'] + E[k + '1']) / 2 : x.d.a[k], s = x.d.off[k] >= c ? 1 : -1; cand = [k === 'y' ? [0, s] : [s, 0]]; } else cand = [[0, -1], [0, 1], [1, 0], [-1, 0]];
    var key = x.d ? 'off' : 'p', P0 = { x:q[key].x, y:q[key].y }, tx0 = x.d ? x.d.tx || 0 : 0, along = x.d && o.dir && (x.d.mode === 'h' ? /left|right/ : x.d.mode === 'v' ? /up|down/ : /^$/).test(o.dir), best = null;
    var set = function(c, t){ if (along) q.tx = tx0 + (x.d.mode === 'h' ? c[0] : c[1]) * t; else q[key] = { x:P0.x + c[0] * t, y:P0.y + c[1] * t }; }; (T.pt = T.pt || []); var a = JSON.stringify(q);
    if (v > 0) { set(cand[0], v * n); best = { c:cand[0], t:v * n, n:clash(q, x) }; } else { var c0 = clash(q, x); for (var t = th * 0.5; t <= th * 14 && !(best && best.n === 0); t += th * 0.5) cand.forEach(function(c){ set(c, t); var m = clash(q, x); if (!best || m < best.n) best = { c:c, t:t, n:m }; }); if (!c0 && !o.dir) { set(best.c, 0); if (along) q.tx = tx0; throw new Error(x.nm + 'は 重なって いません'); } if (best.n >= c0 && c0) { set(best.c, 0); throw new Error(x.nm + 'を 離せる 所が 見つかりません'); } }
    set(best.c, best.t); T.pt.push({ k:x.d ? 'dim' : 'ent', id:q.id, a:a, b:JSON.stringify(q) }); var nm = best.c[1] > 0 ? '上へ' : best.c[1] < 0 ? '下へ' : best.c[0] > 0 ? '右へ' : '左へ'; rows.push([x.nm, nm + '離す', '', '紙で ' + r1(best.t / n) + ' mm']); }
  function clash(q, x){ var G = x.d ? dimGeom(q) : null, b = aabb(textBox(G ? G.text : q)), n = 0, g = b.y1 - b.y0 < b.x1 - b.x0 ? (b.y1 - b.y0) * 0.08 : (b.x1 - b.x0) * 0.08; b = { x0:b.x0 + g, y0:b.y0 + g, x1:b.x1 - g, y1:b.y1 - g };
    var hitB = function(o){ return b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0; }, seg = function(A, C, bb){ var dx = C.x - A.x, dy = C.y - A.y, t0 = 0, t1 = 1, ok = [[-dx, A.x - bb.x0], [dx, bb.x1 - A.x], [-dy, A.y - bb.y0], [dy, bb.y1 - A.y]].every(function(p){ if (Math.abs(p[0]) < 1e-9) return p[1] >= 0; var r = p[1] / p[0]; if (p[0] < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); return t0 <= t1; }); return ok; };
    D.dims.forEach(function(d){ if (d === q || !d.a) return; var h = dimGeom(d), tb = aabb(textBox(h.text)); if (hitB(tb)) n += 3; if (h.lines.some(function(l){ return seg(l[0], l[1], b); })) n++; if (G && G.lines.some(function(l){ return seg(l[0], l[1], tb); })) n++; });
    D.ents.forEach(function(e){ if (e === q || e.frame || !visible(e)) return; if (e.t === 'text') { var tb = aabb(textBox(e)); if (hitB(tb)) n += 3; if (G && G.lines.some(function(l){ return seg(l[0], l[1], tb); })) n++; } else if (e.layer !== SK_CL && entSegs(e).some(function(l){ return seg(l[0], l[1], b); })) n++; });
    var f = skSheet(); if (f) { var fb = skBox([f]); if (b.x0 < fb.x0 || b.x1 > fb.x1 || b.y0 < fb.y0 || b.y1 > fb.y1) n += 5; } return n; }
  // 覚えた 直しを 戻す（s＝-1）・やり直す（1）
  function patch(L, s){ if (!L || !L.length) return; (s < 0 ? L.slice().reverse() : L).forEach(function(p){ if (p.k === 'hide') { if (!D.info) D.info = {}; D.info.hideLn = JSON.parse(s < 0 ? p.a : p.b); return; } var A = p.k === 'dim' ? 'dims' : 'ents', to = JSON.parse((s < 0 ? p.a : p.b) || 'null'), at = D[A].filter(function(o){ return o.id === p.id; })[0];
      if (p.hd && D.info) { var k = JSON.stringify(p.hd); D.info.hideLn = (D.info.hideLn || []).filter(function(h){ return JSON.stringify(h) !== k; }); if (s > 0) D.info.hideLn.push(p.hd); }
      if (!to) { if (at) D[A] = D[A].filter(function(o){ return o !== at; }); } else if (!at) D[A].push(to); else ['off', 'tx', 'p', 's'].forEach(function(f){ if (to[f] === undefined) delete at[f]; else at[f] = to[f]; }); }); }

  function prompt(pts){ var I = info(); if (!I) return ''; var E = function(e){ return e ? e.nm : '不明'; }, Ls = pts.map(function(o){ return o.id[0] === 'l' ? byId(o.id) : null; }).filter(Boolean);
    return '\n\n2D の図の寸法（id | 名前 | いまの数 | a（' + '左・前・下の側の端） | b（右・後ろ・上の側の端） | 測る向き）\n' + (I.L.filter(function(x){ return x.d; }).slice(0, 60).map(function(x){ return [x.id, x.nm, x.e ? r1(now(x) != null ? now(x) : x.v0) : x.v0, x.hole ? x.hole.nm + '（' + x.hole.id + '）の大きさ' : x.e ? E(x.e[0]) : '不明', x.hole ? '' : x.e ? E(x.e[1]) : '不明', x.ax != null ? AXN[x.ax] : ''].join(' | '); }).join('\n') || 'なし') +
      '\n\n2D の図の文字（id | 名前 | 何の書き込みか）\n' + (I.L.filter(function(x){ return x.t; }).slice(0, 40).map(function(x){ return [x.id, x.nm, x.hole ? x.hole.nm + '（' + x.hole.id + '）' : ''].join(' | '); }).join('\n') || 'なし') +
      (Ls.length ? '\n\n2D の図の線（指したものだけ。id | 名前 | 種類）\n' + Ls.map(function(x){ return [x.id, x.nm, x.tx].join(' | '); }).join('\n') : ''); }
  var RULE = '- dim：2D の寸法の数を変えて、3D の形も合わせる。ids＝d の id、mode、value＝新しい数（by なら増やす分）。field＝動かす端 a か b。片方だけが石の外の端なら空でよい（もう片方が動く）。どちらも外の端なら空でよい（部材の大きさが変わる）。どちらも外の端でないときは（両端が左右または前後の同じ形の角なら空でよい。両方が同じだけ動く）、言葉から決まらなければ聞く（pick に両方の端の名前）。穴の大きさの寸法は field を dia か depth にする。寸法の数を言われたら fig や size でなく dim を使う。端の名前が「〜の段」「〜の角」なら外形の段や曲線の寸法で、動かすととなりの角までの曲線もつながったまま変わる。幅と奥行が同じ部材で、正面図と右側面図に同じ数の同じ段の寸法があり、どちらの面か言われていなければ、片方だけか両方かを聞く（pick に両方・その面だけ）。\n' +
      '- spread：2D の寸法や文字が、ほかの字や線と重なっているのを離す（形は変わらない）。ids＝d か t の id、dir＝left/right/up/down か空（空ならアプリが外側へ離す）、value＝紙の上の mm（言われなければ 0。アプリが重ならない所を探す）。\n' +
      '- text：2D の文字を書き直す（形は変わらない）。ids＝t の id、text＝新しい字の全部。穴の大きさや深さの書き込みで、穴も変えたい言葉なら fig か step を使う（字はアプリが直す）。\n' +
      '- redraw：2D の線が消えている・足りない・形と合っていないとき、3D の形から線をかき直す。ids は空。\n- del は d・t・l の id にも使える（2D の寸法・文字・線だけを消す。形は変わらない）。線が 1 本だけ余分なら del。\n' +
      '- 2D に寸法や線を新しくかき足すことはできない。say で左の［寸法］［線］の道具を使うよう伝える。\n';
  return { has:has, info:info, byId:byId, hit:hit, over:over, outs:outs, dim:dim, del:del, text:text, spread:spread, patch:patch, prompt:prompt, RULE:RULE, hold:function(on){ if (on) { info(); if (DI) DI.hold = 1; } else DI = null; }, now:now };
}
