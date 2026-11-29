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
  var n = p.length, ok = function(i, j){ var k = j - i; if (k < 3) return null; var C = circ(p[i % n], p[(i + Math.floor(k / 3)) % n], p[(i + Math.floor(2 * k / 3)) % n]); if (!C || C.r > 5000 || C.r < 0.5) return null;
    var Ls = []; for (var u = i; u < j; u++) { var e0 = p[u % n], e1 = p[(u + 1) % n]; Ls.push(Math.hypot(e1[0] - e0[0], e1[1] - e0[1])); } if (Math.max.apply(null, Ls) > 2.5 * Math.min.apply(null, Ls)) return null;   // 長い 直線を 円弧に 入れない（区間の 長さが そろう 所だけ）
    var sg = 0; for (var t = i; t <= j; t++) { var q = p[t % n]; if (Math.abs(Math.hypot(q[0] - C.x, q[1] - C.y) - C.r) > 0.12) return null;
      if (t < j) { var q2 = p[(t + 1) % n], a1 = Math.atan2(q[1] - C.y, q[0] - C.x), a2 = Math.atan2(q2[1] - C.y, q2[0] - C.x), da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        if (Math.abs(da) > Math.PI / 6) return null; if (sg && Math.sign(da) !== sg) return null; sg = Math.sign(da); } }
    return C; };
  // 始まりは 円弧の 途中に ならない 所（直線の 角）から
  var st = 0; for (var s0 = 0; s0 < n; s0++) { if (!ok(s0 - 1 + n, s0 + 2 + n)) { st = s0; break; } }
  var out = [], i = st; while (i < st + n) { var j = i + 3; if (j <= st + n && ok(i, j)) { while (j + 1 <= st + n && ok(i, j + 1)) j++; out.push([i, j]); i = j; } else i++; }
  return { st:st, runs:out }; }
function poly(pts, noArc){ var p = clean(pts); if (p.length < 3) throw new Error('点が 足りない 形');
  var A = noArc ? { st:0, runs:[] } : arcRuns(p), n = p.length, at = function(k){ return p[k % n]; };
  if (A.runs.length === 1 && A.runs[0][1] - A.runs[0][0] >= n) { var i0 = A.runs[0][0], C = circ(at(i0), at(i0 + Math.floor(n / 3)), at(i0 + Math.floor(2 * n / 3))); if (C) return R.drawCircle(C.r).translate(C.x, C.y); }   // 円 まるごと＝本当の 円（半円 2 つだと 図に つなぎ目の 線が 出る・v0.9.119）
  var d = R.draw(at(A.st)), i = A.st, r = 0;
  while (i < A.st + n) { var run = A.runs[r];
    if (run && run[0] === i) { var j = run[1], m = i + ((j - i) >> 1), pm = at(m), pe = at(j);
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
  function hAt(out, x){ var h = -Infinity; for (var i = 0; i < out.length; i++) { var a = out[i], b = out[(i + 1) % out.length]; if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) { if (Math.abs(a[0] - x) < 1e-6) h = Math.max(h, a[1]); continue; } h = Math.max(h, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return h; }
  (v.top && v.top.holes || []).forEach(function(h){ var x0 = Infinity, x1 = -Infinity, d0 = Infinity, d1 = -Infinity; h.pts.forEach(function(q){ x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); d0 = Math.min(d0, q[1]); d1 = Math.max(d1, q[1]); });
    var tp = Math.min(hAt(v.front.out, (x0 + x1) / 2), v.side && v.side.out ? hAt(v.side.out, (d0 + d1) / 2) : Infinity); if (!isFinite(tp) || tp > H) tp = H;
    s = s.cut(onXY(h.pts, tp - h.depth, h.depth + mg + (H - tp))); });
  (v.top && v.top.cuts || []).forEach(function(h){ var y0 = h.y0 <= 0 ? -mg : h.y0, y1 = h.y1 >= H ? H + mg : h.y1; if (y1 > y0) s = s.cut(onXY(h.pts, y0, y1 - y0)); });
  (v.front.holes || []).forEach(function(h){ s = s.cut(h.ogami ? ogami(h, Dd, mg) : h.from === 'back' ? onXZ(h.pts, Dd - h.depth, h.depth + mg) : onXZ(h.pts, -mg, h.depth + mg)); });
  (v.side && v.side.holes || []).forEach(function(h){ s = s.cut(h.from === 'left' ? onYZ(h.pts, -W / 2 - mg, h.depth + mg) : onYZ(h.pts, W / 2 - h.depth, h.depth + mg)); });
  (v.side && v.side.cuts || []).forEach(function(h){ s = s.cut(h.taper ? taper(h) : onYZ(h.pts, h.x0, h.x1 - h.x0)); });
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
export function hlr(shape, view){
  var c = CAMS[view]; if (!c) throw new Error('向き ' + view);
  // 見る 向きを ごく わずか（100 万分の 1）傾ける：真上から 円筒の 穴と 横穴の 交わりを 見ると 線が 重なって 隠れ線の 計算が 10 秒 以上 かかる（中台 亀腹）→ 0.01 秒（ずれは 0.001 mm 未満・v0.9.120）
  var d0 = c[0], dn = Math.hypot(d0[0], d0[1], d0[2]), dT = [d0[0] / dn + 1e-6, d0[1] / dn + 0.7e-6, d0[2] / dn + 0.3e-6], tn = Math.hypot(dT[0], dT[1], dT[2]); dT = dT.map(function(v){ return v / tn; });
  var xd = c[1][0] * dT[0] + c[1][1] * dT[1] + c[1][2] * dT[2], xT = [c[1][0] - xd * dT[0], c[1][1] - xd * dT[1], c[1][2] - xd * dT[2]], xn = Math.hypot(xT[0], xT[1], xT[2]); xT = xT.map(function(v){ return v / xn; });
  var p = R.drawProjection(shape, new R.ProjectionCamera([0, 0, 0], dT, xT));
  // つなぎ目（円筒・球の 面を 閉じる 辺＝seam）は 本当の 角では ない ので 図に 出さない（v0.9.119：花立の 穴の 真ん中に 点線が 出て いた）
  var dl = Math.hypot(c[0][0], c[0][1], c[0][2]), d = c[0].map(function(x){ return x / dl; }), x = c[1], y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  var pj = function(q){ return [q[0] * x[0] + q[1] * x[1] + q[2] * x[2], q[0] * y[0] + q[1] * y[1] + q[2] * y[2]]; }, S = seams(shape).filter(function(sg){ var n = sg[2]; return !n || Math.abs(n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) > 0.05; }).map(function(sg){ return [pj(sg[0]), pj(sg[1])]; });   // 輪郭に 重なる つなぎ目（面が 横 向き）は 残す
  var on = function(q){ return S.some(function(sg){ var a = sg[0], b = sg[1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 1e-12 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy) < 0.05; }); };
  var keep = function(L){ return S.length ? L.filter(function(g){ return !(on(g.a) && on(g.b) && on([(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2])); }) : L; };
  var dup = function(L){ var seen = {}, k = function(q){ return Math.round(q[0] * 50) + ',' + Math.round(q[1] * 50); };   // 重なった 同じ 線（輪郭と つなぎ目）は 1 本に
    return L.filter(function(g){ var a = k(g.a), b = k(g.b), key = a < b ? a + '|' + b : b + '|' + a; if (seen[key]) return false; seen[key] = 1; return true; }); };
  return { vis:dup(keep(segs(p.visible))), hid:dup(keep(segs(p.hidden))) };
}
// 立体の つなぎ目の 辺（3D の 線分の 列。曲がった 辺は 細かく 区切る）
function seams(shape){ if (shape.__seams) return shape.__seams; var out = [], oc = R.getOC();
  try { shape.faces.forEach(function(f){ f.edges.forEach(function(e){ if (!oc.BRep_Tool.IsClosed(e.wrapped, f.wrapped)) return;
    var N = e.geomType === 'LINE' ? 1 : 24, P = []; for (var i = 0; i <= N; i++) P.push(e.pointAt(i / N).toTuple());
    for (var j = 0; j < N; j++) { var m = [(P[j][0] + P[j + 1][0]) / 2, (P[j][1] + P[j + 1][1]) / 2, (P[j][2] + P[j + 1][2]) / 2], n = null; try { n = f.normalAt(m).toTuple(); } catch (er) {} out.push([P[j], P[j + 1], n]); } }); }); } catch (er) { console.error(er); }
  return shape.__seams = out; }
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
