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
function poly(pts, noArc){ var p = clean(pts); if (p.length < 3) throw new Error('点が 足りない 形');
  var A = noArc ? { st:0, runs:[] } : arcRuns(p), n = p.length, at = function(k){ return p[k % n]; };
  if (A.runs.length === 1 && A.runs[0][1] - A.runs[0][0] >= n) { var i0 = A.runs[0][0], C = circ(at(i0), at(i0 + Math.floor(n / 3)), at(i0 + Math.floor(2 * n / 3))); if (C) return R.drawCircle(C.r).translate(C.x, C.y); }   // 円 まるごと＝本当の 円（半円 2 つだと 図に つなぎ目の 線が 出る・v0.9.119）
  var d = R.draw(at(A.st)), i = A.st, r = 0;
  while (i < A.st + n) { var run = A.runs[r];
    if (run && run[0] === i) { var j = run[1], m = i + ((j - i) >> 1), pm = run[2] || at(m), pe = at(j);
      if (j - i >= n) { d = d.threePointsArcTo(at(i + Math.floor(n / 2)), at(i + Math.floor(n / 4))).threePointsArcTo(at(i), at(i + Math.floor(3 * n / 4))); i = j; r++; continue; }   // 円 まるごと
      d = d.threePointsArcTo(pe, pm); i = j; r++; }
    else { if (i + 1 < A.st + n) d = d.lineTo(at(i + 1)); i++; } }
  return d.close(); }
// 平面に 置いて 押し出す：XZ＝正面（[x,y]・奥へ）、YZ＝側面（[d,y]・右へ）、XY＝天面（[x,d]・上へ）
function onXZ(pts, y0, len){ return poly(pts).sketchOnPlane('XZ', [0, y0 + len, 0]).extrude(len); }   // XZ は −Y へ 出る ので 奥の 端から 前へ
function onYZ(pts, x0, len){ return poly(pts).sketchOnPlane('YZ', [x0, 0, 0]).extrude(len); }
function onXY(pts, z0, len){ return poly(pts).sketchOnPlane('XY', [0, 0, z0]).extrude(len); }

// 今の 部材の 形（views：正面・側面・天面の 外形を 重ねて 穴を 掘る）を CAD の 立体に（zumen-3d.js の views() と 同じ 手順）
export function viewsShape(v, W, Dd, H){
  if (!R) throw new Error('OpenCascade が まだ 読めて いません');
  if (v.bow && v.bow.rise > 0) throw unsup('弓形（bow）');
  var mg = Math.max(W, Dd, H) * 0.05 + 1, s = onXZ(v.front.out, 0, Dd);
  if (v.side && v.side.out) s = s.intersect(onYZ(v.side.out, -W / 2 - mg, W + 2 * mg));
  if (v.top && v.top.out) s = s.intersect(onXY(v.top.out, -mg, H + 2 * mg));
  s = ballCorners(s, v, W, Dd, H, mg);
  var base = s.clone();   // 外形（穴・欠きを 掘る 前）：隠れ線は 加工の 形だけ に する ため（v0.9.121）
  function hAt(out, x){ var h = -Infinity; for (var i = 0; i < out.length; i++) { var a = out[i], b = out[(i + 1) % out.length]; if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) { if (Math.abs(a[0] - x) < 1e-6) h = Math.max(h, a[1]); continue; } h = Math.max(h, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return h; }
  (v.top && v.top.holes || []).forEach(function(h){ var x0 = Infinity, x1 = -Infinity, d0 = Infinity, d1 = -Infinity; h.pts.forEach(function(q){ x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); d0 = Math.min(d0, q[1]); d1 = Math.max(d1, q[1]); });
    var tp = Math.min(hAt(v.front.out, (x0 + x1) / 2), v.side && v.side.out ? hAt(v.side.out, (d0 + d1) / 2) : Infinity); if (!isFinite(tp) || tp > H) tp = H;
    s = s.cut(onXY(h.pts, tp - h.depth, h.depth + mg + (H - tp))); });
  (v.top && v.top.cuts || []).forEach(function(h){ var y0 = h.y0 <= 0 ? -mg : h.y0, y1 = h.y1 >= H ? H + mg : h.y1; if (y1 > y0) s = s.cut(onXY(h.pts, y0, y1 - y0)); });
  (v.front.holes || []).forEach(function(h){ s = s.cut(h.ogami ? ogami(h, Dd, mg) : h.from === 'back' ? onXZ(h.pts, Dd - h.depth, h.depth + mg) : onXZ(h.pts, -mg, h.depth + mg)); });
  (v.side && v.side.holes || []).forEach(function(h){ s = s.cut(h.from === 'left' ? onYZ(h.pts, -W / 2 - mg, h.depth + mg) : onYZ(h.pts, W / 2 - h.depth, h.depth + mg)); });
  (v.side && v.side.cuts || []).forEach(function(h){ s = s.cut(h.taper ? taper(h) : onYZ(h.pts, h.x0, h.x1 - h.x0)); });
  s.__base = base;
  return s;
}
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

// three.js に 渡す 形：三角（位置・法線・番号）と かどの 線（B-rep の 辺）。tol＝面の 細かさ（mm）
export function toMesh(shape, tol){
  var m = shape.mesh({ tolerance:tol || 0.2, angularTolerance:0.2 }), e = shape.meshEdges({ tolerance:tol || 0.2, angularTolerance:0.2 });
  return { pos:m.vertices, nrm:m.normals, idx:m.triangles, edges:e.lines };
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
  var grid = function(S){ var G = {}, cell = 5; S.forEach(function(sg, i){ var x0 = Math.floor(Math.min(sg[0][0], sg[1][0]) / cell), x1 = Math.floor(Math.max(sg[0][0], sg[1][0]) / cell), y0 = Math.floor(Math.min(sg[0][1], sg[1][1]) / cell), y1 = Math.floor(Math.max(sg[0][1], sg[1][1]) / cell);
      for (var a = x0; a <= x1; a++) for (var b = y0; b <= y1; b++) (G[a + ',' + b] = G[a + ',' + b] || []).push(sg); }); return function(q){ return G[Math.floor(q[0] / cell) + ',' + Math.floor(q[1] / cell)] || []; }; };
  var mkOn = function(S){ var g = grid(S); return function(q){ return g(q).some(function(sg){ var a = sg[0], b = sg[1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 1e-12 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) < 0.05; }); }; };
  var keep = function(Q, S){ if (!S.length) return Q; var on = mkOn(S); return Q.filter(function(g){ return !(on(g.a) && on(g.b) && on([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2])); }); };
  var dup = function(Q){ var seen = {}, k = function(q){ return Math.round(q[0] * 50) + ',' + Math.round(q[1] * 50); };   // 重なった 同じ 線（輪郭と つなぎ目）は 1 本に
    return Q.filter(function(g){ var a = k(g.a), b = k(g.b), key = a < b ? a + '|' + b : b + '|' + a; if (seen[key]) return false; seen[key] = 1; return true; }); };
  var vis = dup(keep(segs(p.visible), SV)), hid = dup(keep(segs(p.hidden), SH));
  // 見える 線と 重なる 隠れ線は 出さない
  if (hid.length && vis.length) { var onV = mkOn(vis.map(function(g){ return [g.a, g.b]; })); hid = hid.filter(function(g){ return !(onV(g.a) && onV(g.b) && onV([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2])); }); }
  return { vis:vis, hid:hid };
}
// 図に 出さない 辺の 3D の 線分：[a, b, [n1, n2], 種類]。種類 soft＝つなぎ目（seam）・なめらかな 境目（両側の 面の 向きの ちがい 15° 未満：点の 列から 作った 曲面の 細かい 面の 境目・R の 始まり）
// outer＝外形の 辺（両側とも 掘る 前の 外形の 面の 上）→ 隠れ線に しない（隠れ線は 穴・逃げ・欠き だけ）。shape.__base（viewsShape が 付ける）が 無ければ outer は 出さない（v0.9.121）
var SOFT_COS = Math.cos(15 * Math.PI / 180);
// 曲面どうし（R と R）の 境目は この 角度 以上で 線（v0.9.124。本人「R と 直線は 線あり・R と R は 45° 以上で 線あり（45° は 仮）」）
var RR_DEG = 45; try { var rr0 = parseFloat(localStorage.getItem('zumen.ts.rr')); if (rr0 >= 0 && rr0 <= 90) RR_DEG = rr0; } catch (er) {}
export function rrDeg(d){ if (d >= 0 && d <= 90) { RR_DEG = d; try { localStorage.setItem('zumen.ts.rr', String(d)); } catch (er) {} } return RR_DEG; }
export function softSegs(shape){ if (shape.__soft && shape.__softDeg === RR_DEG) return shape.__soft; shape.__softDeg = RR_DEG; var out = [], oc = R.getOC(), E = {}, F2 = [];
  try {
    var key = function(q){ return Math.round(q[0] * 100) + ',' + Math.round(q[1] * 100) + ',' + Math.round(q[2] * 100); }, faces = shape.faces;
    faces.forEach(function(f, fi){ f.edges.forEach(function(e){ var m = e.pointAt(0.5).toTuple(), k = key(m), c = E[k] || (E[k] = { e:e, f:[] }); c.f.push(fi); if (oc.BRep_Tool.IsClosed(e.wrapped, f.wrapped)) c.seam = fi; }); });
    // 外形の 面か：面の 上の 点（三角の 重心）が 掘る 前の 外形の 面から 0.5 mm 以内
    var outer = {}; if (shape.__base) { var bf = R.makeCompound(shape.__base.faces), ms = shape.mesh({ tolerance:0.3, angularTolerance:0.3 });
      (ms.faceGroups || []).forEach(function(g, gi){   // faceId は 番号で なく 印 → 並びの 順（shape.faces と 同じ）を 使う
        var t = g.start, I = ms.triangles, P = ms.vertices, ct = [0, 0, 0]; for (var k = 0; k < 3; k++) { var j = I[t + k] * 3; ct[0] += P[j] / 3; ct[1] += P[j + 1] / 3; ct[2] += P[j + 2] / 3; }
        try { if (R.measureDistanceBetween(R.makeVertex(ct), bf) < 0.5) outer[gi] = 1; } catch (er) {} }); }
    var nAt = function(f, q){ try { var n = f.normalAt(q).toTuple(), l = Math.hypot(n[0], n[1], n[2]); return l > 1e-12 ? [n[0] / l, n[1] / l, n[2] / l] : null; } catch (er) { return null; } };   // 円筒では 長さ 1 で ない 向きが 返る ので そろえる
    // 点の 列で かいた 曲線の 平らな 区切り（隣の 平らな 面と 15° 未満で 折れる 面）は 曲面と 同じに 見る（v0.9.125。本人「胴の 下の ここは なぜ 線が 入っているの」＝
    //   点の 列の 一部だけ 円弧に なり、残りの 平らな 区切りと 0.7° で つながる 所に「R と 平ら」の 線が 出て いた）
    var facet = {};
    // 細い 平らな 面（平均の 幅 1 mm 未満）も 区切りと 見る：外形の 弧の 頂が 箱の 面に 触れて できる 細い 帯（花立（左）の 胴の いちばん 太い 所 z198 に 横線が 出て いた・v0.9.126）
    faces.forEach(function(f, fi){ if (f.geomType !== 'PLANE') return; try { var bb = f.boundingBox.bounds, ex = Math.max(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]); if (ex > 0 && R.measureArea(f) / ex < 1) facet[fi] = 1; } catch (er) {} });
    Object.keys(E).forEach(function(k){ var c = E[k], F = c.f; if (c.seam != null || F.length !== 2) return; var fa = faces[F[0]], fb = faces[F[1]];
      if (fa.geomType !== 'PLANE' || fb.geomType !== 'PLANE') return; var m0 = c.e.pointAt(0.5).toTuple(), a = nAt(fa, m0), b = nAt(fb, m0);
      if (a && b && Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) >= SOFT_COS) { facet[F[0]] = 1; facet[F[1]] = 1; } });
    Object.keys(E).forEach(function(k){ var c = E[k], e = c.e, F = c.seam != null ? [c.seam, c.seam] : c.f; if (F.length !== 2) return;
      var fa = faces[F[0]], fb = faces[F[1]], m0 = e.pointAt(0.5).toTuple(), a = nAt(fa, m0), b = nAt(fb, m0), kind = null;
      // なめらかな 境目でも 平らな 面と R・面取りの 境目（R の 始まり）は 線に 残す（v0.9.123。本人「R の 始まりは 入れた 方が いい」：無いと 立体の 絵で 角が 消える）
      //   平らな 面と 曲面の 境目だけ 残す（平らな 面どうしの 浅い 折れ目＝点の 列で かいた 曲線の 区切り、曲面どうし は 消す）
      var pa = fa.geomType === 'PLANE' && !facet[F[0]], pb = fb.geomType === 'PLANE' && !facet[F[1]], fp = facet[F[0]] && facet[F[1]], dt = a && b ? Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) : -1;
      // 曲面どうしは 辺の 中で 角度が 変わる（花立の 肩の 角：下は 90°・上は 平ら に 近い）→ 区切りごとに 決める（v0.9.126）
      var rrc = Math.cos(RR_DEG * Math.PI / 180) - 1e-9, rr = !pa && !pb && c.seam == null;
      if (c.seam != null || ((pa && pb || fp) && dt >= SOFT_COS) || (rr && dt >= rrc)) kind = 'soft';
      else if (outer[F[0]] && outer[F[1]]) kind = 'outer';
      if (!kind && !rr) return;
      var N = e.geomType === 'LINE' ? 1 : 24, P = []; for (var i = 0; i <= N; i++) P.push(e.pointAt(i / N).toTuple());
      for (var j = 0; j < N; j++) { var q = [(P[j][0] + P[j + 1][0]) / 2, (P[j][1] + P[j + 1][1]) / 2, (P[j][2] + P[j + 1][2]) / 2], na = nAt(fa, q), nb = nAt(fb, q), kd = kind;
        if (rr) { var dq = na && nb ? Math.abs(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]) : -1; kd = dq >= rrc ? 'soft' : outer[F[0]] && outer[F[1]] ? 'outer' : null; }
        if (kd) out.push([P[j], P[j + 1], kd === 'soft' ? [na, nb] : [null, null], kd]); } });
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
