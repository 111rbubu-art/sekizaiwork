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
function poly(pts){ var p = clean(pts); if (p.length < 3) throw new Error('点が 足りない 形'); var d = R.draw(p[0]); for (var i = 1; i < p.length; i++) d = d.lineTo(p[i]); return d.close(); }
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
function ogami(h, Dd, mg){
  var P = clean(h.pts), yb = Math.min.apply(null, P.map(function(q){ return q[1]; })), y0 = Math.max(yb, 0), d0 = h.d0 || 0, L = Math.max(h.depth - d0, 1), N = 12, back = h.from === 'back';
  var dd = function(d){ return back ? Dd - d : d; }, ring = function(d, k){ return poly(P.map(function(q){ return [q[0], q[1] > y0 ? y0 + (q[1] - y0) * k : q[1]]; })).sketchOnPlane('XZ', [0, dd(d), 0]); };
  var first = onXZ(P, back ? Dd - d0 : -mg, d0 + mg), secs = [];   // 前の 面から d0 までは 形の まま
  for (var s = 0; s <= N; s++) { var th = s / N * Math.PI / 2; secs.push(ring(d0 + L * Math.sin(th), Math.max(Math.cos(th), 0.01))); }
  return first.fuse(secs[0].loftWith(secs.slice(1), { ruled:false }));
}
// 両端で 細く なって 消える 削り（側面の 断面を x0〜x1、その 外 taper で 点へ）
function taper(h){
  var P = clean(h.pts), ap = h.pts[h.apex || 0], xa = h.x0 - h.taper, xb = h.x1 + h.taper;
  var sec = function(x){ return poly(P).sketchOnPlane('YZ', [x, 0, 0]); };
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
export function volume(shape){ return R.measureVolume ? R.measureVolume(shape) : NaN; }
