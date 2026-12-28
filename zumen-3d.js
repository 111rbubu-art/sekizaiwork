// 石の 図面（zumen.html）の 部材設計モード：3D の 表示（Three.js r160・同梱）
// 部材設計を 開いた ときだけ zumen.html から import() で 読む。形の 計算（外形・穴・筆返し）は zumen.html の BZ（部材エンジン）を 使う
import * as THREE from './lib/three-0.160.0/three.module.min.js';
import { OrbitControls } from './lib/three-0.160.0/OrbitControls.js?v=2';
import { TessellateModifier } from './lib/three-0.160.0/TessellateModifier.js';
import { Brush, Evaluator, INTERSECTION, SUBTRACTION, ADDITION } from './lib/three-bvh-csg-0.0.16/index.module.js';
import * as OCC from './zumen-occ.js?v=0.9.242';
// 3D を CAD の しくみ（OpenCascade）で 作る ためし（既定 なし・v0.9.117）。入れると 右の 3D だけ 新しい しくみで 作る（図・図面化は まだ 前の まま）
var OCC_ON = false, OCC_CACHE = new Map();
export function useOcc(on){ if (!on) { OCC_ON = false; return Promise.resolve(false); } return OCC.load().then(function(){ OCC_ON = true; return true; }); }
export function occOn(){ return OCC_ON; }
// R と R の 境目に 線を 出す 角度（v0.9.124）。変えたら 図の 線の 覚えを 捨てる
// ブラウザに 古い zumen-occ.js が 残って いて rrDeg が 無い ときも 3D は 開く（v0.9.129 本人「3D を 読めない」＝OCC.rrDeg is not a function）
export function rrDeg(d){ if (typeof OCC.rrDeg !== 'function') return 45; if (d == null) return OCC.rrDeg(); var v = OCC.rrDeg(d); OCC_CACHE.forEach(function(r){ r.hlr = {}; }); OCC_N.clear(); return v; }
// 図の 線を CAD の 立体から（ためしの とき・views の 部材 1 つ だけ）：three の 座標の 向きで { vis, hid }（[u,v] mm・原点＝部材の 原点）。作れない ときは null（前の しくみへ）
function occGet(m){
  if (!OCC_ON || !m || !m.comps || m.comps.length !== 1 || m.comps[0].type !== 'views') return null;
  var c = m.comps[0], key = JSON.stringify([c.views, m.W, m.D, m.H]), r = OCC_CACHE.get(key);
  if (!r) { try { var sh = OCC.viewsShape(c.views, m.W, m.D, m.H); r = OCC.toMesh(sh, 0.2); r.shape = sh; r.hlr = {}; OCC_CACHE.set(key, r); if (OCC_CACHE.size > 40) OCC_CACHE.delete(OCC_CACHE.keys().next().value); } catch (e) { return null; } }
  return { r:r, y0:(c.at && c.at.y) || 0, zf:m.D / 2 - ((c.at && c.at.front) || 0) };
}
// 3D で 作る 画面（段階 3）：CAD の 立体と 置いた 所（three の 座標へ：x＝x・y＝z＋y0・z＝zf−y）
export function evalNum(x, W, Dd, H){ return OCC.evalNum(x, W, Dd, H); }
export function occBuild(v, W, Dd, H){ return OCC.viewsShape(v, W, Dd, H); }
export function faceSig(shape, k){ return OCC.faceSig(shape, k); }
export function hasFace(shape, sg){ return OCC.hasFace(shape, sg); }
export function faceProbe(shape, k){ return OCC.faceProbe ? OCC.faceProbe(shape, k) : null; }   // 面の 削除の 当たり（v0.9.158）
export function probeGone(shape, P){ return OCC.probeGone ? OCC.probeGone(shape, P) : 1; }
export function shellN(shape){ return OCC.shellN ? OCC.shellN(shape) : 1; }   // 中の すき間（v0.9.157）
export function planeFaceBox(shape, n, c, P){ return OCC.planeFaceBox ? OCC.planeFaceBox(shape, n, c, P) : null; }   // 寸法が 3D に ついて 来る（v0.9.150）
export function camOf(view){ return OCC.camOf ? OCC.camOf(view) : null; }
export function chaDirs(shape, P, fl){ return OCC.chaDirs ? OCC.chaDirs(shape, P, fl) : null; }   // 不均等の 面取りの ●（v0.9.144）
export function occShape(m){ var g = occGet(m); return g ? { shape:g.r.shape, fg:g.r.fg, y0:g.y0, zf:g.zf } : null; }
export function occTry(m){ var c = m && m.comps && m.comps[0]; if (!c || c.type !== 'views') throw new Error('図から 作った 部材 だけ'); return OCC.viewsShape(c.views, m.W, m.D, m.H); }
export function occHlr(m, view){
  var g = occGet(m); if (!g) return null; var r = g.r, v = view === 'topR' ? 'top' : view;   // topR（平面図を 横に 寝かせた 図）＝上から の 図の u・v を 入れ替え（KPJ.topR と 同じ）
  if (!r.hlr[v]) r.hlr[v] = OCC.hlr(r.shape, v);
  // 外形の 線に 印（o）を 付ける（v0.9.139・3D で 形を 変えた 部材の 図の 太い 線。BZ.model の views には rev が 無い ので いつも）
  if (!r.hlr[v].om) { try { OCC.outlineMark(r.shape, v, r.hlr[v].vis); } catch (e) { console.error(e); } r.hlr[v].om = 1; }
  var sw = function(L){ return view === 'topR' ? L.map(function(s){ var o = { a:[s.a[1], s.a[0]], b:[s.b[1], s.b[0]] }; if (s.o) o.o = 1; return o; }) : L; };
  var box = null; if (r.shape.__base0) { r.hlrB = r.hlrB || {}; if (!r.hlrB[v]) r.hlrB[v] = OCC.hlr(r.shape.__base0, v); box = sw(r.hlrB[v].vis); }   // 押し出しで 大きく なった 形：図の 外形と 合わせる 枠は 押し出す 前の 形（段階 3）
  return { vis:sw(r.hlr[v].vis), hid:sw(r.hlr[v].hid), y0:g.y0, zf:g.zf, box:box };
}
// 部材が 何個も ある 図（配置図・展開図・組の 斜めの 図）：部材を 置いた 所に 並べて まとめて 隠れ線（v0.9.120）
// L＝[{ m:モデル, off:[x,y,z]（three の 座標の ずらし） } または { box:[w,h,d], off }]。答えは KPJ の 線形部分と 同じ 向き（iso は ×KISO 前）。作れない 部材が あれば null
var OCC_N = new Map();
export function occHlrN(L, view){
  if (!OCC_ON || !L.length) return null; var ks = [], parts = [];
  for (var i = 0; i < L.length; i++) { var it = L[i], o = it.off || [0, 0, 0];
    if (it.m) { var g = occGet(it.m); if (!g) return null; parts.push({ g:g, t:[o[0], -g.zf - o[2], g.y0 + o[1]] }); ks.push(JSON.stringify([it.m.comps[0].views, it.m.W, it.m.D, it.m.H]) + o.join()); }
    else if (it.box) { var b = it.box; parts.push({ box:[[-b[0] / 2 + o[0], -b[2] / 2 - o[2], o[1]], [b[0] / 2 + o[0], b[2] / 2 - o[2], b[1] + o[1]]] }); ks.push('B' + b.join() + o.join()); }
    else return null; }
  var key = ks.join('|'), c = OCC_N.get(key);
  if (!c) { var soft = [];   // 図に 出さない 線（なめらかな 境目・外形の 隠れ線）も 部材ごとに 置いた 所へ（v0.9.121）
    parts.forEach(function(p){ if (p.box) return; OCC.softSegs(p.g.r.shape).forEach(function(q){ var t = p.t, f = function(a){ return [a[0] + t[0], a[1] + t[1], a[2] + t[2]]; }; soft.push([f(q[0]), f(q[1]), q[2], q[3]]); }); });
    c = { sh:OCC.compound(parts.map(function(p){ return p.box ? OCC.box(p.box[0], p.box[1]) : p.g.r.shape.clone().translate(p.t); })), soft:soft, hlr:{} }; OCC_N.set(key, c); if (OCC_N.size > 8) OCC_N.delete(OCC_N.keys().next().value); }
  var v = view === 'topR' ? 'top' : view; if (!c.hlr[v]) c.hlr[v] = OCC.hlr(c.sh, v, c.soft);
  var sw = function(Q){ return view === 'topR' ? Q.map(function(s){ return { a:[s.a[1], s.a[0]], b:[s.b[1], s.b[0]] }; }) : Q; };
  return { vis:sw(c.hlr[v].vis), hid:sw(c.hlr[v].hid), y0:0, zf:0 };
}
// 断面用：CAD の 立体の 三角（three の 座標・partGeo().tris と 同じ 並び）。作れない ときは null
export function occTris(m){
  var g = occGet(m); if (!g) return null; var r = g.r; if (r.tris3) return r.tris3;
  var P = r.pos, I = r.idx, out = new Array(I.length * 3);
  for (var i = 0; i < I.length; i++) { var j = I[i] * 3; out[i * 3] = P[j]; out[i * 3 + 1] = P[j + 2] + g.y0; out[i * 3 + 2] = g.zf - P[j + 1]; }
  return r.tris3 = out;
}

// マウスの 操作を Fusion に そろえる：ホイール＝ズーム（マウスの 所へ）・中ボタン ドラッグ＝移動・Shift＋中ボタン＝回転・中ボタン 2 回＝全体。
// 左は 押して 選ぶ だけ（ドラッグしても 動かない）。右は 何も しない。指（タッチ）は 前の まま（1 本＝回転・2 本＝ズームと 移動）
export function fusionMouse(controls, el, onFit){
  controls.mouseButtons = { LEFT:-1, MIDDLE:THREE.MOUSE.PAN, RIGHT:-1 };   // PAN は Shift／Ctrl／⌘ で 回転（OrbitControls の きまり）
  controls.zoomToCursor = true; controls.screenSpacePanning = true;
  var t0 = 0;
  el.addEventListener('pointerdown', function(e){
    if (e.pointerType !== 'mouse' || e.button !== 1) return;
    e.preventDefault();   // Windows の 自動スクロールを 出さない
    var t = performance.now(); if (t - t0 < 350) { t0 = 0; if (onFit) onFit(); } else t0 = t;
  });
  el.addEventListener('mousedown', function(e){ if (e.button === 1) e.preventDefault(); });
  el.addEventListener('contextmenu', function(e){ e.preventDefault(); });
}
export function create(box){
  var renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0xffffff);
  box.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';
  var scene = new THREE.Scene();
  var cam = new THREE.PerspectiveCamera(35, 1, 1, 20000);
  var controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true;
  fusionMouse(controls, renderer.domElement, function(){ refit(); });
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6));
  var dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(400, 700, 600); scene.add(dl);
  var dl2 = new THREE.DirectionalLight(0xffffff, 0.5); dl2.position.set(-500, 200, -300); scene.add(dl2);
  var mat = new THREE.MeshStandardMaterial({ color:0xb8bec6, roughness:0.3, metalness:0.05, flatShading:true, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1, side:THREE.DoubleSide });
  var lineMat = new THREE.LineBasicMaterial({ color:0x1a1a1a });
  var matS = mat.clone(); matS.flatShading = false;   // CAD の しくみの 面は 法線つき（曲面を なめらかに）
  var group = null, fitted = false, alive = true, timer = 0, last = null, pend = null, bkey = '', lw = -1, lh = -1;
  // 見えて いない（加工図面では この 3D は display:none）ときは 作らず、見えた ときに 1 回。同じ 形は 作り直さない（v0.9.225）
  //   2026-12-15 本人「加工図面などを 保存すると よく ページが 応答しません」：保存の あと、見えない この 3D を
  //   粗い・細かい・枠に 合わせる で 3 回 作り直して いた（水鉢で 1 回 4〜5 秒・合わせて 13 秒 ほど 止まる）
  function shown(){ return box.clientWidth > 0 && box.clientHeight > 0; }
  function keyOf(m, fine){ try { var br = (m.comps || []).some(function(c){ return c && c.type === 'barrel'; });   // 粗い／細かいで 変わるのは 樽型 だけ
      return JSON.stringify([m.comps, m.W, m.D, m.H, br && fine ? 1 : 0, OCC_ON, typeof OCC.rrDeg === 'function' ? OCC.rrDeg() : 0]); } catch (e) { return ''; } }
  function fitCam(m){   // 見る 中心も 初めと［全体］の ときだけ（形を 直すたびに 戻すと 視点が ずれる・v0.9.140 本人「面取りを 消した 後に 毎回 視点が ずれる」） // 外接球が 画面に 収まる 距離（縦長の 枠でも はみ出さない）
    controls.target.set(0, m.H / 2, 0);
    var rs = 0.5 * Math.sqrt(m.W * m.W + m.H * m.H + m.D * m.D), fv = cam.fov * Math.PI / 180, fh = 2 * Math.atan(Math.tan(fv / 2) * cam.aspect);
    var dist = rs / Math.sin(Math.min(fv, fh) / 2) * 1.05, dir = new THREE.Vector3(0.95, 0.75, 1.55).normalize();
    cam.position.set(dir.x * dist, m.H / 2 + dir.y * dist, dir.z * dist); fitted = true; }

  function build(m, fine){
    last = m;
    if (!shown()) { pend = { fine:!!(fine || (pend && pend.fine)) }; return; }
    pend = null;
    var k = keyOf(m, fine);
    if (!(k && k === bkey && group)) {
      bkey = k;
      if (group) { group.traverse(function(o){ if (o.geometry) o.geometry.dispose(); }); scene.remove(group); }
      group = partGroup(m, fine, mat, lineMat, OCC_ON ? matS : null); scene.add(group);
    }
    if (!fitted) { if (lw !== box.clientWidth || lh !== box.clientHeight) resize(); fitCam(m); }
  }
  // 操作中は 粗く、0.3 秒 止まったら 細かく 作り直す（スマホでも 軽く）
  function update(m){ build(m, false); clearTimeout(timer); timer = setTimeout(function(){ if (alive) build(m, true); }, 300); }
  function resize(){ var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; lw = w; lh = h; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  function loop(){ if (!alive) return; requestAnimationFrame(loop); if (!shown()) return;
    if (lw !== box.clientWidth || lh !== box.clientHeight) resize();
    if (pend && last) { var f = pend.fine; pend = null; build(last, f); }
    controls.update(); renderer.render(scene, cam); }
  function refit(){ fitted = false; if (last) build(last, true); }
  function dispose(){ alive = false; clearTimeout(timer); if (group) group.traverse(function(o){ if (o.geometry) o.geometry.dispose(); }); renderer.dispose(); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); }
  window.addEventListener('resize', resize);
  resize(); loop();
  return { build:build, update:update, resize:resize, refit:refit, dispose:dispose, group:function(){ return group; }, cam:cam, scene:scene, controls:controls, dom:renderer.domElement };
}

// 形の かどの 線（CSG の 答え 用）。CSG の 答えは T 字の つなぎ（となりの 面の 辺が 途中で 切れる）が 多いので、
// 辺の 上に のる 点で 辺を 小さく 切って から となりの 面を 見る（片側の 辺が 抜けて 破線に ならない）。細すぎる 三角は 見ない。
// 角度が deg 以上の 所は 線に する。まっすぐ 続く 小さい 辺は 1 本に つなぐ
export function featureEdges(geo, deg){
  var pos = geo.attributes.position, idx = geo.index, n = idx ? idx.count : pos.count, cosT = Math.cos(deg * Math.PI / 180);
  geo.computeBoundingBox(); var bb = geo.boundingBox, sc = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) || 1, q = sc * 1e-5, tol = sc * 1e-3;
  function P(i){ var j = idx ? idx.getX(i) : i; return [pos.getX(j), pos.getY(j), pos.getZ(j)]; }
  // 点を まとめる
  // 点を まとめる：CSG の 答えは 同じ 点が 少し（0.1mm ほど）ずれて 別の 点に なる ことが ある（線が 途切れる）。tol の 半分 以内は 同じ 点に する
  var VK = {}, V = [], rw = tol * 0.5;
  function vid(p){ var gx = Math.floor(p[0] / rw), gy = Math.floor(p[1] / rw), gz = Math.floor(p[2] / rw);
    for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) for (var dz = -1; dz <= 1; dz++) { var L = VK[(gx + dx) + ',' + (gy + dy) + ',' + (gz + dz)]; if (!L) continue;
      for (var i = 0; i < L.length; i++) { var o = V[L[i]]; if (Math.abs(o[0] - p[0]) <= rw && Math.abs(o[1] - p[1]) <= rw && Math.abs(o[2] - p[2]) <= rw) return L[i]; } }
    var k = gx + ',' + gy + ',' + gz; (VK[k] = VK[k] || []).push(V.length); V.push(p); return V.length - 1; }
  var cs = Math.max(tol * 4, sc / 200), G = {};
  function ck(x, y, z){ return x + ',' + y + ',' + z; }
  var T = [];
  for (var t = 0; t + 2 < n; t += 3) {
    var a = P(t), b = P(t + 1), c = P(t + 2), ia = vid(a), ib = vid(b), ic = vid(c); if (ia === ib || ib === ic || ic === ia) continue;
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    var nr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], L = Math.hypot(nr[0], nr[1], nr[2]); if (!(L > 0)) continue;
    var m2 = Math.max(u[0] * u[0] + u[1] * u[1] + u[2] * u[2], w[0] * w[0] + w[1] * w[1] + w[2] * w[2], (c[0] - b[0]) * (c[0] - b[0]) + (c[1] - b[1]) * (c[1] - b[1]) + (c[2] - b[2]) * (c[2] - b[2]));
    var nn = [nr[0] / L, nr[1] / L, nr[2] / L];
    T.push({ v:[ia, ib, ic], n:nn, thin:L / Math.sqrt(m2) < q, pl:nn.map(function(x){ return Math.round(x * 200); }).join(',') + '|' + Math.round((nn[0] * a[0] + nn[1] * a[1] + nn[2] * a[2]) / (tol * 2)) });
  }
  V.forEach(function(p, i){ var k = ck(Math.floor(p[0] / cs), Math.floor(p[1] / cs), Math.floor(p[2] / cs)); (G[k] = G[k] || []).push(i); });
  // 辺の 上に ある 点で 辺を 切る（T 字の つなぎを なくす）→ 小さい 辺どうしで となりの 面を 見る
  var SPL = {}, E = {}, SEEN = new Int32Array(V.length), stamp = 0;
  function split(i0, i1){ var k = i0 < i1 ? i0 + '|' + i1 : i1 + '|' + i0; if (SPL[k]) return SPL[k];
    var a = V[i0], b = V[i1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], on = [[0, i0], [1, i1]], seenC = {}; stamp++;
    var lo = [Math.min(a[0], b[0]) - tol, Math.min(a[1], b[1]) - tol, Math.min(a[2], b[2]) - tol], hi = [Math.max(a[0], b[0]) + tol, Math.max(a[1], b[1]) + tol, Math.max(a[2], b[2]) + tol];
    var len = Math.sqrt(l2), m = Math.max(1, Math.ceil(len / cs));
    for (var s = 0; s <= m; s++) { var x = a[0] + d[0] * s / m, y = a[1] + d[1] * s / m, z = a[2] + d[2] * s / m, gx = Math.floor(x / cs), gy = Math.floor(y / cs), gz = Math.floor(z / cs);
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) for (var dz = -1; dz <= 1; dz++) { var cc = ck(gx + dx, gy + dy, gz + dz); if (seenC[cc]) continue; seenC[cc] = 1; var L = G[cc]; if (!L) continue;
        for (var j = 0; j < L.length; j++) { var vi = L[j]; if (SEEN[vi] === stamp || vi === i0 || vi === i1) continue; SEEN[vi] = stamp; var p = V[vi];
          if (p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2]) continue;
          var tt = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2; if (tt <= 0 || tt >= 1) continue;
          if (Math.hypot(a[0] + d[0] * tt - p[0], a[1] + d[1] * tt - p[1], a[2] + d[2] * tt - p[2]) > tol) continue; on.push([tt, vi]); } } }
    on.sort(function(x, y){ return x[0] - y[0]; }); var r = []; for (var i = 0; i + 1 < on.length; i++) r.push([on[i][1], on[i + 1][1]]); SPL[k] = r; return r; }
  // 両側に 面が ある 辺は そのまま（切るのは 片側だけの 辺。速さの ため）
  var CNT = {}; T.forEach(function(tr){ if (tr.thin) return; for (var e = 0; e < 3; e++) { var i0 = tr.v[e], i1 = tr.v[(e + 1) % 3], k = i0 < i1 ? i0 + '|' + i1 : i1 + '|' + i0; CNT[k] = (CNT[k] || 0) + 1; } });
  T.forEach(function(tr){ if (tr.thin) return; for (var e = 0; e < 3; e++) { var i0 = tr.v[e], i1 = tr.v[(e + 1) % 3]; (CNT[i0 < i1 ? i0 + '|' + i1 : i1 + '|' + i0] >= 2 ? [[i0, i1]] : split(i0, i1)).forEach(function(se){ var k = se[0] < se[1] ? se[0] + '|' + se[1] : se[1] + '|' + se[0]; var o = E[k] = E[k] || { a:se[0], b:se[1], n:[], pl:[] }; o.n.push(tr.n); o.pl.push(tr.pl); }); } });
  // 浅い 角（1°〜deg）のきまり（本人）：平らな 面から 曲面に 変わる 所は 線を 入れる、曲面＋曲面は 角度 しだい（deg 以上で 線）。
  // 曲面の 1 枚＝その 辺に 直角の 向きの 幅が 細い 平らな 面（形の 大きさの 8% 未満）。両側とも 細い 面なら 線に しない
  //（浅い 面取り 9×4.5・水ダレ・R の 始まりは 線、円柱の 穴・胴の 帯・拝みの 割れ目は 線なし）
  var S = [], soft = [], cosM = Math.cos(1 * Math.PI / 180), RV = {}, RN = {}, WC = {}, lim = sc * 0.08;
  T.forEach(function(tr){ if (tr.thin) return; var L = RV[tr.pl] = RV[tr.pl] || {}; RN[tr.pl] = tr.n; L[tr.v[0]] = L[tr.v[1]] = L[tr.v[2]] = 1; });
  Object.keys(RV).forEach(function(k){ RV[k] = Object.keys(RV[k]).map(Number); });
  function narrow(R, d){ var n = RN[R], pp = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], l = Math.hypot(pp[0], pp[1], pp[2]); if (!(l > 1e-9)) return false;
    pp = [pp[0] / l, pp[1] / l, pp[2] / l]; var ck2 = R + '#' + pp.map(function(x){ return Math.round(x * 50); }).join(','); if (WC[ck2] !== undefined) return WC[ck2];
    var lo = Infinity, hi = -Infinity; RV[R].forEach(function(vi){ var q = V[vi], t = q[0] * pp[0] + q[1] * pp[1] + q[2] * pp[2]; if (t < lo) lo = t; if (t > hi) hi = t; });
    return WC[ck2] = hi - lo < lim; }
  // 片側にしか 面が ない 辺（CSG の すき間。となりの 面の 点が 0.4mm ほど ずれて 対に ならない）：両端が 同じ「角度の ちがう 平面」にも 乗って いれば、
  // その 平面との 角（竿の 縦の 角が 消えて いた 2026-11-11）
  var VP = {}; T.forEach(function(tr){ if (tr.thin) return; tr.v.forEach(function(vi){ var o = VP[vi] = VP[vi] || {}; o[tr.pl] = tr.n; }); });
  function crack(e){ var n0 = e.n[0], A = VP[e.a] || {}, B = VP[e.b] || {};
    return Object.keys(A).some(function(pl){ var m = A[pl]; return pl !== e.pl[0] && B[pl] && n0[0] * m[0] + n0[1] * m[1] + n0[2] * m[2] < cosT; }); }
  Object.keys(E).forEach(function(k){ var e = E[k], N = e.n, best = 1, bi = -1, bj = -1;
    if (N.length < 2) { if (N.length === 1 && crack(e)) S.push([e.a, e.b]); return; }
    for (var i = 0; i < N.length; i++) for (var j = i + 1; j < N.length; j++) { var dd = N[i][0] * N[j][0] + N[i][1] * N[j][1] + N[i][2] * N[j][2]; if (dd < best) { best = dd; bi = i; bj = j; } }
    if (best < cosT) { S.push([e.a, e.b]); return; }
    var A = e.pl[bi], B = e.pl[bj]; if (A === B) return;
    if (best < cosM) { var d = dir(e.a, e.b); if (!(narrow(A, d) && narrow(B, d))) { S.push([e.a, e.b]); return; } }
    var P = V[e.a], Q = V[e.b]; soft.push(P[0], P[1], P[2], Q[0], Q[1], Q[2], N[bi][0], N[bi][1], N[bi][2], N[bj][0], N[bj][1], N[bj][2]); });
  // まっすぐ 続く 小さい 辺は 1 本に つなぐ（図面化の 隠れ線で 短い 切れ端が 落ちて 破線に ならない ように）
  var AT = {}; S.forEach(function(s, i){ (AT[s[0]] = AT[s[0]] || []).push(i); (AT[s[1]] = AT[s[1]] || []).push(i); });
  function dir(i0, i1){ var a = V[i0], b = V[i1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; }
  var used = new Uint8Array(S.length), arr = [];
  function grow(s0, end, dv){ var cur = end;
    for (;;) { var L = AT[cur]; if (!L || L.length !== 2) return cur; var nx = used[L[0]] ? L[1] : L[0]; if (used[nx]) return cur;
      var o = S[nx][0] === cur ? S[nx][1] : S[nx][0], d2 = dir(cur, o); if (d2[0] * dv[0] + d2[1] * dv[1] + d2[2] * dv[2] < 0.99995) return cur; used[nx] = 1; cur = o; } }
  S.forEach(function(s, i){ if (used[i]) return; used[i] = 1; var dv = dir(s[0], s[1]), b = grow(i, s[1], dv), a = grow(i, s[0], [-dv[0], -dv[1], -dv[2]]), A = V[a], B = V[b]; arr.push(A[0], A[1], A[2], B[0], B[1], B[2]); });
  var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  g.userData.soft = soft;   // 線に しない なめらかな 辺（[a, b, 法線1, 法線2] を 12 個ずつ）。図面化で 見る 向きの 輪郭に 使う
  return g;
}

// 部材の 形（BZ.model の 答え m）→ Three の Group。原点＝底面の 中心、+z＝前。組み立て（kumitate-3d.js）からも 使う
// 角度が deg より 小さい 面どうしは 法線を ならす（R の 面を なめらかに 見せる。角は そのまま）
function creased(geo, deg){
  if (geo.index) geo = geo.toNonIndexed();
  var pos = geo.attributes.position, n = pos.count, cosT = Math.cos(deg * Math.PI / 180), fn = [], map = {}, out = new Float32Array(n * 3);
  var a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (var t = 0; t < n / 3; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    var nn = new THREE.Vector3().subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)); var ar = nn.length(); fn.push(ar > 0 ? nn.divideScalar(ar) : nn); fn[t].ar = ar;
  }
  function key(i){ return Math.round(pos.getX(i) * 100) + ',' + Math.round(pos.getY(i) * 100) + ',' + Math.round(pos.getZ(i) * 100); }
  for (var i = 0; i < n; i++) { var k = key(i); (map[k] = map[k] || []).push(i); }
  for (var i = 0; i < n; i++) {
    var f0 = fn[(i / 3) | 0], acc = new THREE.Vector3();
    map[key(i)].forEach(function(j){ var f = fn[(j / 3) | 0]; if (f.dot(f0) >= cosT) acc.addScaledVector(f, f.ar); });
    if (acc.lengthSq() === 0) acc.copy(f0); acc.normalize(); out[i * 3] = acc.x; out[i * 3 + 1] = acc.y; out[i * 3 + 2] = acc.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return geo;
}
export function partGroup(m, fine, mat, lineMat, occMat){
  var group = new THREE.Group();
  function shp(pts){ var s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; }
  function pth(pts){ var s = new THREE.Path(); s.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; }
  function add(geo, edges){ geo.computeVertexNormals(); group.add(new THREE.Mesh(geo, mat)); if (edges) group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), lineMat)); }
  function line(pts3, loop){ var g = new THREE.BufferGeometry().setFromPoints(pts3.map(function(p){ return new THREE.Vector3(p[0], p[1], p[2]); })); group.add(loop ? new THREE.LineLoop(g, lineMat) : new THREE.Line(g, lineMat)); }
  function mk(a){ var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); return g; }

  // 樽型（胴＋上下の首）。前側（穴あり）と 奥の壁 に 分ける。前面の 膨らみは 奥行の 位置に 比例して 下げる（バリが 出ない）
  function barrel(c, BZ, zf, fine){
    var s = c.s, y0 = c.at.y, dF = s.d - s.back, zb = zf - s.d, zw = zb + s.back;
    var out = BZ.barrelOutline(s, 60), hole = c.cuts && c.cuts[0] ? BZ.holePts(c.cuts[0].s, 40) : null;
    var s1 = shp(out); if (hole) s1.holes.push(pth(hole));
    var g0 = new THREE.ExtrudeGeometry(s1, { depth:dF, bevelEnabled:false, steps:1 });
    var P = g0.attributes.position.array, capA = [], restA = [];
    for (var i = 0; i < P.length; i += 9) {
      var isCap = Math.abs(P[i + 2] - dF) < 1e-6 && Math.abs(P[i + 5] - dF) < 1e-6 && Math.abs(P[i + 8] - dF) < 1e-6;
      var dst = isCap ? capA : restA; for (var k = 0; k < 9; k++) dst.push(P[i + k]);
    }
    g0.dispose();
    var gc = mk(capA), gr = mk(restA), bul = s.front > 0.01;
    if (bul) {
      gc = new TessellateModifier(Math.max(s.w, s.nb + s.b + s.nt) / (fine ? 110 : 35), 60).modify(gc);
      [gc, gr].forEach(function(g){ var p = g.attributes.position; for (var j = 0; j < p.count; j++) { var z = p.getZ(j); p.setZ(j, z * (dF - BZ.inset(p.getY(j), s.front, s)) / dF); } });
    }
    add(gc.translate(0, y0, zw), false); add(gr.translate(0, y0, zw), false);
    var zfy = function(y){ return zf - (bul ? BZ.inset(y, s.front, s) : 0); };
    line(out.map(function(p){ return [p[0], p[1] + y0, zfy(p[1])]; }), true);
    if (hole) line(hole.map(function(p){ return [p[0], p[1] + y0, zfy(p[1])]; }), true);
    line(out.map(function(p){ return [p[0], p[1] + y0, zb]; }), true);
    [s.nb, s.nb + s.b].forEach(function(y){
      var x = s.w / 2 - s.side;
      [-1, 1].forEach(function(sx){ line([[sx * x, y + y0, zb], [sx * x, y + y0, zfy(y)]]); });
      if (bul) line([[-x, y + y0, zfy(y)], [x, y + y0, zfy(y)]]);
    });
    var top = s.nb + s.b + s.nt;
    [-1, 1].forEach(function(sx){ line([[sx * s.w / 2, y0, zb], [sx * s.w / 2, y0, zf]]); line([[sx * s.w / 2, y0 + top, zb], [sx * s.w / 2, y0 + top, zf]]); });
    add(new THREE.ExtrudeGeometry(shp(out), { depth:s.back, bevelEnabled:false }).translate(0, y0, zb), false);
    if (hole) line(hole.map(function(p){ return [p[0], p[1] + y0, zw]; }), true);
  }

  // 図から 作った 部材（正面・側面・天面の 外形を 重ねる。穴は 上・前から 掘る）
  // 図の 座標：正面 [x,y]（x＝左右 中心 0・y＝下 0）、側面 [d,y]（d＝前から 奥へ）、天面 [x,d]
  function views(c, zf){
    var v = c.views, W = m.W, Dd = m.D, H = m.H, mg = Math.max(W, Dd, H) * 0.05 + 1;
    function ext(out, holes, depth){ var sh = shp(out); (holes || []).forEach(function(h){ sh.holes.push(pth(h)); }); return new THREE.ExtrudeGeometry(sh, { depth:depth, bevelEnabled:false, curveSegments:1 }); }
    // bow（前の 弓形）：前の 面を 左右の 端ほど 後ろへ（中心は そのまま、端で rise）。奥行 back より 奥は 後ろの 面へ 向けて 0 に。
    // 重ねて できた 形を 細かく 区切って から 曲げる ので、斜めの 前の 面も 弓形の まま 倒れる（洋型の 竿など）
    if (v.lathe && v.lathe.out && v.lathe.out.length > 2) { latheGeo(v.lathe.out); return; }
    if (v.asm && v.asm.length) { v.asm.forEach(function(a, i){ var o = a.o, g, y0 = c.at.y;   // 組み立て（金具・v0.9.242）：1 つずつ 置く（userData.asm＝何番目か）
        if (a.t === 'box') g = new THREE.BoxGeometry(a.s[0], a.s[2], a.s[1]).translate(o[0] + a.s[0] / 2, y0 + o[2] + a.s[2] / 2, zf - o[1] - a.s[1] / 2);
        else { var P = a.t === 'rev' ? a.out : [[0, 0], [a.r, 0], [a.r, a.l], [0, a.l]]; g = latheOf(P, a.t === 'rev' ? 48 : 32); if (a.ax === 'x') g.rotateZ(-Math.PI / 2); else if (a.ax === 'y') g.rotateX(-Math.PI / 2); g.translate(o[0], y0 + o[2], zf - o[1]); }
        g = a.t === 'box' ? g : creased(g, 25); var me = new THREE.Mesh(g, mat); me.userData.asm = i; group.add(me); group.add(new THREE.LineSegments(a.t === 'box' ? new THREE.EdgesGeometry(g, 30) : featureEdges(g, 30), lineMat)); }); return; }
    // 回転体（lathe：[半径 r, 高さ y] の 閉じた 断面。軸は 部材の 真ん中＝x 0・奥行の 半分）。旋盤で 作る 金物（ステンレス花立など）
    function latheGeo(out){ var geo = latheOf(out, 72); geo.translate(0, c.at.y, zf - Dd / 2); geo = creased(geo, 25); group.add(new THREE.Mesh(geo, mat)); group.add(new THREE.LineSegments(featureEdges(geo, 30), lineMat)); }
    function latheOf(out, seg){
      var P = out.slice(); if (P[0][0] !== P[P.length - 1][0] || P[0][1] !== P[P.length - 1][1]) P.push(P[0]);
      var a2 = 0; for (var i = 0; i + 1 < P.length; i++) a2 += P[i][0] * P[i + 1][1] - P[i + 1][0] * P[i][1]; if (a2 < 0) P.reverse();   // 面の 表を 外へ
      var g = new THREE.LatheGeometry(P.map(function(q){ return new THREE.Vector2(Math.max(q[0], 0), q[1]); }), seg).toNonIndexed();
      g.deleteAttribute('uv'); g.deleteAttribute('normal');
      var A = g.attributes.position.array, keep = [];   // 軸の 上で つぶれた 三角を 外す
      for (var t = 0; t + 8 < A.length; t += 9) { var ux = A[t + 3] - A[t], uy = A[t + 4] - A[t + 1], uz = A[t + 5] - A[t + 2], vx = A[t + 6] - A[t], vy = A[t + 7] - A[t + 1], vz = A[t + 8] - A[t + 2];
        if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-6) for (var k = 0; k < 9; k++) keep.push(A[t + k]); }
      var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
      return geo; }
    var BW = v.bow && v.bow.rise > 0 ? v.bow : null;
    function bowZ(x, z){ var a = W / 2, rs = BW.rise, r = (a * a + rs * rs) / (2 * rs), bk = Math.min(BW.back || 0, Dd - 1), xx = Math.max(-a, Math.min(a, x)), d = zf - z;
      return z - (r - Math.sqrt(r * r - xx * xx)) * Math.max(0, Math.min(1, (Dd - d) / (Dd - bk))); }
    // arch（天端の 弓形）：天面を 平らで 作って から、左右の 端ほど 下げる（中心 0・端で arch）。高さ y0 から 上へ だんだん 効く（天端・前の 上の 角の R が 弓形に 沿う）
    function bowY(x, y){ var A = BW.arch || 0; if (!(A > 0)) return y; var a = W / 2, r = (a * a + A * A) / (2 * A), xx = Math.max(-a, Math.min(a, x)), y0 = BW.y0 || 0, yy = y - c.at.y;
      return y - (r - Math.sqrt(r * r - xx * xx)) * Math.max(0, Math.min(1, (yy - y0) / (H - y0))); }
    function bowWarp(g){   // 形：細かく 区切って 曲げる
      g = new TessellateModifier(Math.max(W, H) / 24, 40).modify(g.index ? g.toNonIndexed() : g);
      var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var x = p.getX(i); p.setZ(i, bowZ(x, p.getZ(i))); p.setY(i, bowY(x, p.getY(i))); }
      p.needsUpdate = true; return g; }
    function bowLines(eg){   // かどの 線：曲げる 前の 形で 出して、線を 細かく 区切って から 曲げる（曲げた 形で 出すと 細かい 面の すき間で 線が 切れる）
      var P = eg.attributes.position.array, o = [], L = Math.max(W, H) / 60;
      for (var i = 0; i + 5 < P.length; i += 6) { var a = [P[i], P[i + 1], P[i + 2]], b = [P[i + 3], P[i + 4], P[i + 5]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / L));
        for (var k = 0; k < n; k++) { var t0 = k / n, t1 = (k + 1) / n, q0 = [0, 1, 2].map(function(j){ return a[j] + (b[j] - a[j]) * t0; }), q1 = [0, 1, 2].map(function(j){ return a[j] + (b[j] - a[j]) * t1; });
          o.push(q0[0], bowY(q0[0], q0[1]), bowZ(q0[0], q0[2]), q1[0], bowY(q1[0], q1[1]), bowZ(q1[0], q1[2])); } }
      var S = eg.userData.soft || []; for (var j = 0; j + 11 < S.length; j += 12) { S[j + 2] = bowZ(S[j], S[j + 2]); S[j + 5] = bowZ(S[j + 3], S[j + 5]); S[j + 1] = bowY(S[j], S[j + 1]); S[j + 4] = bowY(S[j + 3], S[j + 4]); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); g.userData.soft = S; return g; }
    function brush(g){ var b = new Brush(g); b.updateMatrixWorld(); return b; }
    var ev = new Evaluator(); ev.attributes = ['position', 'normal']; ev.useGroups = false;
    // arch の とき 3D は 正面の 外形の 弓形を 平らに 戻して 作り、あとで 曲げる（2D の 図は 弓形の まま）
    var fOut = v.front.out; if (BW && BW.arch > 0) fOut = fOut.map(function(q){ var a = W / 2, A = BW.arch, r = (a * a + A * A) / (2 * A), xx = Math.max(-a, Math.min(a, q[0])), sg = r - Math.sqrt(r * r - xx * xx), y0 = BW.y0 || 0;
      if (q[1] <= y0) return q; var k = sg / (H - y0); return [q[0], (q[1] - k * y0) / (1 - k)]; });
    // bow.plan の とき 天面の 外形は 弓形を 描いた まま（2D の 平面図 どおり）→ 3D は 平らに 戻して 作り、あとで 曲げる（拝石など）
    var tOut = v.top && v.top.out; if (BW && BW.plan && tOut) tOut = tOut.map(function(q){ var a = W / 2, rs = BW.rise, r = (a * a + rs * rs) / (2 * rs), xx = Math.max(-a, Math.min(a, q[0])), sg = r - Math.sqrt(r * r - xx * xx), bk = Math.min(BW.back || 0, Dd - 1);
      var g = function(d){ return d + sg * Math.max(0, Math.min(1, (Dd - d) / (Dd - bk))); }, lo = 0, hi = Dd; if (q[1] <= g(0)) return [q[0], Math.min(q[1], 0)]; if (q[1] >= Dd) return q;
      for (var k = 0; k < 40; k++) { var md = (lo + hi) / 2; if (g(md) < q[1]) lo = md; else hi = md; } return [q[0], Math.abs(lo) < 0.05 ? 0 : lo]; });
    var fbb = bbOf(fOut);
    function bbOf(o){ var b = [Infinity, Infinity, -Infinity, -Infinity]; (o || []).forEach(function(q){ b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return b; }
    function fullRect(o, x0, y0, x1, y1){ if (!o || o.length !== 4) return false; var b = bbOf(o), e = 1e-6;
      if (!(b[0] <= x0 + e && b[1] <= y0 + e && b[2] >= x1 - e && b[3] >= y1 - e)) return false;
      return o.every(function(q){ return (Math.abs(q[0] - b[0]) < e || Math.abs(q[0] - b[2]) < e) && (Math.abs(q[1] - b[1]) < e || Math.abs(q[1] - b[3]) < e); }); }
    var fIn = fbb[0] >= -W / 2 - 1e-6 && fbb[2] <= W / 2 + 1e-6 && fbb[1] >= -1e-6 && fbb[3] <= H + 1e-6;   // 正面の 外形が 部材の 箱の 中
    var res = csg3(true), fast0 = res.__fast;
    function csg3(fast){
    // v0.9.226 本人「起動が 遅い」（花立 1 個 10 秒）：天面・側面の 外形が 部材の 外の 四角 そのもの なら 重ねても 形は 変わらない。
    //   その 四角と 重ねる CSG は 面が ぴったり 重なり とても 重い（花立 3.5 秒・形は 同じ）ので 飛ばす
    var sideNop = fast && fIn && v.side && fullRect(v.side.out, 0, fbb[1], Dd, fbb[3]);
    var topNop = fast && fIn && v.top && !(BW && v.side && v.side.out) && fullRect(tOut, -W / 2, 0, W / 2, Dd);
    // 側面の 外形が 奥行の 中に 収まる ときは、正面の 押し出しを 前後に mg ずつ 長く（側面で 切れる ので 形は 同じ）。
    //   前後の 面が 側面の 面と ぴったり 重なると CSG が とても 重い（水鉢 1.6 秒）
    var gF = ext(fOut, null, Dd).translate(0, 0, zf - Dd);
    var sbb = v.side && v.side.out ? bbOf(v.side.out) : null;
    if (fast && sbb && !sideNop && !BW && sbb[0] >= -1e-6 && sbb[2] <= Dd + 1e-6) { gF = ext(fOut, null, Dd + 2 * mg).translate(0, 0, zf - Dd - mg); gF.__long = 1; }
    var res = brush(gF), isFast = !!(fast && (sideNop || topNop || gF.__long));
    if (v.side && v.side.out && !sideNop) { var gS = ext(v.side.out, null, W + 2 * mg); gS.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, -W / 2 - mg, 0, 1, 0, 0, -1, 0, 0, zf, 0, 0, 0, 1)); res = ev.evaluate(res, brush(gS), INTERSECTION); }
    if (v.top && v.top.out && !topNop) { var gT = BW && v.side && v.side.out ? leanTop() : ext(tOut, null, H + 2 * mg); if (!gT.userData.lean) gT.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, -mg, 0, -1, 0, zf, 0, 0, 0, 1)); res = ev.evaluate(res, brush(gT), INTERSECTION); }
    res.__fast = isFast; return res; }
    // bow の とき 天面の 形（縦の 角の R）を 側面の 前の 線に 沿って 倒す（斜めの 所の 縦の 角も R に。前ほど 大きく、後ろは そのまま）
    function leanTop(){
      var so = v.side.out, n = so.length;
      function frontAt(y){ var d = Infinity; for (var i = 0; i < n; i++) { var a = so[i], b = so[(i + 1) % n]; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue; d = Math.min(d, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }
        return isFinite(d) ? d : null; }
      var ys = [], fy = {}; so.forEach(function(q){ ys.push(q[1]); }); for (var k = 0; k <= 24; k++) ys.push(H * k / 24);
      ys = ys.filter(function(y){ return y > 0.5 && y < H - 0.5; }).sort(function(a, b){ return a - b; }).filter(function(y, i, A){ return !i || y - A[i - 1] > 2; });
      ys = [-mg].concat(ys, [H + mg]);
      ys.forEach(function(y){ var d = frontAt(Math.max(0.5, Math.min(H - 0.5, y))); fy[y] = d == null ? 0 : d; });
      var lo = Math.min.apply(null, ys.map(function(y){ return fy[y]; })), out = tOut.map(function(q){ return [q[0], q[1] < 1 ? q[1] - 1 : q[1]]; });   // 前を 1 出して 側面の 前と 重ねない
      var tri = [], T3 = THREE.ShapeUtils.triangulateShape(out.map(function(q){ return new THREE.Vector2(q[0], q[1]); }), []);
      function P(q, y){ var dd = q[1] + (fy[y] - lo) * Math.max(0, Math.min(1, 1 - q[1] / Dd)); return [q[0], y, zf - dd]; }
      T3.forEach(function(f){ tri.push([P(out[f[0]], ys[0]), P(out[f[1]], ys[0]), P(out[f[2]], ys[0])]); var yt = ys[ys.length - 1]; tri.push([P(out[f[0]], yt), P(out[f[2]], yt), P(out[f[1]], yt)]); });
      for (var r = 0; r + 1 < ys.length; r++) for (var i = 0; i < out.length; i++) { var j = (i + 1) % out.length, A = P(out[i], ys[r]), B = P(out[j], ys[r]), C = P(out[j], ys[r + 1]), D2 = P(out[i], ys[r + 1]); tri.push([A, B, C]); tri.push([A, C, D2]); }
      // 天面の 形は 凸（角丸の 長方形）なので、面ごとに 外（中心から 離れる 向き）へ 向ける
      var cx = 0, cy = 0, cz = 0, m3 = 0; tri.forEach(function(t){ t.forEach(function(p){ cx += p[0]; cy += p[1]; cz += p[2]; m3++; }); }); cx /= m3; cy /= m3; cz /= m3;
      var arr = []; tri.forEach(function(t){ var a = t[0], b = t[1], c = t[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], o = [(a[0] + b[0] + c[0]) / 3 - cx, (a[1] + b[1] + c[1]) / 3 - cy, (a[2] + b[2] + c[2]) / 3 - cz];
        (nn[0] * o[0] + nn[1] * o[1] + nn[2] * o[2] < 0 ? [a, c, b] : t).forEach(function(p){ arr.push(p[0], p[1], p[2]); }); });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); g.userData.lean = 1; return g; }
    // 天端の 四方と 縦の 四辺が 同じ R の 角（花立など）：3 つの 面の 形を 重ねる だけ だと 角が 尖って 斜めの 筋に なる → 角を 球（R）で 丸める（v0.9.113）
    //   2026-11-28 本人「参考の 図面と 作った 図面で 角の 部分の 形状が 異なる」（花立：天端 四方・縦 四辺 R9。参考図は 角が 球の ように 丸い）
    res = after(res); res.__fast = fast0;
    //   速い 作り方で 外の 箱から はみ出す 点（CSG の くず）が 出た ときは 前の 作り方で 作り直す（形を 変えない ため）
    if (res.__fast) { res.geometry.computeBoundingBox(); var B3 = res.geometry.boundingBox, tl = 0.05;
      if (B3.min.x < fbb[0] - tl || B3.max.x > fbb[2] + tl || B3.min.y < fbb[1] - tl || B3.max.y > fbb[3] + tl || B3.min.z < zf - Dd - tl || B3.max.z > zf + tl) res = after(csg3(false)); }
    function after(res){
    if (!BW) res = ballCorners(res);
    function ballCorners(res){
      var tO = v.top && v.top.out, fO = v.front.out, sO = v.side && v.side.out; if (!tO || !sO) return res;
      var near = function(a, b){ return Math.abs(a - b) < 0.3; }, rOf = function(out, ex, ey, sx, sy){   // 外形の 角（ex,ey）の R：端の 線が 角から どれ だけ 手前で 曲がり 始めるか（縦と 横が 同じ ときだけ）
        var a = Infinity, b = Infinity; out.forEach(function(q){ if (near(q[0], ex)) a = Math.min(a, Math.abs(q[1] - ey)); if (near(q[1], ey)) b = Math.min(b, Math.abs(q[0] - ex)); });
        return isFinite(a) && isFinite(b) && near(a, b) && a > 0.5 ? a : 0; };
      [-1, 1].forEach(function(sx){ [0, 1].forEach(function(bk){
        var rf = rOf(fO, sx * W / 2, H), rs = rOf(sO, bk ? Dd : 0, H), rt = rOf(tO, sx * W / 2, bk ? Dd : 0);
        if (!(rf > 0) || !near(rf, rs) || !near(rf, rt) || rf * 2 > Math.min(W, Dd, H)) return;
        var R = rf, cx = sx * (W / 2 - R), cy = H - R, cz = bk ? zf - Dd + R : zf - R, sz = bk ? -1 : 1, e = mg;
        var box = new THREE.BoxGeometry(R + e, R + e, R + e).translate(cx + sx * (R + e) / 2, cy + (R + e) / 2, cz + sz * (R + e) / 2);
        var ball = ev.evaluate(brush(new THREE.SphereGeometry(R, 32, 16).translate(cx, cy, cz)), brush(box.clone()), INTERSECTION);
        res = ev.evaluate(ev.evaluate(res, brush(box), SUBTRACTION), ball, ADDITION); }); });
      return res; }
    // 上からの 穴は その 場所の 天面から（前の 板の 奥など、天面が 低い 所の 水溜）
    function hAt(out, x){ var h = -Infinity; for (var i = 0; i < out.length; i++) { var a = out[i], b = out[(i + 1) % out.length]; if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) { if (Math.abs(a[0] - x) < 1e-6) h = Math.max(h, a[1]); continue; } h = Math.max(h, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return h; }
    (v.top && v.top.holes || []).forEach(function(h){ var x0 = Infinity, x1 = -Infinity, d0 = Infinity, d1 = -Infinity; h.pts.forEach(function(q){ x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); d0 = Math.min(d0, q[1]); d1 = Math.max(d1, q[1]); });
      var tp = Math.min(hAt(v.front.out, (x0 + x1) / 2), v.side && v.side.out ? hAt(v.side.out, (d0 + d1) / 2) : Infinity); if (!isFinite(tp) || tp > H) tp = H;
      var g = ext(h.pts, null, h.depth + mg + (H - tp)); g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, tp - h.depth, 0, -1, 0, zf, 0, 0, 0, 1)); res = ev.evaluate(res, brush(g), SUBTRACTION); });
    // 上下の 削り（top.cuts：[x,d] を 高さ y0〜y1 で。底からの 耐震穴・中空など）
    (v.top && v.top.cuts || []).forEach(function(h){ var y0 = h.y0 <= 0 ? -mg : h.y0, y1 = h.y1 >= H ? H + mg : h.y1; if (!(y1 > y0)) return; var g = ext(h.pts, null, y1 - y0); g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, y0, 0, -1, 0, zf, 0, 0, 0, 1)); res = ev.evaluate(res, brush(g), SUBTRACTION); });
    // 前の 穴（from:'back' は 後ろの 面から）。図は 前から 見た 座標の まま
    // ogami（拝み）：前の 面 d0 から 奥 depth へ 行くほど 低く なる 逃げ（1/4 円で 高さ 0 へ）。穴の 形は そのまま 下の 線へ 縮む
    (v.front.holes || []).forEach(function(h){ var g = h.ogami ? ogamiGeo(h) : ext(h.pts, null, h.depth + mg).translate(0, 0, h.from === 'back' ? zf - Dd - mg : zf - h.depth); res = ev.evaluate(res, brush(g), SUBTRACTION); });
    function ogamiGeo(h){
      var P = h.pts.slice(), n = P.length, a2 = 0; for (var i = 0; i < n; i++) { var j = (i + 1) % n; a2 += P[i][0] * P[j][1] - P[j][0] * P[i][1]; } if (a2 < 0) P.reverse();
      var yb = Math.min.apply(null, P.map(function(q){ return q[1]; })), y0 = Math.max(yb, 0), d0 = h.d0 || 0, L = Math.max(h.depth - d0, 1), N = 16, back = h.from === 'back';
      function zz(d){ return back ? zf - Dd + d : zf - d; }
      var rings = [{ z:zz(-mg), k:1 }, { z:zz(d0), k:1 }];
      for (var s = 1; s <= N; s++) { var th = s / N * Math.PI / 2; rings.push({ z:zz(d0 + L * Math.sin(th)), k:Math.max(Math.cos(th), 0.004) }); }   // 1/4 円を 角度で 等分（終わりの 急な 所も 細かく。面の ねじれで 線が 出ない ように）
      var R = rings.map(function(r){ return P.map(function(q){ return [q[0], q[1] > y0 ? y0 + (q[1] - y0) * r.k : q[1], r.z]; }); });
      var tri = [], T = THREE.ShapeUtils.triangulateShape(P.map(function(q){ return new THREE.Vector2(q[0], q[1]); }), []);
      T.forEach(function(f){ tri.push([R[0][f[0]], R[0][f[2]], R[0][f[1]]]); var L2 = R[R.length - 1]; tri.push([L2[f[0]], L2[f[1]], L2[f[2]]]); });
      for (var r = 0; r + 1 < R.length; r++) for (var i2 = 0; i2 < n; i2++) { var j2 = (i2 + 1) % n, A = R[r][i2], B = R[r][j2], C = R[r + 1][j2], D2 = R[r + 1][i2]; tri.push([A, B, C]); tri.push([A, C, D2]); }
      var vol = 0; tri.forEach(function(t){ var a = t[0], b = t[1], c = t[2]; vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); });
      var arr = []; tri.forEach(function(t){ (vol < 0 ? [t[0], t[2], t[1]] : t).forEach(function(p){ arr.push(p[0], p[1], p[2]); }); });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g;
    }
    // 横の 穴（side.holes：[d,y]、from:'left'｜'right' の 面から depth）・横から 見た 形で 削る（side.cuts：[d,y] を x0〜x1 で。面取りの 飾りの 線など）
    function sideM(x0){ return new THREE.Matrix4().set(0, 0, 1, x0, 0, 1, 0, 0, -1, 0, 0, zf, 0, 0, 0, 1); }
    (v.side && v.side.holes || []).forEach(function(h){ var g = ext(h.pts, null, h.depth + mg); g.applyMatrix4(sideM(h.from === 'left' ? -W / 2 - mg : W / 2 - h.depth)); res = ev.evaluate(res, brush(g), SUBTRACTION); });
    (v.side && v.side.cuts || []).forEach(function(h){ var g = h.taper ? taperCut(h) : ext(h.pts, null, h.x1 - h.x0); if (!h.taper) g.applyMatrix4(sideM(h.x0)); res = ev.evaluate(res, brush(g), SUBTRACTION); });
    // 両端で 細く なって 消える 削り（taper＝両端の 長さ、apex＝消える 点の 番号）：x0〜x1 は 断面の まま、その 外 taper で 点へ
    function taperCut(h){
      var P = h.pts, ap = P[h.apex || 0], xa = h.x0 - h.taper, xb = h.x1 + h.taper;
      function w(x, q){ return [x, q[1], zf - q[0]]; }
      var A = w(xa, ap), B = w(xb, ap), t1 = P.map(function(q){ return w(h.x0, q); }), t2 = P.map(function(q){ return w(h.x1, q); }), n = P.length, tri = [];
      for (var i = 0; i < n; i++) { var j = (i + 1) % n;
        tri.push([A, t1[i], t1[j]]); tri.push([t1[i], t2[i], t2[j]]); tri.push([t1[i], t2[j], t1[j]]); tri.push([B, t2[j], t2[i]]); }
      var vol = 0; tri.forEach(function(t){ var a = t[0], b = t[1], c = t[2]; vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); });
      var arr = []; tri.forEach(function(t){ (vol < 0 ? [t[0], t[2], t[1]] : t).forEach(function(p){ arr.push(p[0], p[1], p[2]); }); });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g;
    }
    // 天面から 見た 形で 高さ y0〜y1 を 削る（top.cuts：[x,d]。角の 欠きなど）
    (v.top && v.top.cuts || []).forEach(function(h){ var g = ext(h.pts, null, h.y1 - h.y0); g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, h.y0, 0, -1, 0, zf, 0, 0, 0, 1)); res = ev.evaluate(res, brush(g), SUBTRACTION); });
    return res; }
    var geo = res.geometry; geo.translate(0, c.at.y, 0);
    if (BW) { var eg = bowLines(featureEdges(geo, 30)); geo = creased(bowWarp(geo), 20); group.add(new THREE.Mesh(geo, mat)); group.add(new THREE.LineSegments(eg, lineMat)); return; }
    // 香箱（kobako・v0.9.145）：重ねた 形を 細かく 区切って、高さ y0 より 上の 点を 四隅ほど 内へ 寄せる（CAD の しくみ zumen-occ の kobako と 同じ 形）
    var KB = v.kobako && v.kobako.k > 0 && !BW ? v.kobako : null;
    if (KB) { var cy0 = c.at.y, kw = function(x, y, z){ var yy = y - cy0; if (yy <= KB.y0 + 1e-6) return [x, y, z]; var q = OCC.kbSec(v, W, Dd, H, yy);
        if (!(q.kk > 0) || !(q.ax > 0) || !(q.ay > 0)) return [x, y, z]; var d = zf - z, u = Math.max(-1, Math.min(1, (x - q.cx) / q.ax)), w = Math.max(-1, Math.min(1, (d - q.cy) / q.ay));
        return [x - q.kk * u * w * w, y, zf - (d - q.kk * w * u * u)]; };
      var eg0 = featureEdges(geo, 30), P0 = eg0.attributes.position.array, lo = [], Lk = Math.max(W, Dd) / 48;
      for (var li = 0; li + 5 < P0.length; li += 6) { var la = [P0[li], P0[li + 1], P0[li + 2]], lb = [P0[li + 3], P0[li + 4], P0[li + 5]], up = Math.max(la[1], lb[1]) - cy0 > KB.y0, nn = up ? Math.max(1, Math.ceil(Math.hypot(lb[0] - la[0], lb[1] - la[1], lb[2] - la[2]) / Lk)) : 1;
        for (var lk = 0; lk < nn; lk++) { var q0 = kw.apply(null, [0, 1, 2].map(function(j){ return la[j] + (lb[j] - la[j]) * lk / nn; })), q1 = kw.apply(null, [0, 1, 2].map(function(j){ return la[j] + (lb[j] - la[j]) * (lk + 1) / nn; })); lo.push(q0[0], q0[1], q0[2], q1[0], q1[1], q1[2]); } }
      var SS = eg0.userData.soft || []; for (var sj = 0; sj + 11 < SS.length; sj += 12) { var s0 = kw(SS[sj], SS[sj + 1], SS[sj + 2]), s1 = kw(SS[sj + 3], SS[sj + 4], SS[sj + 5]); SS[sj] = s0[0]; SS[sj + 2] = s0[2]; SS[sj + 3] = s1[0]; SS[sj + 5] = s1[2]; }
      var egk = new THREE.BufferGeometry(); egk.setAttribute('position', new THREE.Float32BufferAttribute(lo, 3)); egk.userData.soft = SS;
      // 区切るのは y0 より 上に かかる 三角だけ（下の 胴は そのまま・軽く）
      var gn = geo.index ? geo.toNonIndexed() : geo, PA = gn.attributes.position.array, dn = [], up3 = [];
      for (var ti = 0; ti + 8 < PA.length; ti += 9) { var hi3 = Math.max(PA[ti + 1], PA[ti + 4], PA[ti + 7]) - cy0 > KB.y0 + 1e-6, dst = hi3 ? up3 : dn; for (var tk = 0; tk < 9; tk++) dst.push(PA[ti + tk]); }
      var mkG = function(a){ var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return g; };
      var gu = new TessellateModifier(Math.max(W, Dd) / 48, 40).modify(mkG(up3)), pk = gu.attributes.position;
      for (var pi = 0; pi < pk.count; pi++) { var r3 = kw(pk.getX(pi), pk.getY(pi), pk.getZ(pi)); pk.setXYZ(pi, r3[0], r3[1], r3[2]); }
      var ua = Array.from(pk.array).slice(0, pk.count * 3), gk = mkG(dn.concat(ua));
      gk = creased(gk, 20); group.add(new THREE.Mesh(gk, mat)); group.add(new THREE.LineSegments(egk, lineMat)); return; }
    geo = creased(geo, 20);   // 20°：浅い 面取り（9×4.5＝27°）は 角に 見せる
    group.add(new THREE.Mesh(geo, mat)); group.add(new THREE.LineSegments(featureEdges(geo, 30), lineMat));
  }

  // CAD の しくみ（OpenCascade）で 作る（ためし）。まだ 作れない 形（弓形 など）は 前の しくみへ
  function occViews(c, zf){
    var key = JSON.stringify([c.views, m.W, m.D, m.H]), r = OCC_CACHE.get(key);
    if (!r) { var sh = OCC.viewsShape(c.views, m.W, m.D, m.H); r = OCC.toMesh(sh, 0.2); r.shape = sh; r.hlr = {}; OCC_CACHE.set(key, r); if (OCC_CACHE.size > 40) OCC_CACHE.delete(OCC_CACHE.keys().next().value); }
    var y0 = c.at.y, P = r.pos, N = r.nrm, pa = new Float32Array(P.length), na = new Float32Array(N.length);
    for (var i = 0; i < P.length; i += 3) { pa[i] = P[i]; pa[i + 1] = P[i + 2] + y0; pa[i + 2] = zf - P[i + 1]; na[i] = N[i]; na[i + 1] = N[i + 2]; na[i + 2] = -N[i + 1]; }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pa, 3)); g.setAttribute('normal', new THREE.BufferAttribute(na, 3)); g.setIndex(Array.from(r.idx));
    // 線：CAD の 辺から 図と 同じ きまりで つなぎ目（同じ 曲面の 帯の 境目・R と R・円筒の つなぎ目）を 外す（v0.9.138。前は 三角の 角度で 選ぶ featureEdges で、
    //   弓形の 天端・前・底の 帯の 境目ごとに 縦線が 出て いた：本人「やたら 縦線が 出てます」）。外した 境目の 上の 点は 両側の 面の 法線を ならして 帯を 見せない
    var eg;
    try {
      if (!r.hard) r.hard = OCC.hardEdges(r.shape, 0.2);
      var HL = r.hard.lines, la = new Float32Array(HL.length); for (var j = 0; j < HL.length; j += 3) { la[j] = HL[j]; la[j + 1] = HL[j + 2] + y0; la[j + 2] = zf - HL[j + 1]; }
      eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(la, 3));
      if (!r.smooth) { var on = r.hard.on, VG = {}, kk = function(i){ return Math.round(P[i] * 100) + ',' + Math.round(P[i + 1] * 100) + ',' + Math.round(P[i + 2] * 100); }, cosS = Math.cos(20 * Math.PI / 180);
        for (var i2 = 0; i2 < P.length; i2 += 3) (VG[kk(i2)] = VG[kk(i2)] || []).push(i2);
        r.smooth = [];   // [番号, nx, ny, nz]：CAD の 座標の 法線を ならした もの
        Object.keys(VG).forEach(function(k){ var L = VG[k]; if (L.length < 2 || !on([P[L[0]], P[L[0] + 1], P[L[0] + 2]])) return;
          L.forEach(function(a){ var s = [0, 0, 0]; L.forEach(function(b){ if (N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2] >= cosS) { s[0] += N[b]; s[1] += N[b + 1]; s[2] += N[b + 2]; } });
            var l = Math.hypot(s[0], s[1], s[2]); if (l > 1e-9) r.smooth.push(a, s[0] / l, s[1] / l, s[2] / l); }); }); }
      for (var q2 = 0; q2 < r.smooth.length; q2 += 4) { var a2 = r.smooth[q2]; na[a2] = r.smooth[q2 + 1]; na[a2 + 1] = r.smooth[q2 + 3]; na[a2 + 2] = -r.smooth[q2 + 2]; }
      g.setAttribute('normal', new THREE.BufferAttribute(na, 3));
    } catch (e) { console.error(e); eg = featureEdges(g, 30); }   // 古い zumen-occ.js（hardEdges が 無い）などは 前の 決め方
    group.add(new THREE.Mesh(g, occMat)); group.add(new THREE.LineSegments(eg, lineMat)); group.userData.occ = (group.userData.occ || 0) + 1;
  }
  var BZ = m.BZ, D = m.D;
  m.comps.forEach(function(c){
    var zf = D / 2 - (c.at.front || 0), s = c.s;
    if (c.type === 'box') add(new THREE.BoxGeometry(s.w, s.h, s.d).translate(0, c.at.y + s.h / 2, zf - s.d / 2), true);
    else if (c.type === 'barrel') barrel(c, BZ, zf, fine);
    else if (c.type === 'views') { if (occMat && OCC_ON) { try { occViews(c, zf); return; } catch (e) { group.userData.occMiss = e.unsup || (e && e.message) || String(e); if (!e.unsup) console.error(e); } }
      try { views(c, zf); } catch (e) { console.error(e); add(new THREE.BoxGeometry(m.W, m.H, m.D).translate(0, m.H / 2, zf - m.D / 2), true); } }
    else if (c.type === 'profile') {
      (c.mirror === 'x' ? [-1, 1] : [1]).forEach(function(sg){
        add(new THREE.ExtrudeGeometry(shp(BZ.profilePts(c.profile, s, m.W, sg)), { depth:s.len, bevelEnabled:false }).translate(0, c.at.y, zf - s.len), true);
      });
    }
  });
  return group;
}

// 図面化（組み立て → 加工図）用：部材の 形の 三角（平らな 配列 x,y,z…）と かどの 線（[[x,y,z],[x,y,z]] の 組）。原点＝底面の 中心、+z＝前
// occ＝3D の 手順（views.ops）を CAD の しくみで 作る（部材マスターの サムネ・v0.3.42）。しくみを 読んで いない ときは 前の まま
export function partGeo(m, occ){
  var mat = new THREE.MeshBasicMaterial(), g = partGroup(m, true, mat, new THREE.LineBasicMaterial(), occ ? mat : null), tris = [], edges = [], v = new THREE.Vector3();
  g.updateMatrixWorld(true);
  var soft = [], v2 = new THREE.Vector3();
  g.traverse(function(o){
    if (o.isLineSegments && o.geometry.userData.soft) { var S2 = o.geometry.userData.soft; for (var si = 0; si < S2.length; si += 12) {
      v.set(S2[si], S2[si + 1], S2[si + 2]).applyMatrix4(o.matrixWorld); v2.set(S2[si + 3], S2[si + 4], S2[si + 5]).applyMatrix4(o.matrixWorld); soft.push(v.x, v.y, v.z, v2.x, v2.y, v2.z);
      v.set(S2[si + 6], S2[si + 7], S2[si + 8]).transformDirection(o.matrixWorld); v2.set(S2[si + 9], S2[si + 10], S2[si + 11]).transformDirection(o.matrixWorld); soft.push(v.x, v.y, v.z, v2.x, v2.y, v2.z); } }
    if (o.isMesh) { var geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = geo.attributes.position;
      for (var i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); tris.push(v.x, v.y, v.z); } }
    else if (o.isLine) { var q = o.geometry.attributes.position, pts = [];
      for (var j = 0; j < q.count; j++) { v.fromBufferAttribute(q, j).applyMatrix4(o.matrixWorld); pts.push([v.x, v.y, v.z]); }
      if (o.isLineSegments) { for (var k = 0; k + 1 < pts.length; k += 2) edges.push([pts[k], pts[k + 1]]); }
      else { for (var k2 = 0; k2 + 1 < pts.length; k2++) edges.push([pts[k2], pts[k2 + 1]]); if (o.isLineLoop && pts.length > 2) edges.push([pts[pts.length - 1], pts[0]]); } }
  });
  g.traverse(function(o){ if (o.geometry) o.geometry.dispose(); });
  return { tris:tris, edges:edges, soft:soft };
}
