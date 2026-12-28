// 石の 図面：3D を CAD の しくみ（OpenCascade・replicad）で 作る（3D モデルへの 入れ替え 段階 1・ためし）
// 2026-11-29 本人「2D は 全ての 形を 表せない。3D モデルで 行いたい」→ 3D は 面と 辺を 持つ 本当の 立体で 作り、図は その 3D から かく
// 部材を 開いて［🧪 3D を CAD の しくみで］を 入れた ときだけ 読む（OpenCascade の 部品は 約 23 MB・初回だけ）
// 座標：X＝左右（中心 0）、Y＝前から 奥へ（前の 面 0）、Z＝高さ（底 0）。three.js へは (X, Z, zf − Y)
var R = null, loading = null;
var VER = '1.2.1', CDN = 'https://cdn.jsdelivr.net/npm/';
export function ready(){ return !!R; }
export function init(rep){ R = rep; }
export function load(){
  if (R) return Promise.resolve(true);
  if (!loading) loading = Promise.all([import(CDN + 'replicad@' + VER + '/dist/replicad.js'), import(CDN + 'replicad-opencascadejs@' + VER + '/dist/replicad_single.js')]).then(function(a){
    var rep = a[0], oc = a[1].default;
    return oc({ locateFile:function(){ return CDN + 'replicad-opencascadejs@' + VER + '/dist/replicad_single.wasm'; } }).then(function(o){ rep.setOC(o); R = rep; return true; });
  }).catch(function(e){ loading = null; throw e; });
  return loading;
}
function unsup(what){ var e = new Error('まだ CAD の しくみで 作れない 形：' + what); e.unsup = what; return e; }

// 点の 列 → 閉じた 形（続けて 同じ 点・最後＝最初 は 外す）
function clean(pts){ var o = []; pts.forEach(function(q){ var l = o[o.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 1e-3) o.push([q[0], q[1]]); });
  if (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-3) o.pop(); return o; }
// 点の 列の 中で 円弧に 乗る 所（R・穴の 円・雲形 など：3 区間 以上・ずれ 0.12 mm 以内・1 区間 30° 以下・区間の 長さが 2.5 倍 以内）を 本当の 円弧に（円は 円・曲面に 筋が 出ない）
function circ(a, b, c){ var d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-9) return null;
  var a2 = a[0] * a[0] + a[1] * a[1], b2 = b[0] * b[0] + b[1] * b[1], c2 = c[0] * c[0] + c[1] * c[1], x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { x:x, y:y, r:Math.hypot(a[0] - x, a[1] - y) }; }
function arcRuns(p){   // [ [i, j] … ]：p[i]〜p[j] が 1 つの 円弧（閉じた 列。i から 前へ）
  var n = p.length, ok = function(i, j, two){ var k = j - i; if (k < (two ? 2 : 3)) return null; var C = k === 2 ? circ(p[i % n], p[(i + 1) % n], p[(i + 2) % n]) : circ(p[i % n], p[(i + Math.floor(k / 3)) % n], p[(i + Math.floor(2 * k / 3)) % n]); if (!C || C.r > 5000 || C.r < 0.5) return null;
    var Ls = []; for (var u = i; u < j; u++) { var e0 = p[u % n], e1 = p[(u + 1) % n]; Ls.push(Math.hypot(e1[0] - e0[0], e1[1] - e0[1])); } if (Math.max.apply(null, Ls) > 2.5 * Math.min.apply(null, Ls)) return null;   // 長い 直線を 円弧に 入れない（区間の 長さが そろう 所だけ）
    var sg = 0; for (var t = i; t <= j; t++) { var q = p[t % n]; if (Math.abs(Math.hypot(q[0] - C.x, q[1] - C.y) - C.r) > 0.12) return null;
      if (t < j) { var q2 = p[(t + 1) % n], a1 = Math.atan2(q[1] - C.y, q[0] - C.x), a2 = Math.atan2(q2[1] - C.y, q2[0] - C.x), da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        if (Math.abs(da) > Math.PI / 6) return null; if (sg && Math.sign(da) !== sg) return null; sg = Math.sign(da); } }
    return C; };
  // 始まりは 円弧の 途中に ならない 所（直線の 角）から
  var st = 0; for (var s0 = 0; s0 < n; s0++) { if (!ok(s0 - 1 + n, s0 + 2 + n)) { st = s0; break; } }
  var out = [], i = st; while (i < st + n) { var j = i + 3; if (j <= st + n && ok(i, j)) { while (j + 1 <= st + n && ok(i, j + 1)) j++; out.push([i, j]); i = j; } else i++; }
  // 円弧に 乗らなかった 残りの 区間でも、なめらかに 曲がる 点の 列（つなぎ目の 折れ 0.3°〜30°・長さが 隣と 2.5 倍 以内）なら 1 区間ずつ 弧に（v0.9.126。
  //   本人「下も 曲線として。実際に 曲線の つもりで 加工する」：花立（左）の 胴の 下・首の 反りが 平らな 面の まま 残り 線が 出て いた）。
  //   弧は 隣の 点と 合わせた 円（両側が なめらかなら 2 つの 円の 中ほど）。本当の 角（30° 超）・まっすぐ（0.3° 未満）は そのまま
  var dir = function(a, b){ return Math.atan2(b[1] - a[1], b[0] - a[0]); }, turn = function(k){ var a = dir(p[((k - 1) % n + n) % n], p[(k % n + n) % n]), b = dir(p[(k % n + n) % n], p[((k + 1) % n + n) % n]), d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
  var at2 = function(k){ return p[(k % n + n) % n]; }, len = function(k){ var a = at2(k), b = at2(k + 1); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  var lim = 30 * Math.PI / 180, lo = 0.3 * Math.PI / 180, more = [];
  var cov = function(k){ return out.some(function(o){ for (var w = -1; w <= 1; w++) { if (k >= o[0] + w * n && k + 1 <= o[1] + w * n) return true; } return false; }); };
  // なめらかな 点 k（折れ 0.3°〜30°・前後の 長さが 2.5 倍 以内）。同じ 向きに 曲がる なめらかな 点が 2 つ 以上 続く 所（または 円弧に つながる 所）だけ 曲線と 見る
  var sturn = function(k){ var a = dir(at2(k - 1), at2(k)), b = dir(at2(k), at2(k + 1)), d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  var smo = function(k){ var t = Math.abs(sturn(k)), r = len(k) / len(k - 1); return t > lo && t <= lim && r <= 2.5 && r >= 0.4; };
  var chainOk = function(k){ if (!smo(k)) return false; var sg = Math.sign(sturn(k)), c = 1, q;
    for (q = k - 1; q > k - n && smo(q) && Math.sign(sturn(q)) === sg; q--) c++; for (q = k + 1; q < k + n && smo(q) && Math.sign(sturn(q)) === sg; q++) c++;
    return c >= 2 || cov(k - 1) || cov(k); };
  var side = function(k, nb){ var r = len(nb) / len(k === nb ? k - 1 : k); return chainOk(k) || (cov(nb) && turn(k) <= lim && r <= 2.5 && r >= 0.4 && turn(k) > lo); };   // k＝つなぎ目の 点、nb＝向こうの 区間
  var mid = function(a, b, c, A1, A2){ var C = circ(a, b, c); if (!C || C.r > 5000) return null; var t1 = Math.atan2(A1[1] - C.y, A1[0] - C.x), t2 = Math.atan2(A2[1] - C.y, A2[0] - C.x), dd = t2 - t1; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI; return [C.x + C.r * Math.cos(t1 + dd / 2), C.y + C.r * Math.sin(t1 + dd / 2)]; };
  for (var g1 = st; g1 < st + n; g1++) { if (cov(g1)) continue; var A1 = at2(g1), A2 = at2(g1 + 1), sp = side(g1, g1 - 1), sn = side(g1 + 1, g1 + 1);
    if (!sp && !sn) continue; var m1 = sp ? mid(at2(g1 - 1), A1, A2, A1, A2) : null, m2 = sn ? mid(A1, A2, at2(g1 + 2), A1, A2) : null, M = m1 && m2 ? [(m1[0] + m2[0]) / 2, (m1[1] + m2[1]) / 2] : m1 || m2;
    if (!M) continue; var cx = (A1[0] + A2[0]) / 2, cy = (A1[1] + A2[1]) / 2, sg = Math.hypot(M[0] - cx, M[1] - cy); if (sg < 1e-3 || sg > len(g1) / 4) continue;
    more.push([g1, g1 + 1, M]); }
  more.forEach(function(m){ out.push(m); });
  out = out.map(function(r){ var a = ((r[0] - st) % n + n) % n + st; return r[2] ? [a, a + r[1] - r[0], r[2]] : [a, a + r[1] - r[0]]; }).sort(function(x, y){ return x[0] - y[0]; });
  return { st:st, runs:out }; }
// A0＝円弧の 区間を 外から 渡す（弓形の 断面：曲げる 前の 形で 決めた 区間を どの 断面にも 使い、断面ごとに 辺の 数が そろう ように・v0.9.131）
function poly(pts, noArc, A0){ var p = clean(pts); if (p.length < 3) throw new Error('点が 足りない 形');
  var A = A0 && A0.n === p.length ? A0 : noArc ? { st:0, runs:[] } : arcRuns(p), n = p.length, at = function(k){ return p[k % n]; };
  if (A.runs.length === 1 && A.runs[0][1] - A.runs[0][0] >= n) { var i0 = A.runs[0][0], C = circ(at(i0), at(i0 + Math.floor(n / 3)), at(i0 + Math.floor(2 * n / 3))); if (C) return R.drawCircle(C.r).translate(C.x, C.y); }   // 円 まるごと＝本当の 円（半円 2 つだと 図に つなぎ目の 線が 出る・v0.9.119）
  var d = R.draw(at(A.st)), i = A.st, r = 0;
  while (i < A.st + n) { var run = A.runs[r];
    if (run && run[0] === i) { var j = run[1], m = i + ((j - i) >> 1), pm = run[2] || at(m), pe = at(j);
      if (j - i >= n) { d = d.threePointsArcTo(at(i + Math.floor(n / 2)), at(i + Math.floor(n / 4))).threePointsArcTo(at(i), at(i + Math.floor(3 * n / 4))); i = j; r++; continue; }   // 円 まるごと
      var nx = A.runs[r + 1], prv = A.runs[r - 1] || A.runs[A.runs.length - 1], sIn = !(prv && prv !== run && (prv[1] - i) % n === 0), eOut = !(nx && (nx[0] - j) % n === 0) && !(A.runs.length === 1 && run[1] - run[0] >= n);
      pm = tanArc(at(i), pm, pe, sIn ? at(i - 1 + n) : null, eOut ? at(j + 1) : null) || pm;
      d = d.threePointsArcTo(pe, pm); i = j; r++; }
    else { if (i + 1 < A.st + n) d = d.lineTo(at(i + 1)); i++; } }
  return d.close(); }
// 弧の 端が 直線に つながり ほぼ 接して いる（折れ 0.1°〜5°）とき、その 端で 直線に 接する 円に 直す（v0.9.204）。
//   本人「天面の 線が ずれて いる」（上台9寸：天端の 丸みの 弧が 平の 端 145 で 少し はみ出し、平と の 境が 145.8・146.3 に 出て いた）
//   返す＝新しい 中の 点（直さない ときは null）。両端 とも 直線に 接する ときは 直さない
function tanArc(ps, pm, pe, pPrev, pNext){
  var C = circ(ps, pm, pe); if (!C) return null; var ang = function(u, v){ var c = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1); return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI; };
  var tg = function(p){ return [-(p[1] - C.y), p[0] - C.x]; }, near = function(p, q, L){ if (!q) return false; var a = ang(tg(p), L); a = Math.min(a, 180 - a); return a > 0.1 && a < 5; };
  var Le = pNext ? [pNext[0] - pe[0], pNext[1] - pe[1]] : null, Ls = pPrev ? [ps[0] - pPrev[0], ps[1] - pPrev[1]] : null;
  var ne = near(pe, pNext, Le), ns = near(ps, pPrev, Ls); if (ne === ns) return null;
  var P = ne ? pe : ps, Q = ne ? ps : pe, L = ne ? Le : Ls, l = Math.hypot(L[0], L[1]), nn = [-L[1] / l, L[0] / l], w = [Q[0] - P[0], Q[1] - P[1]], k = nn[0] * w[0] + nn[1] * w[1];
  if (Math.abs(k) < 1e-9) return null; var t = (w[0] * w[0] + w[1] * w[1]) / (2 * k), cx = P[0] + nn[0] * t, cy = P[1] + nn[1] * t, R0 = Math.abs(t);
  var a1 = Math.atan2(ps[1] - cy, ps[0] - cx), a2 = Math.atan2(pe[1] - cy, pe[0] - cx), am = Math.atan2(pm[1] - cy, pm[0] - cx), dd = a2 - a1; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI;
  var dm = am - a1; while (dd > 0 ? dm < 0 : dm > 0) dm += dd > 0 ? 2 * Math.PI : -2 * Math.PI; if (Math.abs(dm) > Math.abs(dd)) dd = dd > 0 ? dd - 2 * Math.PI : dd + 2 * Math.PI;   // 前の 中の 点の 側を 通る 向き
  var q = [cx + R0 * Math.cos(a1 + dd / 2), cy + R0 * Math.sin(a1 + dd / 2)]; return Math.abs(Math.hypot(pm[0] - cx, pm[1] - cy) - R0) < 0.3 ? q : null; }   // 前の 中の 点から 0.3 mm 以上 離れる（大きく 変わる）ときは 直さない
// 平面に 置いて 押し出す：XZ＝正面（[x,y]・奥へ）、YZ＝側面（[d,y]・右へ）、XY＝天面（[x,d]・上へ）
export function onXZ(pts, y0, len){ return poly(pts).sketchOnPlane('XZ', [0, y0 + len, 0]).extrude(len); }   // XZ は −Y へ 出る ので 奥の 端から 前へ
function onYZ(pts, x0, len){ return poly(pts).sketchOnPlane('YZ', [x0, 0, 0]).extrude(len); }
export function onXY(pts, z0, len){ return poly(pts).sketchOnPlane('XY', [0, 0, z0]).extrude(len); }

// 組み立て（views.asm・v0.9.242）：{ t:'cyl', ax:'x'|'y'|'z', o:[始まりの 端の まん中 x,y,z], r, l }｜{ t:'box', o:[左・前・下], s:[幅,奥行,高さ] }｜{ t:'rev', o:[軸 x,y, 下 z], out:[[半径,高さ]…] } を 足し合わせる
// 丸い 物の 継ぎ目どうしが 重なると 足し算で 相手（柱）が 消える ことが ある → 体積と 外の 大きさで 確かめ、だめなら 継ぎ目を 回して やり直す
// 離れた 2 本の 柱を 先に 足すと かたまりが 2 つに なり、次に 足した 物で 片方が 消えやすい → 触れて いる 順に 足す
function asmOrder(L){ var B = L.map(function(a){ var o = a.o, r, z; if (a.t === 'box') return [o, o.map(function(v, i){ return v + a.s[i]; })]; if (a.t === 'rev') { r = Math.max.apply(null, a.out.map(function(p){ return p[0]; })); z = a.out.map(function(p){ return p[1]; }); return [[o[0] - r, o[1] - r, o[2] + Math.min.apply(null, z)], [o[0] + r, o[1] + r, o[2] + Math.max.apply(null, z)]]; }
    var k = 'xyz'.indexOf(a.ax); return [o.map(function(v, i){ return i === k ? v : v - a.r; }), o.map(function(v, i){ return i === k ? v + a.l : v + a.r; })]; }), R0 = L.map(function(a, i){ return i; }), out = [];
  while (R0.length) { var n = R0.findIndex(function(j){ return out.some(function(i){ return [0, 1, 2].every(function(k){ return B[i][0][k] <= B[j][1][k] + 0.01 && B[j][0][k] <= B[i][1][k] + 0.01; }); }); }); out.push(R0.splice(Math.max(n, 0), 1)[0]); } return out.map(function(i){ return L[i]; }); }
function asmShape(L){ var s = null, vs = 0; asmOrder(L).forEach(function(a){ var o = a.o, ok = false, dir = a.ax === 'x' ? [1, 0, 0] : a.ax === 'y' ? [0, 1, 0] : [0, 0, 1];
    (a.t === 'box' ? [0] : [180, 0, 90, 270, 45, 200, 137, 311]).some(function(ang, t){ var g, u, vg, vu;
      if (a.t === 'cyl') g = R.makeCylinder(a.r, a.l, o, dir);
      else if (a.t === 'rev') g = poly(a.out).sketchOnPlane('XZ', [0, 0, 0]).revolve([0, 0, 1], { origin:[0, 0, 0] }).translate(o[0], o[1], o[2]);
      else g = onXY([[o[0], o[1]], [o[0] + a.s[0], o[1]], [o[0] + a.s[0], o[1] + a.s[1]], [o[0], o[1] + a.s[1]]], o[2], a.s[2]);
      if (ang) g = g.rotate(ang, o, dir);
      vg = R.measureVolume(g); if (!s) { s = g; vs = vg; return ok = true; }
      try { u = t % 2 ? g.fuse(s) : s.fuse(g); vu = R.measureVolume(u); } catch (e) { return false; }
      if (vu < Math.max(vs, vg) * 0.9999 || vu > (vs + vg) * 1.0001 || !holds(u, s) || !holds(u, g)) return false;
      s = u; vs = vu; return ok = true; });
    if (!ok) throw new Error('組み立てを 1 つの 立体に できません'); }); return s; }
function holds(u, g){ var A = u.boundingBox.bounds, B = g.boundingBox.bounds; return [0, 1, 2].every(function(i){ return A[0][i] <= B[0][i] + 0.1 && A[1][i] >= B[1][i] - 0.1; }); }

// 今の 部材の 形（views：正面・側面・天面の 外形を 重ねて 穴を 掘る）を CAD の 立体に（zumen-3d.js の views() と 同じ 手順）
export function viewsShape(v, W, Dd, H){
  if (!R) throw new Error('OpenCascade が まだ 読めて いません');
  if (v.lathe && v.lathe.out && v.lathe.out.length > 2) { var lt = poly(v.lathe.out).sketchOnPlane('XZ', [0, Dd / 2, 0]).revolve([0, 0, 1], { origin:[0, Dd / 2, 0] }); lt.__base = lt.clone(); return lt; }   // 回転体（旋盤形・ステンレス花立など）
  if (v.asm && v.asm.length) { var as = asmShape(v.asm), ab = as.clone(); if (v.ops && v.ops.length) { var ar = applyOps(v.ops, as, ab, W, Dd, H, Math.max(W, Dd, H) * 0.05 + 1); ar.s.__base0 = ab; ar.s.__base = ar.base; return ar.s; } as.__base = ab; return as; }
  var mg = Math.max(W, Dd, H) * 0.05 + 1, BW = v.bow && v.bow.rise > 0 ? v.bow : null, s = onXZ(v.front.out, 0, Dd);
  if (BW) { var bw = bowFns(BW, W, Dd, H), sd = v.side && v.side.out, L;
    // 同じ 面を 2 つの 立体で 作ると（正面の 弓形の 天端と 側面の 曲げた 天端、天面の 前の 辺と 側面の 前の 面）近似の ちがいで 細い 帯が 入りまじり 線が 出る（v0.9.131）
    //   → 側面（曲げた 断面を つないだ 立体）が 作る 所は ほかの 立体を 外へ 逃がす：正面は 弓形を 戻して 天端を 上へ、天面は 前の 辺を 前へ
    //   逃がすのは 天端（前の 辺）の 点の 並び だけ：両端の 点は 残して 外へ 立ち上げる（肩・角の R は 図の まま 残す：香炉の 肩の R が 消えて いた）
    var lift = function(P, on, out){ var n = P.length, k0 = -1; for (var i = 0; i < n; i++) if (!on(P[i])) { k0 = i; break; } if (k0 < 0) return P;
      var o = [], run = []; for (var j = 1; j <= n; j++) { var q = P[(k0 + j) % n]; if (on(q)) { run.push(q); continue; }
        if (run.length >= 2) { var a = run[0], b = run[run.length - 1]; o.push(a, out(a), out(b), b); } else run.forEach(function(r){ o.push(r); }); run = []; o.push(q); }
      return o; };
    var fo = v.front.out; if (sd && BW.arch > 0) fo = lift(fo, function(q){ return bw.uy(q[0], q[1]) >= H - 0.5; }, function(q){ return [q[0], H + mg]; });
    var to = v.top && v.top.out; if (sd && to) to = lift(to, function(q){ return (BW.plan ? bw.ud(q[0], q[1]) : q[1]) <= 0.5; }, function(q){ return [q[0], -mg]; });
    L = [onXZ(fo, 0, Dd)];
    if (sd) L.unshift(bowSide(sd, bw, W, Dd, H, mg));
    if (to) L.unshift(BW.plan ? onXY(to, -mg, H + 2 * mg) : bowTop(to, sd, bw, W, Dd, H, mg));
    // 重ねる 順で CAD の 計算が 空に なる ことが ある（竿：正面∩側面 が 空）→ 天面∩側面∩正面 から 試し、空なら 順を 変える
    var vol = function(x){ try { return R.measureVolume(x); } catch (er) { return 0; } }, ords = [[0, 1, 2], [2, 0, 1], [1, 0, 2], [2, 1, 0]], got = null;
    for (var oi = 0; oi < ords.length && !got; oi++) { var o = ords[oi].filter(function(k){ return k < L.length; }); try { var x = L[o[0]].clone(); for (var k = 1; k < o.length; k++) x = x.intersect(L[o[k]].clone()); if (vol(x) > 1) got = x; } catch (er) {} }
    if (!got) throw unsup('弓形（bow）の 重ね'); s = got;
    if (!BW.plan) s = bowBalls(s, v, bw, W, Dd, H, mg); }
  else {
    if (v.side && v.side.out) s = s.intersect(onYZ(v.side.out, -W / 2 - mg, W + 2 * mg));
    if (v.top && v.top.out) s = s.intersect(onXY(v.top.out, -mg, H + 2 * mg));
    s = ballCorners(s, v, W, Dd, H, mg);
    if (v.kobako && v.kobako.k > 0) s = kobako(s, v, W, Dd, H, mg); }
  var base = s.clone();   // 外形（穴・欠きを 掘る 前）：隠れ線は 加工の 形だけ に する ため（v0.9.121）
  function hAt(out, x){ var h = -Infinity; for (var i = 0; i < out.length; i++) { var a = out[i], b = out[(i + 1) % out.length]; if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) { if (Math.abs(a[0] - x) < 1e-6) h = Math.max(h, a[1]); continue; } h = Math.max(h, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return h; }
  (v.top && v.top.holes || []).forEach(function(h){ var x0 = Infinity, x1 = -Infinity, d0 = Infinity, d1 = -Infinity; h.pts.forEach(function(q){ x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); d0 = Math.min(d0, q[1]); d1 = Math.max(d1, q[1]); });
    var tp = Math.min(hAt(v.front.out, (x0 + x1) / 2), v.side && v.side.out ? hAt(v.side.out, (d0 + d1) / 2) : Infinity); if (!isFinite(tp) || tp > H) tp = H;
    s = s.cut(onXY(h.pts, tp - h.depth, h.depth + mg + (H - tp))); });
  (v.top && v.top.cuts || []).forEach(function(h){ var y0 = h.y0 <= 0 ? -mg : h.y0, y1 = h.y1 >= H ? H + mg : h.y1; if (y1 > y0) s = s.cut(onXY(h.pts, y0, y1 - y0)); });
  (v.front.holes || []).forEach(function(h){ var dp = h.depth;
    if (BW && h.from !== 'back' && !h.ogami) { var xs = h.pts.map(function(q){ return q[0]; }), xc = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2; dp = bw.d(xc, h.depth); }   // 弓形：前の 面が 下がった 分 穴の 底も 下げる（穴の 真ん中で）
    s = s.cut(h.ogami ? ogami(h, Dd, mg) : h.from === 'back' ? onXZ(h.pts, Dd - h.depth, h.depth + mg) : onXZ(h.pts, -mg, dp + mg)); });
  (v.side && v.side.holes || []).forEach(function(h){ s = s.cut(h.from === 'left' ? onYZ(h.pts, -W / 2 - mg, h.depth + mg) : onYZ(h.pts, W / 2 - h.depth, h.depth + mg)); });
  (v.side && v.side.cuts || []).forEach(function(h){ s = s.cut(h.taper ? taper(h) : onYZ(h.pts, h.x0, h.x1 - h.x0)); });
  if (v.ops && v.ops.length) { var base0 = base, r2 = applyOps(v.ops, s, base, W, Dd, H, mg); s = r2.s; base = r2.base;
    s.__base0 = base0; }   // 図の 外形に 合わせる 枠は 手順の 前の 形（押し出し・押し引きで 大きく なっても・v0.9.139 本人「正面と 右側面が 変わって いない」）   // 押し出しで 外へ 出た：図の 外形（views）と 合わせる のは 押し出す 前の 形で
  s.__base = base;
  return s;
}
// 手順（ops・段階 3・v0.9.134）：views の 形の あとに 順に。座標は この ファイルの 向き（x＝左右 中心 0・y＝奥行 前 0・z＝高さ 下 0）
//   数は 数か W・D・H を 使った 式（"W/2-40"）。大きさを 変えると 式で 付いて いく
//   { t:'ext'|'cut', pl:{ o:[x,y,z], x:[..], n:[..] }（面：o＝原点・x＝面の 横・n＝外向き）, sk:[ { k:'poly', pts:[[u,v]…] } | { k:'circ', c:[u,v], r } ], d:深さ | 'thru' }   ext の rev:true＝面の 中の 向き（−n）へ 足す（v0.9.234）
//   { t:'fil'|'cha', e:[ { p:[x,y,z] }（辺の まん中）… ], r }（cha は k:'two', r2｜k:'ang', a（度）・fl で 不均等・v0.9.144）   { t:'mir', n:[1,0,0], o:[0,'D/2',0] }＝すぐ 前の 手順を 鏡で もう 1 つ（鏡の 面は o を 通る・既定 原点・n＝その 向き）。sk に { k:'rect', c:[u,v], w, h } も   off:true＝止めた 手順・bad:'理由'＝作れなく なって とばす 手順（v0.9.168）
export function evalNum(x, W, Dd, H){ if (typeof x === 'number') return x; var t = String(x).replace(/\s/g, '');
  if (!/^[-+*\/().0-9WDH]+$/.test(t)) throw new Error('式が 読めない：' + x); var r = Function('W', 'D', 'H', '"use strict";return (' + t + ');')(W, Dd, H); if (!isFinite(r)) throw new Error('式が 読めない：' + x); return r; }
export function opDrawing(op, ev){ var dr = null; (op.sk || []).forEach(function(k){
    var d = k.k === 'circ' ? R.drawCircle(ev(k.r)).translate(ev(k.c[0]), ev(k.c[1])) : k.k === 'rect' ? R.drawRectangle(ev(k.w), ev(k.h)).translate(ev(k.c[0]), ev(k.c[1])) : poly(k.pts.map(function(q){ return [ev(q[0]), ev(q[1])]; }));
    dr = dr ? (k.hole ? dr.cut(d) : dr.fuse(d)) : d; }); if (!dr) throw new Error('形が かいて ない 手順'); return dr; }   // hole＝中の 輪（スケッチで 輪の 中に かいた 輪・v0.9.136）
function opTool(op, ev, W, Dd, H, mg){
  var o = op.pl.o.map(ev), n = op.pl.n, big = W + Dd + H + 2 * mg, cut = op.t === 'cut', d = op.d === 'thru' ? big : ev(op.d);
  if (!(d > 0)) throw new Error('深さが 0'); var st = cut ? [o[0] + n[0] * mg, o[1] + n[1] * mg, o[2] + n[2] * mg] : o;   // 掘る：面の 少し 外から 内へ
  var pl = new R.Plane(st, op.pl.x, n), dir = cut || op.rev ? [-n[0], -n[1], -n[2]] : n;   // rev＝中へ 足す（v0.9.234：角の R の 外を 埋める など）
 
  return opDrawing(op, ev).sketchOnPlane(pl).extrude(cut ? d + mg : d, { extrusionDirection:dir }); }
function edgeHit(P, r, cf){
  return function(e){ var m = e.pointAt(0.5), x = m.x, y = m.y, z = m.z; try { m.delete && m.delete(); } catch (er) {}
    for (var i = 0; i < P.length; i++) if (Math.hypot(P[i][0] - x, P[i][1] - y, P[i][2] - z) < 0.5) return cf ? chaCfg(cf, e, r) : r; return null; }; }
// 不均等の 面取り（Fusion の 2 つの 距離／距離と 角度・v0.9.144）：op = { t:'cha', e, r, k:'two', r2 }｜{ k:'ang', a（度）}｜fl:true＝向きを 入れ替え。
//   距離 1（r）を 取る 面＝辺の 両側の 面の うち 上の 面 → 正面 → 横の 順（fl で もう 片方）。角度は その 面から
function chaRank(n){ return 4 * n[2] - 2 * n[1]; }
function chaSide(shape, e){
  var m = e.pointAt(0.5), M = [m.x, m.y, m.z]; try { m.delete && m.delete(); } catch (er) {}
  var t0 = e.tangentAt ? e.tangentAt(0.5) : null, T = t0 ? [t0.x, t0.y, t0.z] : null; try { t0 && t0.delete && t0.delete(); } catch (er) {}
  var F = shape.faces.filter(function(f){ return f.edges.some(function(x){ return x.isSame(e); }); }).map(function(f){
    var q = f.normalAt(new R.Vector(M)), n = [q.x, q.y, q.z], c = f.center, d = [c.x - M[0], c.y - M[1], c.z - M[2]];
    if (T) { var k = d[0] * T[0] + d[1] * T[1] + d[2] * T[2]; d = [d[0] - T[0] * k, d[1] - T[1] * k, d[2] - T[2] * k]; }
    var l = Math.hypot(d[0], d[1], d[2]) || 1; return { f:f, n:n, d:[d[0] / l, d[1] / l, d[2] / l] }; });
  F.sort(function(a, b){ return chaRank(b.n) - chaRank(a.n); }); return { m:M, F:F }; }
function chaCfg(op, e, r){
  if (op.k !== 'two' && op.k !== 'ang') return r; var S = chaSide(CHA_S, e); if (S.F.length < 2) return r; var f = S.F[op.fl ? 1 : 0].f;
  var sel = function(ff){ return ff.inList([f]); };
  return op.k === 'two' ? { distances:[r, op.r2v], selectedFace:sel } : { distance:r, angle:op.av, selectedFace:sel }; }
var CHA_S = null;
// 寸法が 3D に ついて 来る（v0.9.150）：法線 n・平面 n·p＝c に 乗る 平らな 面の うち、点 P に いちばん 近い 面の 箱（[[x0,y0,z0],[x1,y1,z1]]）
export function planeFaceBox(shape, n, c, P){ var best = null, bd = Infinity;
  shape.faces.forEach(function(f){ if (f.geomType !== 'PLANE') return; var q = f.center, m = f.normalAt(q); if (Math.abs(m.x * n[0] + m.y * n[1] + m.z * n[2]) < 0.999) return;
    if (Math.abs(q.x * n[0] + q.y * n[1] + q.z * n[2] - c) > 0.2) return; var k = Math.hypot(q.x - P[0], q.y - P[1], q.z - P[2]); if (k < bd) { bd = k; best = f; } });
  return best ? best.boundingBox.bounds : null; }
export function camOf(view){ var c = CAMS[view]; if (!c) return null; var d = c[0], x = c[1]; return { d:d, x:x, y:[d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]] }; }
// 画面の ● 用：辺（まん中 P）の 両側の 面の 向き（距離 1 の 面が 先・fl で 入れ替え）
export function chaDirs(shape, P, fl){ var out = null;
  shape.edges.some(function(e){ var m = e.pointAt(0.5), x = m.x, y = m.y, z = m.z; try { m.delete && m.delete(); } catch (er) {}
    if (Math.hypot(P[0] - x, P[1] - y, P[2] - z) >= 0.5) return false; var S = chaSide(shape, e); if (S.F.length < 2) return false;
    var a = S.F[fl ? 1 : 0], b = S.F[fl ? 0 : 1]; out = { m:S.m, d1:a.d, d2:b.d, n1:a.n, n2:b.n }; return true; });
  return out; }
function mirP(q, n, o){ var k = 2 * ((q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1] + (q[2] - o[2]) * n[2]) / (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); return [q[0] - k * n[0], q[1] - k * n[1], q[2] - k * n[2]]; }
// 面の 削除（段階 3・v0.9.135）：選んだ 面の しるし（種類・まん中・面積）と、別の 形に 同じ 面が あるか
export function faceSig(shape, k){ var f = shape.faces[k]; if (!f) return null; var c = f.center; return { t:f.geomType, c:[c.x, c.y, c.z], a:R.measureArea(f) }; }
// 面の 削除の 当たり（v0.9.158）：選んだ 面の 上の 点（5×5）を 取り、作り直した 形で その 点が まだ どこかの 面の 上に あるか。
//   面の しるし（まん中・面積）だけ だと、面に 開いた 別の 穴（水抜穴 φ15 が 花立穴の 壁に 抜ける）を 消して 面積が 変わった だけでも「消えた」と 見て いた（本人「φ60 の 穴を 消そうと したら 底の 15 の 穴が 消えた」）
function onFaces(shape, p){ var v = R.makeVertex(p); return shape.faces.some(function(f){ var b = f.boundingBox.bounds; for (var i = 0; i < 3; i++) if (p[i] < b[0][i] - 0.1 || p[i] > b[1][i] + 0.1) return false; return R.measureDistanceBetween(f, v) < 0.02; }); }
export function faceProbe(shape, k){ var f = shape.faces[k], P = []; if (!f) return P; var T = [0.1, 0.3, 0.5, 0.7, 0.9];
  T.forEach(function(u){ T.forEach(function(w){ try { var q = f.pointOnSurface(u, w), p = [q.x, q.y, q.z]; try { q.delete && q.delete(); } catch (er) {} if (R.measureDistanceBetween(f, R.makeVertex(p)) < 0.02) P.push(p); } catch (e) {} }); });
  return P; }
// 点の うち 面の 上から 外れた（埋まった・無く なった）割合
export function probeGone(shape, P){ if (!P || !P.length) return 0; var n = 0; P.forEach(function(p){ if (!onFaces(shape, p)) n++; }); return n / P.length; }
// 中に 閉じた すき間（殻が 2 つ 以上）：面の 削除で 穴を 埋めた のに あとの 手順の 掘りが 中に 残る のを 見分ける（v0.9.157）
export function shellN(shape){ var oc = R.getOC(), ex = new oc.TopExp_Explorer(shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE), n = 0; try { while (ex.More()) { n++; ex.Next(); } } finally { try { ex.delete(); } catch (e) {} } return n; }
export function hasFace(shape, sg){ return shape.faces.some(function(f){ if (f.geomType !== sg.t) return false; var c = f.center; if (Math.hypot(c.x - sg.c[0], c.y - sg.c[1], c.z - sg.c[2]) > 0.5) return false;
  return Math.abs(R.measureArea(f) - sg.a) <= Math.max(1, sg.a * 0.01); }); }
// 押し引き（Fusion の 押し引き・v0.9.137）：op = { t:'pp', pl:{ o, x, n }, c:[u, v], d }（面 いくつもは fs:[{ pl, c, nm }]・v0.9.176）。面の 平面 pl に 乗る 平らな 面の うち、
//   面の 上の 点 o＋u·x＋v·(n×x) に いちばん 近い 面を その まま n の 向きに d だけ 押し出す（d＞0 は 足す・d＜0 は 中へ 削る）
function ppTool(s, op, ev){ var pl = op.pl, o = pl.o.map(ev), n = pl.n, x = pl.x, y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  var c = op.c || [0, 0], cu = ev(c[0]), cv = ev(c[1]), P = [0, 1, 2].map(function(i){ return o[i] + x[i] * cu + y[i] * cv; }), bb = s.boundingBox.bounds,
    d = op.d === 'thru' ? -(Math.hypot(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]) + 10) : ev(op.d);   // 貫通（v0.9.148）＝形の 大きさ より 長く 引っ込める
  if (!(Math.abs(d) > 1e-6)) throw new Error('距離が 0');
  var best = null, bd = Infinity; s.faces.forEach(function(f){ if (f.geomType !== 'PLANE') return; var q = f.center, m = f.normalAt(q);
    if (Math.abs(m.x * n[0] + m.y * n[1] + m.z * n[2]) < 0.999) return; if (Math.abs((q.x - o[0]) * n[0] + (q.y - o[1]) * n[1] + (q.z - o[2]) * n[2]) > 0.2) return;
    var k = Math.hypot(q.x - P[0], q.y - P[1], q.z - P[2]); if (k < bd) { bd = k; best = f; } });
  if (!best) {   // 大きさを 変えた 部材（セットの 枠の 大きさ・v0.9.192）：数で 書いた 面の 高さが 少し ずれる → 同じ 向きの いちばん 近い 平らな 面（ずれが 形の 大きさの 2 割 まで）
    var ext = Math.abs((bb[1][0] - bb[0][0]) * n[0]) + Math.abs((bb[1][1] - bb[0][1]) * n[1]) + Math.abs((bb[1][2] - bb[0][2]) * n[2]), lim = Math.max(1, ext * 0.2), bs = Infinity;
    s.faces.forEach(function(f){ if (f.geomType !== 'PLANE') return; var q = f.center, m = f.normalAt(q);
      if (m.x * n[0] + m.y * n[1] + m.z * n[2] < 0.999) return; var pd = Math.abs((q.x - o[0]) * n[0] + (q.y - o[1]) * n[1] + (q.z - o[2]) * n[2]); if (pd > lim) return;
      var sc = pd * 100 + Math.hypot(q.x - P[0], q.y - P[1], q.z - P[2]); if (sc < bs) { bs = sc; best = f; } }); }
  if (!best) throw new Error('押す 面が 見つからない');
  var t = R.basicFaceExtrusion(best, new R.Vector([n[0] * d, n[1] * d, n[2] * d]));
  return { t:d > 0 ? 'ext' : 'cut', tool:t }; }
// 押し引きで 外へ 出す とき 外形（base：掘る 前の 形）に 足す 形は、外形の 同じ 面（欠き・穴の 無い 面）から 押し出す（v0.9.165）。
//   本人「（切出水鉢）欠きの 上に 横線が 入るはず」：両脇の 面（欠きで 切れた 面）を そのまま 外形に 足すと 外形にも 欠きが でき、3D の 欠きの 辺が「外形の 辺」と 見られて 隠れ線から 落ちて いた
//   外形に その 面が 無い（欠きの 中の 壁 など）・押す 点が 面の 外 なら null（前と 同じ 形を 足す）
function ppBase(base, op, ev){ try { var b = ppTool(base, op, ev); if (b.t !== 'ext') return null;
    var pl = op.pl, o = pl.o.map(ev), n = pl.n, x = pl.x, y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]], c = op.c || [0, 0], cu = ev(c[0]), cv = ev(c[1]), P = [0, 1, 2].map(function(i){ return o[i] + x[i] * cu + y[i] * cv; });
    var bb = b.tool.boundingBox.bounds; for (var i = 0; i < 3; i++) if (P[i] < bb[0][i] - 0.5 || P[i] > bb[1][i] + 0.5) return null;
    return b.tool; } catch (e) { return null; } }
// 押し引きの 面の 一覧（v0.9.176）：op.pl・op.c が 1 つめ、op.fs＝[{ pl, c, nm }] が 足した 面。どれも 同じ 距離 d
export function ppFaces(op){ return [op].concat((op && op.fs || []).map(function(f){ return { t:'pp', pl:f.pl, c:f.c, d:op.d, nm:f.nm }; })); }
export function applyOps(ops, s, base, W, Dd, H, mg){
  var ev = function(x){ return evalNum(x, W, Dd, H); }, last = null;
  var run = function(t, tool, P, r, cf, btool){
    if (t === 'ext') { s = s.fuse(tool.clone()); base = base.fuse(btool || tool); }
    else if (t === 'cut') s = s.cut(tool);
    else if (t === 'fil') s = s.fillet(edgeHit(P, r));
    else if (t === 'cha') { CHA_S = s; try { s = s.chamfer(edgeHit(P, r, cf)); } finally { CHA_S = null; } } };
  ops.forEach(function(op, i){ if (!op || op.off || op.bad) return; try {   // bad＝前の 手順を 直して 作れなく なった 手順（v0.9.168：とばして 続ける・3D の 一覧で 赤 ⚠）
    if (op.t === 'ext' || op.t === 'cut') { var tool = opTool(op, ev, W, Dd, H, mg); last = { t:op.t, tool:tool.clone() }; run(op.t, tool); }
    else if (op.t === 'fil' || op.t === 'cha') { var P = (op.e || []).map(function(q){ return q.p.map(ev); }), r = ev(op.r);
      var cf = op.t === 'cha' && (op.k === 'two' || op.k === 'ang') ? { k:op.k, fl:!!op.fl, r2v:op.k === 'two' ? ev(op.r2) : 0, av:op.k === 'ang' ? ev(op.a) : 0 } : null;
      if (cf && !(cf.k === 'two' ? cf.r2v > 0 : cf.av > 0 && cf.av < 90)) throw new Error(cf.k === 'two' ? '距離 2 が 0' : '角度は 0〜90°');
      last = { t:op.t, P:P, r:r, cf:cf }; run(op.t, null, P, r, cf); }
    else if (op.t === 'pp' && op.fs && op.fs.length) {   // 面 いくつも（v0.9.176 本人「押し引きは 複数の 面を」）：どの 面も 同じ 前の 形で 道具を 作り、1 つに まとめて 足す／削る
      var FS = ppFaces(op), TL = FS.map(function(f){ return ppTool(s, f, ev); }), tt = TL[0].t, tool2 = TL[0].tool.clone(), bt2 = null;
      for (var q = 1; q < TL.length; q++) tool2 = tool2.fuse(TL[q].tool.clone());
      if (tt === 'ext') { FS.forEach(function(f, q){ var b = ppBase(base, f, ev) || TL[q].tool.clone(); bt2 = bt2 ? bt2.fuse(b) : b; }); }
      last = { t:tt, tool:tool2.clone(), btool:bt2 ? bt2.clone() : null }; run(tt, tool2, null, null, null, bt2); }
    else if (op.t === 'pp') { var tl = ppTool(s, op, ev), bt = tl.t === 'ext' ? ppBase(base, op, ev) : null; last = { t:tl.t, tool:tl.tool.clone(), btool:bt ? bt.clone() : null }; run(tl.t, tl.tool, null, null, null, bt); }   // 押し引き（v0.9.137）：面を そのまま 押し出す／引っ込める
    else if (op.t === 'mir') { if (!last) throw new Error('鏡で 写す 前の 手順が ない'); var n = op.n || [1, 0, 0], mo = (op.o || [0, 0, 0]).map(ev);   // 前の 手順の 道具（形）か 辺を 鏡で 写して もう 1 度
      if (last.tool) run(last.t, last.tool.clone().mirror(n, mo), null, null, null, last.btool ? last.btool.clone().mirror(n, mo) : null); else run(last.t, null, last.P.map(function(q){ return mirP(q, n, mo); }), last.r, last.cf); last = null; }
    else if (op.t === 'sk') {}   // スケッチ だけ（形は 変えない。押し出しの 元に 残す・v0.9.149）
    else throw new Error('知らない 手順 ' + op.t);
  } catch (e) { var er = new Error('手順 ' + (i + 1) + ' が 作れない：' + (e && e.message || (/WebAssembly/.test(String(e)) ? 'CAD で 計算 できない 大きさ・形（面より 大きい など）' : e))); er.op = i; throw er; } });
  return { s:s, base:base };
}
// 弓形（bow・v0.9.131）：zumen-3d.js の bowZ・bowY と 同じ 曲げ。前の 面を 左右の 端ほど 奥へ（中心 0・端で rise、奥行 back より 奥は 後ろの 面へ 向けて 0 に）、
//   arch は 天端を 端ほど 下げる（高さ y0 から 上へ だんだん）。three は 形を 細かく 区切って 曲げるが、CAD は 曲げられない ので
//   側面の 外形を 左右 いくつかの 所で 曲げた 断面に して つなぐ（loft）・天面は 高さ ごとの 断面を つなぐ。正面の 外形は 図に 弓形で 描いて ある ので その まま
export function bowFns(B, W, Dd, H){ var a = W / 2, sag = function(x, rs){ if (!(rs > 0)) return 0; var r = (a * a + rs * rs) / (2 * rs), xx = Math.max(-a, Math.min(a, x)); return r - Math.sqrt(r * r - xx * xx); };
  var bk = Math.min(B.back || 0, Dd - 1), y0 = B.y0 || 0, cl = function(t){ return Math.max(0, Math.min(1, t)); };
  return { bk:bk, y0:y0, d:function(x, d){ return d + sag(x, B.rise) * cl((Dd - d) / (Dd - bk)); }, y:function(x, y){ return B.arch > 0 ? y - sag(x, B.arch) * cl((y - y0) / (H - y0)) : y; },
    // 戻す（図に 曲げて 描いた 点 → 曲げる 前）
    ud:function(x, d){ var r = sag(x, B.rise); if (d - r <= bk) return d - r; var k = Dd - bk - r; return k > 1e-9 ? (d * (Dd - bk) - r * Dd) / k : d; },
    uy:function(x, y){ if (!(B.arch > 0) || y <= y0) return y; var r = sag(x, B.arch), k = H - y0 - r; return k > 1e-9 ? y0 + (y - y0) * (H - y0) / k : y; } }; }
// 側面は 左右 12 か所の 断面を まっすぐ つなぐ（ruled。なめらかに つなぐと 交わりの 計算が 4 倍 遅い）。曲げは 前後・上下には まっすぐ（d・y に 1 次）なので 区切りは 曲げの 効き始め（d＝back・y＝y0）だけで よい。左右（x）に 伸びる 辺は 弓形に 曲がる ので L ごとに 区切る
function cutAt(P, k, c){ var o = []; P.forEach(function(q, i){ var b = P[(i + 1) % P.length]; o.push(q); if ((q[k] - c) * (b[k] - c) < -1e-9) { var t = (c - q[k]) / (b[k] - q[k]); o.push([q[0] + (b[0] - q[0]) * t, q[1] + (b[1] - q[1]) * t]); } }); return o; }
function densX(P, L, dmax){ var o = []; P.forEach(function(q, i){ var b = P[(i + 1) % P.length], n = dmax != null && q[1] >= dmax - 1e-6 && b[1] >= dmax - 1e-6 ? 1 : Math.max(1, Math.ceil(Math.abs(b[0] - q[0]) / L)); for (var k = 0; k < n; k++) o.push([q[0] + (b[0] - q[0]) * k / n, q[1] + (b[1] - q[1]) * k / n]); }); return o; }
function dens(P, L){ var o = []; P.forEach(function(q, i){ var b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - q[0], b[1] - q[1]) / L)); for (var k = 0; k < n; k++) o.push([q[0] + (b[0] - q[0]) * k / n, q[1] + (b[1] - q[1]) * k / n]); }); return o; }
function xsOf(W, mg){ var a = W / 2, N = 12, o = [-a - mg]; for (var k = 0; k <= N; k++) o.push(-a * Math.cos(Math.PI * k / N)); o.push(a + mg); return o; }
// 曲げる 前の 形で 円弧の 区間（R など）を 決め、曲げた 断面にも 同じ 区間で 弧を 引く（点の 列の ままだと R が 細い 平らな 帯に なり R の 始まりの 線が 出ない）
function bowRuns(P, f){ var A = arcRuns(P); return { st:A.st, n:P.length, runs:A.runs.map(function(r){ return r[2] ? [r[0], r[1], f(r[2])] : r; }) }; }
export function bowSide(out, bw, W, Dd, H, mg){ var P = clean(cutAt(cutAt(clean(out), 0, bw.bk), 1, bw.y0));
  var secs = xsOf(W, mg).map(function(x){ var f = function(q){ return [bw.d(x, q[0]), bw.y(x, q[1])]; }; return poly(P.map(f), true, bowRuns(P, f)).sketchOnPlane('YZ', [x, 0, 0]); });
  return secs[0].loftWith(secs.slice(1), { ruled:true }); }
export function bowTop(out, so, bw, W, Dd, H, mg){ var P = clean(cutAt(densX(clean(out), W / 24, Dd), 1, bw.bk));
  // 側面の 前の 線（高さ y で 前から いくら 奥か）に 沿って 天面の 形を 倒す（zumen-3d.js の leanTop と 同じ：前ほど 大きく、後ろは そのまま）
  var fAt = function(y){ if (!so) return 0; var d = Infinity, n = so.length; for (var i = 0; i < n; i++) { var a = so[i], b = so[(i + 1) % n]; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue; d = Math.min(d, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } return isFinite(d) ? d : 0; };
  // 天端が 弓形（arch）の とき 側面は 左右の 端ほど 上下に 縮む（bowSide の bw.y）→ 端の 前の 線は まん中より 寝る。
  //   前は まん中の 傾きで 倒して いた ため、斜めの 所の 縦の 角の R が 上ほど 側面の 前の 面に 削られ 角に なって いた（v0.9.141 本人「モデルの 面取りが おかしい」洋型 竿石）
  //   → 点ごとに その x で 曲げる 前の 高さ（bw.uy）に 戻して 前の 線を 見る。断面の 高さは 端（x＝±W/2）での 折れ目も 足す
  //   天端の 前の R（側面の 前の 線の 上の 曲がり）より 上は 前の 直線を そのまま 延ばす（R に 沿って 倒すと 断面の あいだの 弦で 角に 段が できる）
  var yT = -Infinity, sT = 0; (so || []).forEach(function(p, i){ var q = so[(i + 1) % so.length], dy = q[1] - p[1]; if (Math.abs(dy) < 1e-6 || Math.hypot(q[0] - p[0], dy) < 20) return;
    var yt = Math.max(p[1], q[1]), s = (q[0] - p[0]) / dy, dt = p[0] + s * (yt - p[1]); if (Math.abs(fAt(yt - 0.01) - (dt - s * 0.01)) > 0.05) return; if (yt > yT) { yT = yt; sT = s; } });
  var fLn = function(y){ return isFinite(yT) && y > yT ? fAt(yT) + sT * (y - yT) : fAt(y); };
  var cy = function(y){ return Math.max(0.5, Math.min(H - 0.5, y)); }, fXY = function(x, y){ return fLn(cy(bw.uy(x, cy(y)))); }, a = W / 2;
  var ys = []; (so || []).forEach(function(q){ ys.push(q[1]); var e = bw.y(a, q[1]); if (Math.abs(e - q[1]) > 0.5) ys.push(e); });
  ys = ys.filter(function(y){ return y > 0.5 && y < H - 0.5; }).sort(function(p, q){ return p - q; }).filter(function(y, i, A){ return !i || y - A[i - 1] > 4; });
  ys = [-mg].concat(ys, [H + mg]); var fy = ys.map(function(y){ return fAt(cy(y)); }), lo = Math.min.apply(null, fy), fe = ys.map(function(y){ return fXY(a, y); });
  // 前の 線の 折れ目 だけ 残す（まっすぐ 続く 所の 断面は 要らない）：まん中と 端の どちらかで 折れて いれば 残す
  var bend = function(F, i){ var t = (ys[i] - ys[i - 1]) / (ys[i + 1] - ys[i - 1]); return Math.abs(F[i] - (F[i - 1] + (F[i + 1] - F[i - 1]) * t)) > 0.3; };
  var keep = ys.map(function(y, i){ if (!i || i === ys.length - 1) return true; return bend(fy, i) || bend(fe, i); });
  ys = ys.filter(function(y, i){ return keep[i]; }); fy = fy.filter(function(y, i){ return keep[i]; }); fe = fe.filter(function(y, i){ return keep[i]; });
  var fq = function(i){ return function(q){ var d = q[1] + (fXY(q[0], ys[i]) - lo) * Math.max(0, Math.min(1, 1 - q[1] / Dd)); return [q[0], bw.d(q[0], d)]; }; }, sec = function(i){ return P.map(fq(i)); };
  if (fy.concat(fe).every(function(f){ return Math.abs(f - lo) < 0.3; })) return onXY(sec(0), -mg, H + 2 * mg);   // 倒れない（前が まっすぐ 立つ）＝弓形の 天面を 押し出す だけ（円弧は 円弧に）
  var secs = ys.map(function(y, i){ return poly(sec(i), true, bowRuns(P, fq(i))).sketchOnPlane('XY', [0, 0, y]); });
  return secs[0].loftWith(secs.slice(1), { ruled:true }); }
// 拝み（前の 面 d0 から 奥 depth へ 1/4 円で 高さ 0 へ 縮む 穴）：断面を 並べて つなぐ（loft）
// 点の 列を 間引く（閉じた 列・ずれ tol mm 以内：Douglas–Peucker）。拝みの 断面を 細かい 点の まま つなぐと 面が 数百 枚に なり 隠れ線が とても 遅い（v0.9.120）
function thin(P, tol){ var n = P.length; if (n < 8) return P; var keep = new Array(n).fill(false), far = 0, fd = -1;
  P.forEach(function(q, i){ var d = Math.hypot(q[0] - P[0][0], q[1] - P[0][1]); if (d > fd) { fd = d; far = i; } }); keep[0] = keep[far] = true;
  var dp = function(a, b){ if (b - a < 2) return; var A = P[a], B = P[b % n], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-9, mx = -1, mi = -1;
    for (var i = a + 1; i < b; i++) { var q = P[i % n], d = Math.abs((q[0] - A[0]) * dy - (q[1] - A[1]) * dx) / L; if (d > mx) { mx = d; mi = i; } }
    if (mx > tol) { keep[mi % n] = true; dp(a, mi); dp(mi, b); } };
  dp(0, far); dp(far, n); return P.filter(function(q, i){ return keep[i]; }); }
function ogami(h, Dd, mg){
  var P = thin(clean(h.pts), 0.15), yb = Math.min.apply(null, P.map(function(q){ return q[1]; })), y0 = Math.max(yb, 0), d0 = h.d0 || 0, L = Math.max(h.depth - d0, 1), N = 12, back = h.from === 'back';
  var dd = function(d){ return back ? Dd - d : d; }, ring = function(d, k){ return poly(P.map(function(q){ return [q[0], q[1] > y0 ? y0 + (q[1] - y0) * k : q[1]]; }), true).sketchOnPlane('XZ', [0, dd(d), 0]); };
  var first = poly(P, true).sketchOnPlane('XZ', [0, (back ? Dd - d0 : -mg) + d0 + mg, 0]).extrude(d0 + mg), secs = [];   // 前の 面から d0 までは 形の まま
  for (var s = 0; s <= N; s++) { var th = s / N * Math.PI / 2; secs.push(ring(d0 + L * Math.sin(th), Math.max(Math.cos(th), 0.01))); }
  return first.fuse(secs[0].loftWith(secs.slice(1), { ruled:false }));
}
// 両端で 細く なって 消える 削り（側面の 断面を x0〜x1、その 外 taper で 点へ）
function taper(h){
  var P = clean(h.pts), ap = h.pts[h.apex || 0], xa = h.x0 - h.taper, xb = h.x1 + h.taper;
  var sec = function(x){ return poly(P, true).sketchOnPlane('YZ', [x, 0, 0]); };
  var mid = onYZ(P, h.x0, h.x1 - h.x0);
  var a = sec(h.x0).loftWith([], { endPoint:[xa, ap[0], ap[1]] }), b = sec(h.x1).loftWith([], { endPoint:[xb, ap[0], ap[1]] });
  return mid.fuse(a).fuse(b);
}
// 天端の 四方と 縦の 四辺が 同じ R の 角を 球で 丸める（zumen-3d.js の ballCorners と 同じ 決め方）
function ballCorners(s, v, W, Dd, H, mg){
  var tO = v.top && v.top.out, fO = v.front.out, sO = v.side && v.side.out; if (!tO || !sO) return s;
  var near = function(a, b){ return Math.abs(a - b) < 0.3; }, rOf = function(out, ex, ey){ var a = Infinity, b = Infinity; out.forEach(function(q){ if (near(q[0], ex)) a = Math.min(a, Math.abs(q[1] - ey)); if (near(q[1], ey)) b = Math.min(b, Math.abs(q[0] - ex)); }); return isFinite(a) && isFinite(b) && near(a, b) && a > 0.5 ? a : 0; };
  [-1, 1].forEach(function(sx){ [0, 1].forEach(function(bk){
    var rf = rOf(fO, sx * W / 2, H), rs = rOf(sO, bk ? Dd : 0, H), rt = rOf(tO, sx * W / 2, bk ? Dd : 0);
    if (!(rf > 0) || !near(rf, rs) || !near(rf, rt) || rf * 2 > Math.min(W, Dd, H)) return;
    var r = rf, cx = sx * (W / 2 - r), cy = bk ? Dd - r : r, cz = H - r, e = mg, sy = bk ? 1 : -1;
    var box = R.makeBox([cx, cy, cz], [cx + sx * (r + e), cy + sy * (r + e), cz + r + e]);
    var ball = R.makeSphere(r).translate([cx, cy, cz]).intersect(box.clone());
    s = s.cut(box).fuse(ball); }); });
  return s;
}

// 香箱（v0.9.145 本人「竿石の 上部の 形状が 違う」＝和型 高級型の 天場）：天端の 四隅を 内へ 寄せて 辺を ふくらませる（平面で 枕の 形）。
//   kobako：{ k＝四隅を 寄せる mm（辺の 中は 0・角で k）, y0＝水ダレの 下の 高さ（ここから 上を 作り直す）, y1＝寄せが k に なる 高さ（水ダレの 上） }
//   高さ ごとの 断面＝正面・側面の 外形の その 高さの 幅の 四角 → 四隅を kk 寄せ、辺は 中で 元の 幅に 戻る 放物線（2 次の ベジエ）。
//   y0〜y1 は 2 断面を まっすぐ つなぐ（水ダレ）、y1 から 上は 外形の 点の 高さで 断面を なめらかに つなぐ。四隅の 折れ目は 平面図の 斜めの 線
export function kbSpan(out, z){ var lo = Infinity, hi = -Infinity, n = out.length; for (var i = 0; i < n; i++) { var a = out[i], b = out[(i + 1) % n];
    if (Math.abs(a[1] - z) < 1e-7) { lo = Math.min(lo, a[0]); hi = Math.max(hi, a[0]); }
    if ((a[1] - z) * (b[1] - z) < 0) { var x = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); lo = Math.min(lo, x); hi = Math.max(hi, x); } }
  return hi > lo ? [lo, hi] : null; }
export function kbLevels(v, H){ var K = v.kobako, y0 = K.y0, y1 = Math.max(K.y1 || y0, y0 + 0.01), zs = [];
  [v.front.out, v.side && v.side.out].forEach(function(o){ (o || []).forEach(function(q){ if (q[1] > y1 + 0.05 && q[1] < H - 0.05) zs.push(q[1]); }); });
  zs.sort(function(a, b){ return a - b; }); zs = zs.filter(function(z, i){ return !i || z - zs[i - 1] > 0.2; });
  return { y0:y0, y1:y1, dome:[y1].concat(zs, [H]) }; }
export function kbSec(v, W, Dd, H, z){ var K = v.kobako, y0 = K.y0, y1 = Math.max(K.y1 || y0, y0 + 0.01), zz = Math.min(Math.max(z, 0), H - 1e-4);
  var fx = kbSpan(v.front.out, zz) || [-W / 2, W / 2], fy = v.side && v.side.out ? (kbSpan(v.side.out, zz) || [0, Dd]) : [0, Dd];
  return { cx:(fx[0] + fx[1]) / 2, ax:(fx[1] - fx[0]) / 2, cy:(fy[0] + fy[1]) / 2, ay:(fy[1] - fy[0]) / 2, kk:K.k * Math.max(0, Math.min(1, (z - y0) / (y1 - y0))) }; }
function kobako(s, v, W, Dd, H, mg){
  var L = kbLevels(v, H);
  var sec = function(z){ var c = kbSec(v, W, Dd, H, z), ex = c.ax - c.kk, ey = c.ay - c.kk, A = [c.cx + ex, c.cy - ey], B = [c.cx + ex, c.cy + ey], C = [c.cx - ex, c.cy + ey], D0 = [c.cx - ex, c.cy - ey];
    return R.draw(A).quadraticBezierCurveTo(B, [c.cx + c.ax + c.kk, c.cy]).quadraticBezierCurveTo(C, [c.cx, c.cy + c.ay + c.kk])
      .quadraticBezierCurveTo(D0, [c.cx - c.ax - c.kk, c.cy]).quadraticBezierCurveTo(A, [c.cx, c.cy - c.ay - c.kk]).close().sketchOnPlane('XY', [0, 0, z]); };
  var body = s.intersect(R.makeBox([-W / 2 - mg, -mg, -mg], [W / 2 + mg, Dd + mg, L.y0]));
  var led = sec(L.y0).loftWith([sec(L.y1)], { ruled:true });
  var ds = L.dome.map(sec), dome = ds[0].loftWith(ds.slice(1), { ruled:false });
  return body.fuse(led).fuse(dome); }

// 弓形の 部材の 肩の 角（天端の 前後 と 縦の 角の 三つの R が 出会う 所）を 球で 丸める（v0.9.141 本人「こんな 形に して」＝球の 角）。
//   弓形は 面が 曲がって 向きも 直角で ない ので ballCorners の 箱の 入れ替えは 段が できる → 角の 箱から 球（R＋少し）の 外だけ 削る（球より 内の 面は そのまま）
//   球の 中心：左右＝側面から R・高さ＝正面図の 肩の R の 中心（正面図は 曲げた 形で 描いて ある）・前後＝側面図の 天端の R の 中心を 曲げた 所
function arcsOf(out){ var P = clean(out), A = arcRuns(P), n = P.length, o = []; A.runs.forEach(function(r){ if (r[2] || r[1] - r[0] < 3) return; var a = P[r[0] % n], b = P[Math.floor((r[0] + r[1]) / 2) % n], c = P[r[1] % n], C = circ(a, b, c); if (C) o.push(C); }); return o; }
function bowBalls(s, v, bw, W, Dd, H, mg){
  var fO = v.front.out, sO = v.side && v.side.out, tO = v.top && v.top.out; if (!sO || !tO) return s;
  var near = function(a, b, t){ return Math.abs(a - b) < (t || 0.3); }, fA = arcsOf(fO), sA = arcsOf(sO), tA = arcsOf(tO), e = 0.2;
  [-1, 1].forEach(function(sx){
    var cf = fA.filter(function(C){ return C.r > 0.5 && C.y > H / 2 && near(C.x, sx * (W / 2 - C.r)); })[0]; if (!cf) return;
    var r = cf.r, xc = sx * (W / 2 - r);
    [0, 1].forEach(function(bk){
      var cs = sA.filter(function(C){ return near(C.r, r) && near(C.y, H - r, 0.5) && (bk ? near(C.x, Dd - r, 0.5) : C.x < Dd / 2); })[0];
      var ct = tA.filter(function(C){ return near(C.r, r) && near(C.x, sx * (W / 2 - r)) && (bk ? C.y > Dd / 2 : C.y < Dd / 2); })[0];
      if (!cs || !ct || r * 2 > Math.min(W, Dd, H)) return;
      // 高さ：正面図の 肩の R と 側面の 天端の R（曲げで 少し 下がる）の ずれが 小さい（1.5 mm 以下）なら まん中に（どちらの R にも 溝を 作らない）。大きい とき（香炉）は 正面図の まま
      var dz = bw.y(xc, cs.y) - cf.y, dc = bw.d(xc, cs.x), zc = cf.y + (Math.abs(dz) <= 1.5 ? dz / 2 : 0), R1 = r + e, L = 2 * r + mg, sy = bk ? 1 : -1, c = [xc, dc, zc], h = 0.5;
      // 三つの R の 向き（曲げた 形で）：天端の 前／後ろの R（x に 沿う）・縦の R（上へ）・肩の R（奥行に 沿う）。それぞれの 向きに 直角な 面で 角の 所を 切り出す（向きが 直角で なくても 段が 出ない）
      var zOf = function(x){ return bw.y(x, H) - r; }, t1 = [sx, bw.d(xc + sx * h, cs.x) - bw.d(xc - sx * h, cs.x), zOf(xc + sx * h) - zOf(xc - sx * h)];
      var sl = function(y){ var best = bk ? -Infinity : Infinity, n = sO.length; for (var i = 0; i < n; i++) { var a = sO[i], b = sO[(i + 1) % n]; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue; var d = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); best = bk ? Math.max(best, d) : Math.min(best, d); } return best; };
      var y1 = cs.y - 10, y2 = cs.y - 30, ds = isFinite(sl(y1)) && isFinite(sl(y2)) ? (sl(y1) - sl(y2)) / 20 : 0, k = bw.uy(xc, zc + 1) - bw.uy(xc, zc);   // 側面の 前／後ろの 線の 傾き（曲げで 上下に 縮む 分も）
      var t2 = [0, ds * k, 1], t3 = [0, sy, 0];
      var half = function(n){ var l = Math.hypot(n[0], n[1], n[2]), u = [n[0] / l, n[1] / l, n[2] / l], b0 = R.makeBox([0, -L, -L], [L, L, L]), ax = [0, -u[2], u[1]], al = Math.hypot(ax[0], ax[1], ax[2]), an = Math.acos(Math.max(-1, Math.min(1, u[0]))) * 180 / Math.PI;
        if (al > 1e-9) b0 = b0.rotate(an, [0, 0, 0], ax); else if (u[0] < 0) b0 = b0.rotate(180, [0, 0, 0], [0, 0, 1]); return b0.translate(c); };
      var ball = R.makeSphere(R1).translate(c);
      try { var wedge = half(t1).intersect(half(t2)).intersect(half(t3)); s = s.cut(wedge.cut(ball)); } catch (er) {}
    }); });
  return s;
}
// three.js に 渡す 形：三角（位置・法線・番号）と かどの 線（B-rep の 辺）。tol＝面の 細かさ（mm）
export function toMesh(shape, tol){
  var m = shape.mesh({ tolerance:tol || 0.2, angularTolerance:0.2 }), e = shape.meshEdges({ tolerance:tol || 0.2, angularTolerance:0.2 });
  return { pos:m.vertices, nrm:m.normals, idx:m.triangles, edges:e.lines, fg:m.faceGroups };   // fg：面ごとの 三角の 範囲（shape.faces と 同じ 順・3D で 面を 選ぶ）
}
// 3D の 画面の かどの 線（v0.9.138）：CAD の 辺 から、図（hlr）で 消す つなぎ目（softSegs の soft：同じ 曲面を 区切った 帯の 境目・円筒の つなぎ目・R と R）を 外す。
//   本人（2026-11-30）「やたら 縦線が 出てます」＝弓形の 天端・前・底が 断面ごとの 帯（12 か所）に 分かれ、3D の 線（三角の 角度で 選ぶ featureEdges）が 帯の 境目ごとに 縦線を 出して いた。
//   図と 同じ 決め方に して、同じ 曲面は 1 つの 面に 見せる。答え：{ lines:[x,y,z, x,y,z …]（線分の 組）, soft:[…]（外した 境目の 線分）, on(q)（点が 外した 境目の 上か：法線を ならす のに 使う） }
export function hardEdges(shape, tol){
  var e = shape.meshEdges({ tolerance:tol || 0.2, angularTolerance:0.2 }), Ls = e.lines, S = softSegs(shape).filter(function(sg){ return sg[3] === 'soft'; });
  var cell = 4, G = {}, key = function(x, y, z){ return x + ',' + y + ',' + z; };
  S.forEach(function(sg, i){ var a = sg[0], b = sg[1];
    for (var x = Math.floor(Math.min(a[0], b[0]) / cell - 0.1); x <= Math.floor(Math.max(a[0], b[0]) / cell + 0.1); x++) for (var y = Math.floor(Math.min(a[1], b[1]) / cell - 0.1); y <= Math.floor(Math.max(a[1], b[1]) / cell + 0.1); y++) for (var z = Math.floor(Math.min(a[2], b[2]) / cell - 0.1); z <= Math.floor(Math.max(a[2], b[2]) / cell + 0.1); z++) (G[key(x, y, z)] = G[key(x, y, z)] || []).push(i); });
  // 点 q が soft の 線分の 上か（曲線の 辺は 24 区切りの 弦 なので 少し ゆるく 0.3 mm）
  var on = function(q){ var L = G[key(Math.floor(q[0] / cell), Math.floor(q[1] / cell), Math.floor(q[2] / cell))]; if (!L) return false;
    return L.some(function(i){ var a = S[i][0], b = S[i][1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = l2 > 1e-12 ? ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / l2 : 0; t = Math.max(0, Math.min(1, t));
      return Math.hypot(a[0] + d[0] * t - q[0], a[1] + d[1] * t - q[1], a[2] + d[2] * t - q[2]) < 0.3; }); };
  var out = [], soft = [];
  for (var i = 0; i + 5 < Ls.length; i += 6) { var a = [Ls[i], Ls[i + 1], Ls[i + 2]], b = [Ls[i + 3], Ls[i + 4], Ls[i + 5]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    (on(m) ? soft : out).push(a[0], a[1], a[2], b[0], b[1], b[2]); }
  return { lines:out, soft:soft, on:on };
}
export function compound(L){ return R.makeCompound(L); }
export function box(a, b){ return R.makeBox(a, b); }
export function volume(shape){ return R.measureVolume ? R.measureVolume(shape) : NaN; }

// 図の 線（見える 線・隠れ線）を CAD の 立体から：向きごとの カメラ（dir＝見る 人の 側・x＝図の 右）。答えは 図の mm [u 右, v 上]（原点＝立体の 原点の 投影）
var CAMS = { front:[[0, -1, 0], [1, 0, 0]], right:[[1, 0, 0], [0, 1, 0]], top:[[0, 0, 1], [1, 0, 0]], back:[[0, 1, 0], [-1, 0, 0]], left:[[-1, 0, 0], [0, -1, 0]], bottom:[[0, 0, -1], [1, 0, 0]],
  iso:[[-1 / Math.sqrt(3), -1 / Math.sqrt(3), 1 / Math.sqrt(3)], [1 / Math.SQRT2, -1 / Math.SQRT2, 0]] };
// L＝部材が 何個も（compound）の ときの 図に 出さない 線（softSegs を 置いた 所に ずらした もの）。省くと shape から 作る
export function hlr(shape, view, L){
  var c = CAMS[view]; if (!c) throw new Error('向き ' + view);
  // 見る 向きを ごく わずか（100 万分の 1）傾ける：真上から 円筒の 穴と 横穴の 交わりを 見ると 線が 重なって 隠れ線の 計算が 10 秒 以上 かかる（中台 亀腹）→ 0.01 秒（ずれは 0.001 mm 未満・v0.9.120）
  var d0 = c[0], dn = Math.hypot(d0[0], d0[1], d0[2]), dT = [d0[0] / dn + 1e-6, d0[1] / dn + 0.7e-6, d0[2] / dn + 0.3e-6], tn = Math.hypot(dT[0], dT[1], dT[2]); dT = dT.map(function(v){ return v / tn; });
  var xd = c[1][0] * dT[0] + c[1][1] * dT[1] + c[1][2] * dT[2], xT = [c[1][0] - xd * dT[0], c[1][1] - xd * dT[1], c[1][2] - xd * dT[2]], xn = Math.hypot(xT[0], xT[1], xT[2]); xT = xT.map(function(v){ return v / xn; });
  var p = R.drawProjection(shape, new R.ProjectionCamera([0, 0, 0], dT, xT));
  var d = [d0[0] / dn, d0[1] / dn, d0[2] / dn], x = c[1], y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  var pj = function(q){ return [q[0] * x[0] + q[1] * x[1] + q[2] * x[2], q[0] * y[0] + q[1] * y[1] + q[2] * y[2]]; }, dot = function(n){ return n ? n[0] * d[0] + n[1] * d[1] + n[2] * d[2] : 0; };
  // 消す 線：①なめらかな 境目・つなぎ目（輪郭に なる 所＝片方が 手前・片方が 奥 向き は 残す）②隠れ線の うち 外形の 辺（両側とも 外形の 面）
  var SV = [], SH = [];
  (L || softSegs(shape)).forEach(function(sg){ var u = dot(sg[2][0]), v = dot(sg[2][1]), q = [pj(sg[0]), pj(sg[1])];
    if (sg[3] === 'soft') { if (sg[2][0] && sg[2][1] && Math.abs(u) > 0.05 && Math.abs(v) > 0.05 && u * v > 0) { if (u > 0) SV.push(q); SH.push(q); } }   // 見える 線を 消すのは 手前を 向く 境目だけ（奥の 面の 境目が 手前の 角の 線に 重なって 消して いた・v0.9.126）
    else if (sg[3] === 'outer') SH.push(q); });
  var grid = function(S){ var G = {}, cell = 5; S.forEach(function(sg, i){ var x0 = Math.floor((Math.min(sg[0][0], sg[1][0]) - 0.1) / cell), x1 = Math.floor((Math.max(sg[0][0], sg[1][0]) + 0.1) / cell), y0 = Math.floor((Math.min(sg[0][1], sg[1][1]) - 0.1) / cell), y1 = Math.floor((Math.max(sg[0][1], sg[1][1]) + 0.1) / cell);   // 升の 境に のる 線（149.99999 と 150）も 拾う ように 0.1 mm 広げる（v0.9.131）
      for (var a = x0; a <= x1; a++) for (var b = y0; b <= y1; b++) (G[a + ',' + b] = G[a + ',' + b] || []).push(sg); }); return function(q){ return G[Math.floor(q[0] / cell) + ',' + Math.floor(q[1] / cell)] || []; }; };
  var mkOn = function(S){ var g = grid(S); return function(q){ return g(q).some(function(sg){ var a = sg[0], b = sg[1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 1e-12 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) < 0.05; }); }; };
  var keep = function(Q, S){ if (!S.length) return Q; var on = mkOn(S); return Q.filter(function(g){ return !(on(g.a) && on(g.b) && on([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2])); }); };
  var dup = function(Q){ var seen = {}, k = function(q){ return Math.round(q[0] * 50) + ',' + Math.round(q[1] * 50); };   // 重なった 同じ 線（輪郭と つなぎ目）は 1 本に
    return Q.filter(function(g){ var a = k(g.a), b = k(g.b), key = a < b ? a + '|' + b : b + '|' + a; if (seen[key]) return false; seen[key] = 1; return true; }); };
  // 真横から 見た 曲線（途中で 止まる R の 棚 など）は 投影の 計算で 端が 立体の 外へ 1 mm ほど はみ出す → 立体の 幅に 収める（v0.9.237：外形の 枠が ずれて、手順を 戻した とき 寸法が ついて 来なかった）
  var fitB = function(Q){ return Q; };
  if (!L) try { var mv = shape.mesh({ tolerance:0.2, angularTolerance:0.3 }).vertices, b0 = [Infinity, Infinity], b1 = [-Infinity, -Infinity];
    for (var i = 0; i + 2 < mv.length; i += 3) { var q0 = pj([mv[i], mv[i + 1], mv[i + 2]]); for (var k0 = 0; k0 < 2; k0++) { if (q0[k0] < b0[k0]) b0[k0] = q0[k0]; if (q0[k0] > b1[k0]) b1[k0] = q0[k0]; } }
    var cl = function(q){ return [0, 1].map(function(k){ return q[k] < b0[k] - 0.2 ? b0[k] : q[k] > b1[k] + 0.2 ? b1[k] : q[k]; }); };
    if (isFinite(b0[0])) fitB = function(Q){ return Q.map(function(g){ return Object.assign({}, g, { a:cl(g.a), b:cl(g.b) }); }).filter(function(g){ return Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1]) > 1e-3; }); }; } catch (e) { console.warn('hlr fit', e); }
  var vis = dup(keep(fitB(segs(p.visible)), SV)), hid = dup(keep(fitB(segs(p.hidden)), SH));
  // 見える 線と 重なる 隠れ線は 出さない
  if (hid.length && vis.length) { var onV = mkOn(vis.map(function(g){ return [g.a, g.b]; })); hid = hid.filter(function(g){ return !(onV(g.a) && onV(g.b) && onV([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2])); }); }
  return { vis:vis, hid:hid };
}
// 外形の 線（v0.9.139）：見える 線の うち 片側が 立体の 外（何も 無い）の 線に o＝1。3D で 形を 変えた 部材の 図の 外形（太い 線）を 3D から かく ため。
//   立体の 三角を 図の 向きに 写して 升目に 塗り、線の 両脇（升 2.5 個 分）の 片方だけ 塗って ない ものを 外形と みる
export function outlineMark(shape, view, vis){
  var c = CAMS[view]; if (!c || !vis || !vis.length) return vis; var d0 = c[0], dn = Math.hypot(d0[0], d0[1], d0[2]), d = [d0[0] / dn, d0[1] / dn, d0[2] / dn], x = c[1], y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  var m = shape.mesh({ tolerance:0.5, angularTolerance:0.3 }), V = m.vertices, T = m.triangles, n = V.length / 3, U = new Float64Array(n), W = new Float64Array(n), u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (var i = 0; i < n; i++) { var px = V[3 * i], py = V[3 * i + 1], pz = V[3 * i + 2]; U[i] = px * x[0] + py * x[1] + pz * x[2]; W[i] = px * y[0] + py * y[1] + pz * y[2]; u0 = Math.min(u0, U[i]); u1 = Math.max(u1, U[i]); v0 = Math.min(v0, W[i]); v1 = Math.max(v1, W[i]); }
  var cs = Math.max(0.25, Math.max(u1 - u0, v1 - v0) / 1200), pad = 4, nx = Math.ceil((u1 - u0) / cs) + 2 * pad, ny = Math.ceil((v1 - v0) / cs) + 2 * pad, G = new Uint8Array(nx * ny);
  var gx = function(u){ return (u - u0) / cs + pad; }, gy = function(v){ return (v - v0) / cs + pad; };
  for (var t = 0; t < T.length; t += 3) { var A = T[t], B = T[t + 1], C = T[t + 2], ax = gx(U[A]), ay = gy(W[A]), bx = gx(U[B]), by = gy(W[B]), cx = gx(U[C]), cy = gy(W[C]);
    var ar = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(ar) < 1e-9) continue; var sg = ar > 0 ? 1 : -1, e = 0.05;
    var i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), i1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), j1 = Math.min(ny - 1, Math.ceil(Math.max(ay, by, cy)));
    for (var j = j0; j <= j1; j++) for (var k = i0; k <= i1; k++) { var qx = k + 0.5, qy = j + 0.5;
      if (sg * ((bx - ax) * (qy - ay) - (by - ay) * (qx - ax)) >= -e * Math.abs(ar) && sg * ((cx - bx) * (qy - by) - (cy - by) * (qx - bx)) >= -e * Math.abs(ar) && sg * ((ax - cx) * (qy - cy) - (ay - cy) * (qx - cx)) >= -e * Math.abs(ar)) G[j * nx + k] = 1; } }
  var full = function(u, v){ var k = Math.floor(gx(u)), j = Math.floor(gy(v)); return k >= 0 && j >= 0 && k < nx && j < ny && G[j * nx + k] === 1; }, off = cs * 2.5;
  vis.forEach(function(g){ var du = g.b[0] - g.a[0], dv = g.b[1] - g.a[1], L = Math.hypot(du, dv); if (L < 1e-6) return; var nu = -dv / L * off, nv = du / L * off, ts = L < cs * 6 ? [0.5] : [0.2, 0.5, 0.8], k = 0;
    ts.forEach(function(t){ var pu = g.a[0] + du * t, pv = g.a[1] + dv * t; if (full(pu + nu, pv + nv) !== full(pu - nu, pv - nv)) k++; });
    if (k * 2 > ts.length) g.o = 1; else delete g.o; });
  return vis; }
// 図に 出さない 辺の 3D の 線分：[a, b, [n1, n2], 種類]。種類 soft＝つなぎ目（seam）・なめらかな 境目（両側の 面の 向きの ちがい 15° 未満：点の 列から 作った 曲面の 細かい 面の 境目・R の 始まり）
// outer＝外形の 辺（両側とも 掘る 前の 外形の 面の 上）→ 隠れ線に しない（隠れ線は 穴・逃げ・欠き だけ）。shape.__base（viewsShape が 付ける）が 無ければ outer は 出さない（v0.9.121）
var SOFT_COS = Math.cos(15 * Math.PI / 180);
// 曲面どうし（R と R）の 境目は この 角度 以上で 線（v0.9.124。本人「R と 直線は 線あり・R と R は 45° 以上で 線あり（45° は 仮）」）
var RR_DEG = 45; try { var rr0 = parseFloat(localStorage.getItem('zumen.ts.rr')); if (rr0 >= 0 && rr0 <= 90) RR_DEG = rr0; } catch (er) {}
export function rrDeg(d){ if (d >= 0 && d <= 90) { RR_DEG = d; try { localStorage.setItem('zumen.ts.rr', String(d)); } catch (er) {} } return RR_DEG; }
export function softSegs(shape){ if (shape.__soft && shape.__softDeg === RR_DEG) return shape.__soft; shape.__softDeg = RR_DEG; var out = [], oc = R.getOC(), E = {}, F2 = [], RRL = [];
  try {
    var key = function(q){ return Math.round(q[0] * 100) + ',' + Math.round(q[1] * 100) + ',' + Math.round(q[2] * 100); }, faces = shape.faces;
    faces.forEach(function(f, fi){ f.edges.forEach(function(e){ var m = e.pointAt(0.5).toTuple(), k = key(m), c = E[k] || (E[k] = { e:e, f:[] }); c.f.push(fi); if (oc.BRep_Tool.IsClosed(e.wrapped, f.wrapped)) c.seam = fi; }); });
    // 外形の 面か：面の 上の 点（三角の 重心）が 掘る 前の 外形の 面から 0.5 mm 以内
    var outer = {}; if (shape.__base) { var bf = R.makeCompound(shape.__base.faces), ms = shape.mesh({ tolerance:0.3, angularTolerance:0.3 });
      (ms.faceGroups || []).forEach(function(g, gi){   // faceId は 番号で なく 印 → 並びの 順（shape.faces と 同じ）を 使う
        var t = g.start, I = ms.triangles, P = ms.vertices, ct = [0, 0, 0]; for (var k = 0; k < 3; k++) { var j = I[t + k] * 3; ct[0] += P[j] / 3; ct[1] += P[j + 1] / 3; ct[2] += P[j + 2] / 3; }
        try { if (R.measureDistanceBetween(R.makeVertex(ct), bf) < 0.5) outer[gi] = 1; } catch (er) {} }); }
    // 面の 向き：平面・円筒・球 などは CAD に 聞く。曲面（BSPLINE：弓形の 側面 など）は normalAt が wasm ごと 落ちる ことが ある ので 三角の 点の 向き（いちばん 近い 点）で（v0.9.131）
    var MS = null, fv = null, mesh = function(){ if (!MS) { MS = shape.mesh({ tolerance:0.3, angularTolerance:0.3 }); fv = {}; (MS.faceGroups || []).forEach(function(g, gi){ var o = fv[gi] = []; for (var t = g.start; t < g.start + g.count; t++) o.push(MS.triangles[t]); }); } };
    var nAt = function(f, q){ var fi = faces.indexOf(f);
      if (f.geomType === 'BSPLINE_SURFACE' || f.geomType === 'BEZIER_SURFACE' || f.geomType === 'OTHER_SURFACE' || f.geomType === 'OFFSET_SURFACE' || f.geomType === 'SURFACE_OF_EXTRUSION' || f.geomType === 'SURFACE_OF_REVOLUTION') {
        mesh(); var L = fv[fi] || [], P = MS.vertices, Nn = MS.normals, best = -1, bd = Infinity; for (var k = 0; k < L.length; k++) { var v3 = L[k] * 3, d = (P[v3] - q[0]) * (P[v3] - q[0]) + (P[v3 + 1] - q[1]) * (P[v3 + 1] - q[1]) + (P[v3 + 2] - q[2]) * (P[v3 + 2] - q[2]); if (d < bd) { bd = d; best = v3; } }
        if (best < 0) return null; var n0 = [Nn[best], Nn[best + 1], Nn[best + 2]], l0 = Math.hypot(n0[0], n0[1], n0[2]); return l0 > 1e-12 ? [n0[0] / l0, n0[1] / l0, n0[2] / l0] : null; }
      try { var n = f.normalAt(q).toTuple(), l = Math.hypot(n[0], n[1], n[2]); return l > 1e-12 ? [n[0] / l, n[1] / l, n[2] / l] : null; } catch (er) { return null; } };   // 円筒では 長さ 1 で ない 向きが 返る ので そろえる
    // 辺の 上の 点での 面の 向き：曲面（BSPLINE）は 辺の 面上の 曲線（pcurve）で 面の (u,v) を 出して 面の 微分から（三角の 点の 向きは 粗くて 隣の 帯どうしが 20° も ちがって 見えた・v0.9.131）
    var curvy = function(f){ return /BSPLINE|BEZIER|OTHER|OFFSET|SURFACE_OF/.test(f.geomType); };
    var nE = function(f, e, pos, q){ if (!curvy(f)) return nAt(f, q);
      try { var c2 = new oc.BRepAdaptor_Curve2d(e.wrapped, f.wrapped), t = c2.FirstParameter() + pos * (c2.LastParameter() - c2.FirstParameter()), uv = c2.Value(t), S = new oc.BRepAdaptor_Surface(f.wrapped, true), P0 = new oc.gp_Pnt(), du = new oc.gp_Vec(), dv = new oc.gp_Vec();
        S.D1(uv.X(), uv.Y(), P0, du, dv); var ok = Math.hypot(P0.X() - q[0], P0.Y() - q[1], P0.Z() - q[2]) < 0.2, n = [du.Y() * dv.Z() - du.Z() * dv.Y(), du.Z() * dv.X() - du.X() * dv.Z(), du.X() * dv.Y() - du.Y() * dv.X()], l = Math.hypot(n[0], n[1], n[2]);
        [c2, uv, S, P0, du, dv].forEach(function(o){ try { o.delete(); } catch (er) {} });
        if (ok && l > 1e-12) { n = [n[0] / l, n[1] / l, n[2] / l]; var m1 = nAt(f, q); if (m1 && n[0] * m1[0] + n[1] * m1[1] + n[2] * m1[2] < 0) n = [-n[0], -n[1], -n[2]]; return n; } } catch (er) {}   // 裏返しの 面は 外向きに（三角の 向きで そろえる）
      return nAt(f, q); };
    // 点の 列で かいた 曲線の 平らな 区切り（隣の 平らな 面と 15° 未満で 折れる 面）は 曲面と 同じに 見る（v0.9.125。本人「胴の 下の ここは なぜ 線が 入っているの」＝
    //   点の 列の 一部だけ 円弧に なり、残りの 平らな 区切りと 0.7° で つながる 所に「R と 平ら」の 線が 出て いた）
    var facet = {};
    // ほぼ 平らな 曲面（弓形の 前の 面・天面 など：面の 中で 向きが 12° 未満しか 変わらない）は 平らな 面と 同じに 見る（v0.9.131）。
    //   見ないと 弓形の 前の 面と R の 境目（R の 始まり）が 曲面どうし と 見られて 消え、竿の 立体の 絵で 角の 線が ほとんど 消えて いた
    var flat = {}; faces.forEach(function(f, fi){ if (f.geomType === 'PLANE' || !/BSPLINE|BEZIER|OTHER|OFFSET|SURFACE_OF/.test(f.geomType)) return; mesh();
      var L = fv[fi] || [], Nn = MS.normals, m = [0, 0, 0], U = []; for (var k = 0; k < L.length; k++) { var v3 = L[k] * 3, n0 = [Nn[v3], Nn[v3 + 1], Nn[v3 + 2]], l0 = Math.hypot(n0[0], n0[1], n0[2]); if (!(l0 > 1e-12)) continue; n0 = [n0[0] / l0, n0[1] / l0, n0[2] / l0]; U.push(n0); m[0] += n0[0]; m[1] += n0[1]; m[2] += n0[2]; }
      var lm = Math.hypot(m[0], m[1], m[2]); if (!U.length || !(lm > 1e-9)) return; var mc = 1; U.forEach(function(n0){ mc = Math.min(mc, (n0[0] * m[0] + n0[1] * m[1] + n0[2] * m[2]) / lm); });
      if (mc >= Math.cos(12 * Math.PI / 180)) flat[fi] = 1; });
    var isP = function(fi){ return faces[fi].geomType === 'PLANE' || !!flat[fi]; };
    // 細い 平らな 面（平均の 幅 1 mm 未満）も 区切りと 見る：外形の 弧の 頂が 箱の 面に 触れて できる 細い 帯（花立（左）の 胴の いちばん 太い 所 z198 に 横線が 出て いた・v0.9.126）
    var WD = {}, wd = function(fi){ if (WD[fi] == null) { WD[fi] = 0; try { var f = faces[fi], bb = f.boundingBox.bounds, ex = Math.max(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]); if (ex > 0) WD[fi] = R.measureArea(f) / ex; } catch (er) {} } return WD[fi]; };   // 平均の 幅
    faces.forEach(function(f, fi){ if (f.geomType !== 'PLANE') return; var w = wd(fi); if (w > 0 && w < 1) facet[fi] = 1; });
    var FE = [], fn = {}, fp0 = {}, ff = function(x){ while (fp0[x] != null && fp0[x] !== x) x = fp0[x]; return x; }, fu = function(x, y){ if (fp0[x] == null) fp0[x] = x; if (fp0[y] == null) fp0[y] = y; x = ff(x); y = ff(y); if (x !== y) fp0[x] = y; };
    Object.keys(E).forEach(function(k){ var c = E[k], F = c.f; if (c.seam != null || F.length !== 2) return; var fa = faces[F[0]], fb = faces[F[1]];
      if (fa.geomType !== 'PLANE' || fb.geomType !== 'PLANE') return; var m0 = c.e.pointAt(0.5).toTuple(), a = nAt(fa, m0), b = nAt(fb, m0);
      // 6° 未満の 折れは 区切りの 群れに 入れない（弓形の 帯は 4° 前後：香炉の 前の 面は 端まで 30° 曲がるが 平らな 面の 集まりと 見て、天端 R の 始まりを 線に・v0.9.131）
      var dd = a && b ? Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) : -1; if (dd >= SOFT_COS && dd <= Math.cos(6 * Math.PI / 180)) { fn[F[0]] = fn[F[0]] || a; fn[F[1]] = fn[F[1]] || b; fu(F[0], F[1]); FE.push([c.e, F[0], F[1]]); } });
    // 区切りの 群れと 見るのは 同じ 向きの 折れ目で 面が 6 枚 以上 並ぶ 帯（点の 列で かいた 曲線を 区切った 面）が ある ときだけ（v0.9.203）。
    //   本人「天面の 面取りが 3D だと ありません」（中台9寸 水垂：天端と 4 方の 水垂 8.6〜14° が 1 つの 群れに なり、後ろの 14° で 12° を 越えて
    //   ぜんぶ 区切り＝つなぎ目に され、3D の 線と 陰が 消えて いた）。水垂・面取りは 同じ 向きの 折れ目で 並ぶ 面が 3 枚 まで
    var bandOf = function(G){ var inG = {}; G.forEach(function(i){ inG[i] = 1; }); var D = [];
      FE.forEach(function(t){ if (!inG[t[1]]) return; if (t[0].geomType !== 'LINE') { D.push({ cv:1 }); return; }
        var p0 = t[0].pointAt(0).toTuple(), p1 = t[0].pointAt(1).toTuple(), d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], l = Math.hypot(d[0], d[1], d[2]); if (!(l > 1e-6)) return; d = [d[0] / l, d[1] / l, d[2] / l];
        var g = null; D.some(function(q){ if (q.d && Math.abs(q.d[0] * d[0] + q.d[1] * d[1] + q.d[2] * d[2]) > 0.9998) { g = q; return true; } return false; }); if (!g) D.push(g = { d:d, E:[] }); g.E.push(t); });
      return D.some(function(q){ if (q.cv) return true; var pp = {}, pf = function(x){ while (pp[x] != null && pp[x] !== x) x = pp[x]; return x; }, n = {};
        q.E.forEach(function(t){ [t[1], t[2]].forEach(function(x){ if (pp[x] == null) pp[x] = x; }); var x = pf(t[1]), y = pf(t[2]); if (x !== y) pp[x] = y; });
        Object.keys(pp).forEach(function(x){ var r = pf(+x); n[r] = (n[r] || 0) + 1; }); return Object.keys(n).some(function(r){ return n[r] >= 6; }); }); };
    // つながった 区切りの 群れ ぜんぶで 向きが 12° 未満しか 変わらない（弓形の ゆるい 前の 面を 断面で 区切った 帯）なら 区切りに しない＝平らな 面と 見る（v0.9.131）。
    //   区切りに すると 前の 面と R の 境目（R の 始まり）が 曲面どうし と 見られて 消えて いた（香炉の 正面図の 天端 R9 の 線）
    var grp = {}; Object.keys(fn).forEach(function(i){ var r = ff(+i); (grp[r] = grp[r] || []).push(+i); });
    Object.keys(grp).forEach(function(r){ var G = grp[r], m = [0, 0, 0]; G.forEach(function(i){ m[0] += fn[i][0]; m[1] += fn[i][1]; m[2] += fn[i][2]; }); var lm = Math.hypot(m[0], m[1], m[2]), mc = 1;
      G.forEach(function(i){ mc = Math.min(mc, lm > 1e-9 ? (fn[i][0] * m[0] + fn[i][1] * m[1] + fn[i][2] * m[2]) / lm : -1); });
      if (mc < Math.cos(12 * Math.PI / 180) && bandOf(G)) G.forEach(function(i){ facet[i] = 1; }); });
    // 平らな 面どうしの 浅い 折れ（8° 未満）を つなぎ目に するのは、同じ 向きの 折れ目が 並ぶ 帯（弓形・点の 列の 曲線を 区切った 帯：面が 6 枚 以上 続く）だけ（v0.9.170→v0.9.177 で main）。
    //   本人「上台に 水垂を 追加したら 内側の 線が 出ない。四角の 線が 出るはず」＝面取り 90×12（折れ 7.6°）の 天端との 境が つなぎ目と 見られて 消えて いた。
    //   水垂・浅い 面取りは 面が 3 枚（面取り−天端−面取り）しか 並ばない ので 本当の 角と 見て 線に 残す。0.05° 未満（同じ 面の 割れ）だけ つなぎ目（本人「平面と 平面は 角度が ついて いれば 全て 線」）
    var SH8 = Math.cos(8 * Math.PI / 180), SH1 = Math.cos(0.05 * Math.PI / 180), band = {}, bp = {}, bf = function(x){ while (bp[x] != null && bp[x] !== x) x = bp[x]; return x; }, BG = {};
    var shN = function(fi){ var f = faces[fi]; return isP(fi) && !facet[fi] ? f : null; };
    Object.keys(E).forEach(function(k){ var c = E[k], F = c.f; if (c.seam != null || F.length !== 2 || !shN(F[0]) || !shN(F[1])) return;
      var m0 = c.e.pointAt(0.5).toTuple(), a = nE(faces[F[0]], c.e, 0.5, m0), b = nE(faces[F[1]], c.e, 0.5, m0), dt = a && b ? Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) : -1;
      if (dt < SH8 || dt >= SH1) return; if (faces[F[0]].geomType !== 'PLANE' || faces[F[1]].geomType !== 'PLANE' || c.e.geomType !== 'LINE') { band[k] = 1; return; }   // 曲面・曲がった 辺は 今までどおり
      var p0 = c.e.pointAt(0).toTuple(), p1 = c.e.pointAt(1).toTuple(), d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], l = Math.hypot(d[0], d[1], d[2]);
      if (!(l > 1e-6)) { band[k] = 1; return; } d = [d[0] / l, d[1] / l, d[2] / l]; var g = null;
      Object.keys(BG).some(function(gk){ var q = BG[gk].d; if (Math.abs(q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) > 0.9998) { g = gk; return true; } return false; });
      if (g == null) { g = String(Object.keys(BG).length); BG[g] = { d:d, E:[] }; } BG[g].E.push([k, F[0], F[1]]); });
    Object.keys(BG).forEach(function(gk){ bp = {}; var L = BG[gk].E, n = {};
      L.forEach(function(t){ [t[1], t[2]].forEach(function(x){ if (bp[x] == null) bp[x] = x; }); var x = bf(t[1]), y = bf(t[2]); if (x !== y) bp[x] = y; });
      Object.keys(bp).forEach(function(x){ var r = bf(+x); n[r] = (n[r] || 0) + 1; });
      L.forEach(function(t){ if (n[bf(t[1])] >= 6) band[t[0]] = 1; }); });
    Object.keys(E).forEach(function(k){ var c = E[k], e = c.e, F = c.seam != null ? [c.seam, c.seam] : c.f; if (F.length !== 2) return;
      var fa = faces[F[0]], fb = faces[F[1]], m0 = e.pointAt(0.5).toTuple(), a = nE(fa, e, 0.5, m0), b = nE(fb, e, 0.5, m0), kind = null;
      // なめらかな 境目でも 平らな 面と R・面取りの 境目（R の 始まり）は 線に 残す（v0.9.123。本人「R の 始まりは 入れた 方が いい」：無いと 立体の 絵で 角が 消える）
      //   平らな 面と 曲面の 境目だけ 残す（平らな 面どうしの 浅い 折れ目＝点の 列で かいた 曲線の 区切り、曲面どうし は 消す）
      var pa = isP(F[0]) && !facet[F[0]], pb = isP(F[1]) && !facet[F[1]], fp = facet[F[0]] && facet[F[1]], dt = a && b ? Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) : -1;
      // 曲面どうしは 辺の 中で 角度が 変わる（花立の 肩の 角：下は 90°・上は 平ら に 近い）→ 区切りごとに 決める（v0.9.126）
      var rrc = Math.cos(RR_DEG * Math.PI / 180) - 1e-9, rr = !pa && !pb && c.seam == null;
      // ほぼ 同じ 面（3° 未満）の 平らな 面と 細い 平らな 区切りの 境目も つなぎ目（弓形の 竿の 正面 真ん中に 出た 縦線・v0.9.131）。R（円筒）との 境目は R の 始まり なので 残す
      var sl = dt >= Math.cos(3 * Math.PI / 180) && ((pa && facet[F[1]] && fb.geomType === 'PLANE') || (pb && facet[F[0]] && fa.geomType === 'PLANE'));
      //   平らな 面どうし（区切り で ない）は 8° 未満だけ つなぎ目（弓形の 帯：香炉の 天端で 4°）。それより 折れて いれば 本当の 角（竿の 正面の 高さ 130 の 折れ 12°）
      //   ただし 8° 未満でも 帯（面が 6 枚 以上 並ぶ）で なければ 本当の 角（水垂・浅い 面取り・v0.9.170）
      if (c.seam != null || (pa && pb && (dt >= SH1 || (dt >= SH8 && band[k]))) || (fp && dt >= SOFT_COS) || sl || (rr && dt >= rrc)) kind = 'soft';
      else if (outer[F[0]] && outer[F[1]]) kind = 'outer';
      if (!kind && !rr) return;
      var N = e.geomType === 'LINE' ? 1 : 24, P = []; for (var i = 0; i <= N; i++) P.push(e.pointAt(i / N).toTuple());
      var sub = [], mx = 0;
      for (var j = 0; j < N; j++) { var q = e.pointAt((j + 0.5) / N).toTuple(), na = nE(fa, e, (j + 0.5) / N, q), nb = nE(fb, e, (j + 0.5) / N, q), kd = kind;
        if (rr) { var dq = na && nb ? Math.abs(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]) : -1; kd = dq >= rrc ? 'soft' : outer[F[0]] && outer[F[1]] ? 'outer' : null; if (dq >= -0.5) mx = Math.max(mx, Math.acos(Math.min(1, dq)) * 180 / Math.PI); sub.push([P[j], P[j + 1], na, nb, kd]); continue; }
        if (kd) out.push([P[j], P[j + 1], kd === 'soft' ? [na, nb] : [null, null], kd]); }
      if (rr) RRL.push({ a:key(P[0]), b:key(P[N]), sub:sub, mx:mx, o:outer[F[0]] && outer[F[1]] }); });
    // 曲面どうしの 折れ目（角が 本当に 折れて いる：4° 以上）は 端で つながる 列ごとに 見て、列の どこかが RR_DEG 以上なら 列 ぜんぶ 線に 残す（v0.9.131）。
    //   本人「天面の 縦線が 消えて いる」：竿の 天端 4 方 R の 角（前の R と 横の R の 交わり）は 下で 90°・上で 0° に 近づく ので、45° 未満の 上の 半分が 消えて いた。
    //   R の 区切りの つなぎ目（同じ R の 中・1.5° 未満）は 今までどおり 消す
    var par = {}, fd = function(x){ while (par[x] != null && par[x] !== x) x = par[x]; return x; }, un = function(x, y){ x = fd(x); y = fd(y); if (x !== y) par[x] = y; };
    RRL.forEach(function(r){ if (r.mx >= 4) { if (par[r.a] == null) par[r.a] = r.a; if (par[r.b] == null) par[r.b] = r.b; un(r.a, r.b); } });
    var hot = {}; RRL.forEach(function(r){ if (r.mx >= 4 && r.mx >= RR_DEG - 1e-9) hot[fd(r.a)] = 1; });
    RRL.forEach(function(r){ var keepAll = r.mx >= 4 && hot[fd(r.a)];
      r.sub.forEach(function(t){ var kd = keepAll ? (r.o ? 'outer' : null) : t[4]; if (kd) out.push([t[0], t[1], kd === 'soft' ? [t[2], t[3]] : [null, null], kd]); }); });
  } catch (er) { console.error(er); }
  return shape.__soft = out; }
// Drawing → 線分（円弧・曲線は 細かく 区切る）。SVG は y が 下向き → v＝−y
function segs(dr){ var out = [], P = []; (function flat(a){ (a || []).forEach(function(x){ if (Array.isArray(x)) flat(x); else P.push(x); }); })(dr.toSVGPaths());
  P.forEach(function(d){ var tk = d.match(/[MLACQZ]|-?[\d.]+(?:e-?\d+)?/gi) || [], i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd = '';
    var num = function(){ return parseFloat(tk[i++]); }, seg = function(x, y){ out.push({ a:[cx, -cy], b:[x, -y] }); cx = x; cy = y; };
    while (i < tk.length) { if (/[MLACQZ]/i.test(tk[i])) cmd = tk[i++];
      if (cmd === 'M') { cx = sx = num(); cy = sy = num(); cmd = 'L'; }
      else if (cmd === 'L') seg(num(), num());
      else if (cmd === 'Z' || cmd === 'z') { if (cx !== sx || cy !== sy) seg(sx, sy); }
      else if (cmd === 'A') { var rx = num(), ry = num(), rot = num(), la = num(), sw = num(), x = num(), y = num(); arcSegs(cx, cy, rx, ry, rot, la, sw, x, y).forEach(function(q){ seg(q[0], q[1]); }); }
      else if (cmd === 'C') { var x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num(), x0 = cx, y0 = cy; for (var k = 1; k <= 12; k++) { var t = k / 12, u = 1 - t; seg(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3); } }
      else if (cmd === 'Q') { var qx = num(), qy = num(), qx2 = num(), qy2 = num(), a0 = cx, b0 = cy; for (var k2 = 1; k2 <= 10; k2++) { var t2 = k2 / 10, u2 = 1 - t2; seg(u2 * u2 * a0 + 2 * u2 * t2 * qx + t2 * t2 * qx2, u2 * u2 * b0 + 2 * u2 * t2 * qy + t2 * t2 * qy2); } }
      else i++; } });
  return out; }
// SVG の 円弧 → 点の 列（中心の 形に 直して 角度で 区切る・1 区間 6° 以下）
function arcSegs(x1, y1, rx, ry, phi, fa, fs, x2, y2){
  var r = phi * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = cs * dx + sn * dy, yp = -sn * dx + cs * dy;
  rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry) return [[x2, y2]];
  var lam = xp * xp / (rx * rx) + yp * yp / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  var num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp, co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  var cxp = co * rx * yp / ry, cyp = -co * ry * xp / rx, cx = cs * cxp - sn * cyp + (x1 + x2) / 2, cy = sn * cxp + cs * cyp + (y1 + y2) / 2;
  var ang = function(ux, uy, vx, vy){ var a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
  var t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry), dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  var n = Math.max(2, Math.ceil(Math.abs(dt) / (Math.PI / 30))), o = [];
  for (var k = 1; k <= n; k++) { var t = t1 + dt * k / n, ex = rx * Math.cos(t), ey = ry * Math.sin(t); o.push(k === n ? [x2, y2] : [cs * ex - sn * ey + cx, sn * ex + cs * ey + cy]); }
  return o; }
