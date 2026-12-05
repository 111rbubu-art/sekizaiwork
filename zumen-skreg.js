// 石の 図面（zumen.html）：3D の スケッチの「囲まれた 所」（プロファイル・v0.9.168）
// 本人（2026-12-04）「スケッチは 絵を 描くのみ、どの 部分を 押し出すかは 後工程で スケッチの 中の 囲われて いる 部分を 選んで」（Fusion と 同じ）。
// スケッチの 線（en：line・arc・circle・pl）と 面の 外形（ol：点の 列）を 交わる 所で 切って 平面を 分け、線で 囲まれた 所（領域）を 出す。
//   領域＝{ out:[[u,v]…]（外の 輪）, holes:[[[u,v]…]…], area, seed:[u,v]（中の 点）, circ:{c,r}（丸 1 つ だけの とき）, sk:true（外の 輪に スケッチの 線が ある） }
//   押し出しの 手順は 選んだ 領域の 中の 点（rg）を 覚え、スケッチを かき直したら その 点を 含む 領域を 探し直す
var PI = Math.PI, TOL = 0.02;

function sweepCCW(a0, a1){ var s = a1 - a0; while (s <= 1e-12) s += 2 * PI; while (s > 2 * PI + 1e-12) s -= 2 * PI; return s; }
function arcPts(c, r, a0, sw, step){ var n = Math.max(2, Math.ceil(Math.abs(sw) / step)), o = []; for (var i = 0; i <= n; i++) { var t = a0 + sw * i / n; o.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); } return o; }
// 線 1 本を 点の 列に（円弧は 5°・円は 72 か所。前の スケッチ（sk3Loops）と 同じ 細かさ）
export function flat(e){
  var step = PI / 36;
  if (e.t === 'line') return [[e.a[0], e.a[1]], [e.b[0], e.b[1]]];
  if (e.t === 'arc') return arcPts(e.c, e.r, e.a0, sweepCCW(e.a0, e.a1), step);
  if (e.t === 'circle') { var P = arcPts(e.c, e.r, 0, 2 * PI, step); P[P.length - 1] = P[0].slice(); return P; }
  if (e.t === 'pl') { var v = e.v, n = v.length, out = [], m = e.closed ? n : n - 1;
    for (var i = 0; i < m; i++) { var a = v[i], b = v[(i + 1) % n], bu = a[2] || 0; out.push([a[0], a[1]]);
      if (Math.abs(bu) > 1e-9) { var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (d > 1e-12) { var th = 4 * Math.atan(bu), r = d / (2 * Math.sin(th / 2)), h = r * Math.cos(th / 2);
          var c = [(a[0] + b[0]) / 2 - dy / d * h, (a[1] + b[1]) / 2 + dx / d * h], a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
          var sw = bu > 0 ? sweepCCW(a0, a1) : -sweepCCW(a1, a0), A = arcPts(c, Math.abs(r), a0, sw, step); A.slice(1, -1).forEach(function(q){ out.push(q); }); } } }
    out.push(e.closed ? [v[0][0], v[0][1]] : [v[n - 1][0], v[n - 1][1]]); return out; }
  return [];
}
// 前の スケッチ（en が 無い・閉じた 形 だけ）を 線に
export function enOfLoops(sk){ return (sk || []).map(function(k){
  if (k.k === 'circ') return { t:'circle', c:[k.c[0], k.c[1]], r:k.r };
  if (k.k === 'rect') { var cu = k.c[0], cv = k.c[1], w = k.w / 2, h = k.h / 2; return { t:'pl', closed:true, v:[[cu - w, cv - h], [cu + w, cv - h], [cu + w, cv + h], [cu - w, cv + h]] }; }
  return { t:'pl', closed:true, v:k.pts.map(function(q){ return [q[0], q[1]]; }) }; }); }

function area(P){ var s = 0; for (var i = 0, n = P.length; i < n; i++) { var a = P[i], b = P[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
export function inRing(p, R){ var c = false; for (var a = 0, b = R.length - 1; a < R.length; b = a++) if ((R[a][1] > p[1]) !== (R[b][1] > p[1]) && p[0] < (R[b][0] - R[a][0]) * (p[1] - R[a][1]) / (R[b][1] - R[a][1]) + R[a][0]) c = !c; return c; }
export function inRegion(p, g){ if (!inRing(p, g.out)) return false; for (var i = 0; i < g.holes.length; i++) if (inRing(p, g.holes[i])) return false; return true; }
// 領域の 中の 点：縦の まん中の 横線で 輪を 切り、いちばん 長い 中の 区間の まん中
function seedOf(out, holes){ var R = [out].concat(holes), y0 = Infinity, y1 = -Infinity; out.forEach(function(q){ y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
  var best = null, bl = -1;
  [0.5, 0.37, 0.63, 0.23, 0.77, 0.11, 0.89].forEach(function(f){ if (best && bl > 0) return; var y = y0 + (y1 - y0) * f, xs = [];
    R.forEach(function(P){ for (var i = 0, n = P.length; i < n; i++) { var a = P[i], b = P[(i + 1) % n]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } });
    xs.sort(function(p, q){ return p - q; }); for (var k = 0; k + 1 < xs.length; k += 2) { var L = xs[k + 1] - xs[k]; if (L > bl) { bl = L; best = [(xs[k] + xs[k + 1]) / 2, y]; } } });
  return best ? [Math.round(best[0] * 100) / 100, Math.round(best[1] * 100) / 100] : out[0].slice(); }

// 領域を 出す：en＝スケッチの 線、ol＝面の 外形（点の 列の 配列・参照）
export function regions(en, ol){
  // 1) 線分に（src：スケッチの 何本目か・外形は -1、cid：丸 1 つの 線の 番号）
  var S = [];
  (en || []).forEach(function(e, k){ if (e.cn) return; var P = flat(e); for (var i = 0; i + 1 < P.length; i++) S.push({ a:P[i], b:P[i + 1], src:k, circ:e.t === 'circle' ? k : -1 }); });   // 補助線（cn・v0.9.184）は 領域を 分けない
  (ol || []).forEach(function(P){ for (var i = 0; i + 1 < P.length; i++) S.push({ a:P[i], b:P[i + 1], src:-1, circ:-1 }); });
  S = S.filter(function(s){ return Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > TOL; });
  // 2) 交わる 所・端が 乗る 所で 切る（t の 値を 集める）
  var T = S.map(function(){ return [0, 1]; }), N = S.length, bb = S.map(function(s){ return [Math.min(s.a[0], s.b[0]) - TOL, Math.min(s.a[1], s.b[1]) - TOL, Math.max(s.a[0], s.b[0]) + TOL, Math.max(s.a[1], s.b[1]) + TOL]; });
  var onSeg = function(p, s){ var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l2 = dx * dx + dy * dy, t = ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / l2;
    if (t <= 0 || t >= 1) return -1; var d = Math.hypot(s.a[0] + dx * t - p[0], s.a[1] + dy * t - p[1]); return d < TOL ? t : -1; };
  for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) { var A = bb[i], B = bb[j]; if (A[0] > B[2] || B[0] > A[2] || A[1] > B[3] || B[1] > A[3]) continue;
    var s = S[i], q = S[j], r = [s.b[0] - s.a[0], s.b[1] - s.a[1]], u = [q.b[0] - q.a[0], q.b[1] - q.a[1]], den = r[0] * u[1] - r[1] * u[0];
    if (Math.abs(den) > 1e-12) { var w = [q.a[0] - s.a[0], q.a[1] - s.a[1]], t1 = (w[0] * u[1] - w[1] * u[0]) / den, t2 = (w[0] * r[1] - w[1] * r[0]) / den;
      if (t1 > 1e-9 && t1 < 1 - 1e-9 && t2 > 1e-9 && t2 < 1 - 1e-9) { T[i].push(t1); T[j].push(t2); } }
    var t; if ((t = onSeg(q.a, s)) > 0) T[i].push(t); if ((t = onSeg(q.b, s)) > 0) T[i].push(t); if ((t = onSeg(s.a, q)) > 0) T[j].push(t); if ((t = onSeg(s.b, q)) > 0) T[j].push(t); }
  // 3) 点を まとめる（TOL 以内は 同じ 点）・辺（同じ 2 点の 辺は 1 つ）
  var V = [], G = {}, cell = TOL * 2;
  var vid = function(p){ var gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell);
    for (var x = gx - 1; x <= gx + 1; x++) for (var y = gy - 1; y <= gy + 1; y++) { var L = G[x + ',' + y]; if (L) for (var k = 0; k < L.length; k++) { var v = V[L[k]]; if (Math.hypot(v[0] - p[0], v[1] - p[1]) < TOL) return L[k]; } }
    V.push([p[0], p[1]]); (G[gx + ',' + gy] = G[gx + ',' + gy] || []).push(V.length - 1); return V.length - 1; };
  var E = {}, adj = [];
  S.forEach(function(s, i){ var ts = T[i].sort(function(a, b){ return a - b; }), dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], prev = vid(s.a);
    for (var k = 1; k < ts.length; k++) { if (ts[k] - ts[k - 1] < 1e-12) continue; var v = vid([s.a[0] + dx * ts[k], s.a[1] + dy * ts[k]]); if (v === prev) continue;
      var key = prev < v ? prev + '_' + v : v + '_' + prev, ex = E[key];
      if (!ex) E[key] = { a:prev, b:v, sk:s.src >= 0, circ:s.circ }; else { if (s.src >= 0) ex.sk = true; if (ex.circ !== s.circ) ex.circ = -2; }
      prev = v; } });
  var EL = Object.keys(E).map(function(k){ return E[k]; });
  // 4) ひげ（片方が 行き止まりの 辺）を 外す
  var deg = V.map(function(){ return 0; }); EL.forEach(function(e){ deg[e.a]++; deg[e.b]++; });
  var alive = EL.map(function(){ return true; }), ch = true;
  while (ch) { ch = false; EL.forEach(function(e, k){ if (alive[k] && (deg[e.a] < 2 || deg[e.b] < 2)) { alive[k] = false; deg[e.a]--; deg[e.b]--; ch = true; } }); }
  EL = EL.filter(function(e, k){ return alive[k]; });
  // 5) 面を たどる：半辺（a→b）の 次＝b で 来た 向きから 時計回りに 次の 辺（左に 面）
  V.forEach(function(){ adj.push([]); });
  var H = []; EL.forEach(function(e){ var h1 = { o:e.a, d:e.b, e:e }, h2 = { o:e.b, d:e.a, e:e }; h1.tw = h2; h2.tw = h1; H.push(h1, h2); adj[e.a].push(h1); adj[e.b].push(h2); });
  adj.forEach(function(L, v){ L.forEach(function(h){ h.ang = Math.atan2(V[h.d][1] - V[v][1], V[h.d][0] - V[v][0]); }); L.sort(function(p, q){ return p.ang - q.ang; }); });
  var nextOf = function(h){ var L = adj[h.d], k = L.indexOf(h.tw); return L[(k - 1 + L.length) % L.length]; };
  var cyc = [];
  H.forEach(function(h0){ if (h0.vis) return; var P = [], h = h0, n = 0, sk = false, cs = {}, ok = true;
    while (!h.vis) { h.vis = true; P.push(V[h.o]); if (h.e.sk) sk = true; cs[h.e.circ] = 1; h = nextOf(h); if (++n > 200000) { ok = false; break; } }
    if (!ok || h !== h0 || P.length < 2) return; var ks = Object.keys(cs); cyc.push({ P:P, A:area(P), sk:sk, circ:ks.length === 1 && +ks[0] >= 0 ? +ks[0] : -1 }); });
  // 6) 左回り（＋）＝囲まれた 所、右回り（−）＝かたまりの 外まわり → それを 囲む いちばん 小さい ＋の 所の 穴に
  var F = cyc.filter(function(c){ return c.A > 1e-6; }).map(function(c){ return { out:c.P, holes:[], area:c.A, sk:c.sk, circ:c.circ }; }), O = cyc.filter(function(c){ return c.A < -1e-6; });
  O.forEach(function(c){ var p = c.P[0], q = c.P[1], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], best = null;
    F.forEach(function(f){ if (f.out.indexOf(p) >= 0) return; if (inRing(m, f.out) && (!best || f.area < best.area)) best = f; });
    if (best) best.holes.push(c.P.slice().reverse()); });   // sk は 外の 輪 だけで 見る（面に 丸を かいた ときの「丸の 外の 面」は 面を 押す 方を 先に）
  F.forEach(function(f){ Object.defineProperty(f, 'en', { value:en, enumerable:false }); f.area -= f.holes.reduce(function(s, h){ return s + Math.abs(area(h)); }, 0); f.seed = seedOf(f.out, f.holes);
    if (f.circ >= 0 && en[f.circ] && en[f.circ].t === 'circle') f.circ = { c:en[f.circ].c.slice(), r:en[f.circ].r }; else delete f.circ;
    f.holes.forEach(function(h, k){ var hc = holeCirc(h, en); if (hc) (f.hc = f.hc || [])[k] = hc; }); });
  return F;
}
// 穴の 輪が スケッチの 丸 1 つ そのもの か（点が みな その 円の 上・数が 円の 分割と 同じ）
function holeCirc(h, en){ for (var k = 0; k < (en || []).length; k++) { var e = en[k]; if (e.t !== 'circle' || h.length !== 72) continue;
    if (h.every(function(q){ return Math.abs(Math.hypot(q[0] - e.c[0], q[1] - e.c[1]) - e.r) < TOL; })) return { c:e.c.slice(), r:e.r }; } return null; }
function rd(x){ return Math.round(x * 1000) / 1000; }
// 選んだ 領域 → 押し出しの 形（sk：{k:'poly'|'circ', hole}）。外の 輪の あとに その 穴
//   v0.9.184（本人「Φ120 の 穴を 3 つ 開けたい」・重なる 円）：となり合う 領域を いくつも 選んだ ときは 共通の 辺を 消して 1 つの 輪に まとめる
//   （まとめないと 72 角の 輪が 辺を 共有した まま CAD の 2D の 足し算に 入り「Point not on curve」で 作れなかった）
export function regionLoops(G){ if (G.length > 1) { var U = unionOf(G); if (U) return U; } return loopsOf(G); }
function loopsOf(G){ var out = [];
  G.forEach(function(g){ out.push(g.circ ? { k:'circ', c:[rd(g.circ.c[0]), rd(g.circ.c[1])], r:rd(g.circ.r) } : { k:'poly', pts:g.out.map(function(q){ return [rd(q[0]), rd(q[1])]; }) });
    g.holes.forEach(function(h, k){ var hc = g.hc && g.hc[k]; out.push(hc ? { k:'circ', c:[rd(hc.c[0]), rd(hc.c[1])], r:rd(hc.r), hole:true } : { k:'poly', pts:h.map(function(q){ return [rd(q[0]), rd(q[1])]; }), hole:true }); }); });
  return out; }
// となり合う 領域を まとめる：外の 輪（左回り）と 穴（右回り）の 辺を 向きつきで 集め、逆向きの 対（となりと 共有の 辺）を 消して 残りを つなぐ。
//   点は regions() の 同じ 点（同じ 配列）を 使う ので 位置の 誤差は 出ない。途中で 切った 点（まっすぐ 並ぶ 点）は 外す＝元の 線分に 戻る
function unionOf(G){
  var ids = new Map(), P = [], pid = function(q){ var k = ids.get(q); if (k == null) { k = P.length; P.push(q); ids.set(q, k); } return k; }, E = new Map();
  var add = function(R){ for (var i = 0, n = R.length; i < n; i++) { var a = pid(R[i]), b = pid(R[(i + 1) % n]); if (a === b) continue; var rk = b + '_' + a;
      if (E.has(rk)) { var c = E.get(rk); if (c > 1) E.set(rk, c - 1); else E.delete(rk); } else E.set(a + '_' + b, (E.get(a + '_' + b) || 0) + 1); } };
  G.forEach(function(g){ add(g.out); g.holes.forEach(function(h){ add(h.slice().reverse()); }); });
  var outs = {}; E.forEach(function(c, k){ var ab = k.split('_'); for (var i = 0; i < c; i++) (outs[ab[0]] = outs[ab[0]] || []).push(+ab[1]); });
  var rings = [], guard = 0, bad = false;
  Object.keys(outs).forEach(function(s0){ while (!bad && outs[s0] && outs[s0].length) { var R = [+s0], cur = outs[s0].shift(), prev = +s0;
      while (cur !== +s0) { var L = outs[cur]; if (++guard > 500000 || !L || !L.length) { bad = true; return; } R.push(cur);
        var k = 0; if (L.length > 1) { var a0 = Math.atan2(P[prev][1] - P[cur][1], P[prev][0] - P[cur][0]), bt = Infinity;   // 1 点で 触れる とき：来た 向きから 右回りに 最初の 辺（面の 中を 左に）
          L.forEach(function(nx, j){ var a = Math.atan2(P[nx][1] - P[cur][1], P[nx][0] - P[cur][0]), t = a0 - a; while (t <= 1e-12) t += 2 * PI; if (t < bt) { bt = t; k = j; } }); }
        prev = cur; cur = L.splice(k, 1)[0]; }
      rings.push(R.map(function(i){ return P[i]; })); } });
  if (bad || !rings.length) return null;
  rings = rings.map(function(R){ var o = R.slice(), ch = true;
    while (ch && o.length > 3) { ch = false; for (var i = 0; i < o.length && o.length > 3; i++) { var a = o[(i - 1 + o.length) % o.length], b = o[i], c = o[(i + 1) % o.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], L1 = Math.hypot(ux, uy), L2 = Math.hypot(vx, vy);
        if (L1 < 1e-9 || L2 < 1e-9 || Math.abs(ux * vy - uy * vx) / (L1 * L2) < 1e-6 && ux * vx + uy * vy > 0) { o.splice(i, 1); i--; ch = true; } } }
    return o; }).filter(function(R){ return R.length >= 3 && Math.abs(area(R)) > 1e-6; });
  var F = rings.filter(function(R){ return area(R) > 0; }).map(function(R){ return { out:R, holes:[], area:area(R) }; });
  rings.filter(function(R){ return area(R) < 0; }).forEach(function(R){ var m = [(R[0][0] + R[1][0]) / 2, (R[0][1] + R[1][1]) / 2], best = null;
    F.forEach(function(f){ if (inRing(m, f.out) && (!best || f.area < best.area)) best = f; }); if (best) best.holes.push(R.slice().reverse()); });
  if (!F.length) return null;
  var en = G[0].en, cOf = function(R){ for (var k = 0; k < (en || []).length; k++) { var e = en[k]; if (e.t !== 'circle') continue;
      if (R.every(function(q){ return Math.abs(Math.hypot(q[0] - e.c[0], q[1] - e.c[1]) - e.r) < TOL; }) && Math.abs(Math.abs(area(R)) - PI * e.r * e.r) < PI * e.r * e.r * 0.02) return { c:e.c.slice(), r:e.r }; } return null; };
  F.forEach(function(f){ var c = cOf(f.out); if (c) f.circ = c; f.holes.forEach(function(h, k){ var hc = cOf(h); if (hc) (f.hc = f.hc || [])[k] = hc; }); });
  return loopsOf(F); }
// 中の 点 → その 点を 含む 領域（無ければ null）
export function regionAt(F, p){ for (var i = 0; i < F.length; i++) if (inRegion(p, F[i])) return i; return -1; }
