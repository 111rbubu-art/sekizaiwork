// 石の 図面（zumen.html）：加工図面を 3D で 作る（段階 3・v0.9.134）
// 本人（2026-11-29）「UI は 図面の 形に（慣れて いる）」「図面画面を 3D 化 できないか」→ 加工図面の 画面の まま［2D 図面｜3D］で 切り替え。
// 左の ボタン・下の コマンド欄・マウス（Fusion 風）は 2D と 同じ。手順（ops）は 部材の views.ops に 入る（zumen-occ.js の applyOps で 形に）
//   押し出し／掘る：面を 押す → 形（円の 直径 か 四角 幅,高さ・中心＝押した 所）→ 深さ（T＝貫通）
//   押し出し（v0.9.148・Fusion の 押し出し）：面を 押す か スケッチを 終える → 矢印 → ● を ドラッグ（外へ＝出す 青・中へ＝掘る 赤）か 数（＋40・−20・T＝貫通）→ Enter／OK
//   R／面取り：辺を 押す（もう 一度 押すと 外す）→ Enter → 大きさ（面取りは 右の 欄で 同じ距離／2 つの距離／距離と角度・● を ドラッグ・v0.9.144）
//   鏡像：選んだ 手順（無ければ 最後）を 左右（中心）か 前後（F）に もう 1 つ
//   v0.9.176 本人「面取りの 対象が なくなった エラーで 線を 選び直す」「押し引きは 複数の 面を」：
//     手順の［辺を 選び直す］［面を 選び直す］＝その 手順の 時点の 形で 選び直す（今の 辺・面は オレンジ／青で 出る）→ Enter／［✓ 決める］
//     押し引き：Shift／Ctrl＋クリックで 面を 足す・外す（矢印が 出た あとも）→ op.fs＝[{ pl, c, nm }]（zumen-occ.js ppFaces）
// 座標：手順の 数は CAD の 向き（x＝左右 中心 0・y＝奥行 前 0・z＝高さ 下 0）。three は x＝x・y＝z＋y0・z＝zf−y
import * as THREE from './lib/three-0.160.0/three.module.min.js';
import * as SR from './zumen-skreg.js?v=0.9.184';
import * as KB from './zumen-kotoba.js?v=0.9.240';

var CMD = { SK:'sk', SKETCH:'sk', EXT:'x', EXTRUDE:'x', E:'x', CUT:'xc', HORU:'xc', PP:'x', Q:'x', PRESSPULL:'x', F:'fil', FILLET:'fil', R:'fil', CHA:'cha', CHAMFER:'cha', C:'cha', MI:'mir', MIRROR:'mir', MIRROR3D:'mir' };
var NAME = { x:'押し出し', ext:'押し出し', cut:'掘る', fil:'R', cha:'面取り', mir:'鏡像', sk:'スケッチ', pp:'押し引き' };

export function create(ctx){
  // ctx：{ box, mod（zumen-3d.js）, getDef(), getM(), setOps(ops), prompt(s), buf(s), panel(html), onChange() }
  var V = ctx.mod.create(ctx.box), cam = V.cam, scene = V.scene, dom = V.dom;
  var st = { cmd:null, phase:null, face:null, edges:[], xF:[], buf:'', last:null, sel:-1, undo:[], redo:[], hover:null, at:null, skShow:true };
  // at（v0.9.168・Fusion の タイムラインの 印）：null＝最後まで。数＝はじめの at 個の 手順 だけで 3D を 出し、新しい 手順は そこに 入る。保存は しない（図・保存は いつも 最後まで）
  var over = new THREE.Group(); over.renderOrder = 10; scene.add(over);
  var EDG = null;   // 辺の 一覧（three の 点の 列＋CAD の まん中）
  // 3D に スケッチを 出す／隠す（v0.9.168 本人「3D モデル上に スケッチも 表示する スイッチ」）
  var eyeB = document.createElement('button'); eyeB.className = 'e3eye on'; eyeB.title = '3D の 上に スケッチ（橙の 線）を 出す／隠す。手順の 行の 👁 で 1 つずつ も'; eyeB.textContent = '👁 スケッチ 表示';
  eyeB.onclick = function(){ st.skShow = !st.skShow; eyeB.classList.toggle('on', st.skShow); st.rh = null; drawSel(); ctx.prompt(st.skShow ? 'スケッチを 出します' : 'スケッチを 隠しました'); };
  ctx.box.appendChild(eyeB);

  function ops(){ var c = ctx.getDef().components[0], v = c && c.shape && c.shape.views; return (v && v.ops) || []; }
  function view(){ var c = ctx.getDef().components[0]; return c && c.shape && c.shape.views; }
  function info(){ return ctx.mod.occShape(mv()); }
  // 戻した 所（st.at）までの 形の モデル（下見で 手順を 1 つ 入れて いる ときは その 分 も）
  function pv(){ return !!(st.cha || st.x && st.x.edit == null && !st.x.none); }
  function atN(){ if (st.at == null) return null; var n = st.at + (pv() ? 1 : 0); return n >= ops().length ? null : n; }
  function mv(){ var m = ctx.getM(), n = atN(); if (n == null || !m || !m.comps || !m.comps[0] || !m.comps[0].views) return m; var c = m.comps[0], v = Object.assign({}, c.views, { ops:(c.views.ops || []).slice(0, n) });
    if (!v.ops.length) delete v.ops; return Object.assign({}, m, { comps:[Object.assign({}, c, { views:v })].concat(m.comps.slice(1)) }); }
  function posOf(L){ return st.at == null || st.at > L.length ? L.length : st.at; }
  function pos(){ return posOf(ops()); }
  function insAt(L, op){ var p = st.at == null || st.at > L.length ? L.length : st.at; return L.slice(0, p).concat([op], L.slice(p)); }
  // 手順を 1 つ 入れる（戻して いれば その 所・印も 1 つ 先へ）。label の # は 手順の 番号
  function put1(op, label){ var p = pos(), L = ops().slice(); L.splice(p, 0, op); if (!apply(L, label.replace('#', p + 2), p)) return -1; if (st.at != null) { st.at++; if (st.at >= ops().length) st.at = null; build(); panel(); } return p; }
  function toCad(p, I){ return [p.x, I.zf - p.z, p.y - I.y0]; }
  function toThree(q, I){ return new THREE.Vector3(q[0], q[2] + I.y0, I.zf - q[1]); }
  function r1(x){ return Math.round(x * 10) / 10; }
  function num(x){ return typeof x === 'number' ? r1(x) : x; }
  function ev(x){ var m = ctx.getM(); try { return ctx.mod.evalNum ? ctx.mod.evalNum(x, m.W, m.D, m.H) : +x; } catch (e) { return NaN; } }

  function build(){ V.build(mv(), true); EDG = null; if (kb) kb.stale(); clearOver(); drawSel(); }
  // 手順を 入れ替える：先に CAD で 作れるか 試し、作れなければ 戻して 理由を 出す
  function apply(next, label, own){ return applyV(function(v){ v.ops = next; }, label, own); }
  // 作れるか 試す（v0.9.168）：前の 手順を 直して あとの 手順が 作れなく なった ときは その 手順に bad（理由）を 付けて とばし、続ける（Fusion の タイムラインの 赤）。
  //   own＝この 手順は 作れないと だめ（入れた・直した 手順）。bad は 毎回 付け直す（直せば また 使える）
  function tryBuild(v, own){ var L = v.ops || [], nb = 0; L.forEach(function(o){ if (o) delete o.bad; });
    for (var g = 0; g <= L.length; g++) { putV(v); try { ctx.mod.occTry(ctx.refreshM()); return nb; }
      catch (e) { var j = e && e.op; if (typeof j !== 'number' || j === own || !L[j]) throw e; L[j].bad = String(e && e.message || e).replace(/^手順 \d+ が 作れない：/, '') || '作れない'; nb++; } }
    throw new Error('手順が 作れません'); }
  // views を 変える（手順・図の 穴）：先に CAD で 作れるか 試す。戻すは views まるごと（v0.9.135：面の 削除で 図の 穴も 消す ため）
  function snap(){ return JSON.parse(JSON.stringify(view())); }
  function putV(v){ if (v.ops && !v.ops.length) delete v.ops; ctx.getDef().components[0].shape.views = v; }
  // 戻す 分（v0.9.237）：形（views）と 大きさ（params）・鍵・加工の 文を まるごと（言葉で直す は 大きさも 変える）
  function snapU(){ var d = ctx.getDef(); return JSON.parse(JSON.stringify({ v:view(), p:d.params || {}, l:d.lock || null, k:d.kakou == null ? null : d.kakou })); }
  function restU(u, quiet){ var d = ctx.getDef(), a = !quiet && kb ? kb.marks() : null; u = JSON.parse(JSON.stringify(u)); d.params = u.p; if (u.l) d.lock = u.l; else delete d.lock; if (u.k != null) d.kakou = u.k; else delete d.kakou; putV(u.v); ctx.refreshM(); if (a && ctx.texts) ctx.texts(kb.pairs(a, kb.marks())); }
  function applyV(fn, label, own){
    if (kb && !kb.busy()) kb.settle();
    var prevU = snapU(), prev = snap(), v = snap(), nb = 0; fn(v);
    try { nb = tryBuild(v, own); }
    catch (e) { putV(prev); ctx.refreshM(); ctx.prompt('⚠ ' + (e && e.message || e)); return false; }
    if (nb && label) label += '（作れなく なった 手順 ' + nb + ' 個は 赤 ⚠ で とばして います）';
    if (kb && kb.busy()) { st.pick = null; ctx.refreshM(); build(); return true; }   // 言葉で直す の 直しの 間：戻す 分は まとめて 1 つ
    st.undo.push(prevU); st.redo = []; st.pick = null;
    ctx.refreshM(); build(); ctx.onChange(); panel(); if (label) ctx.prompt(label); return true;
  }
  // n＝いくつ 戻すか（言葉で直す の［元に戻す］。まとめて 戻す ときは 2D の 寸法の 直しも 1 回で）。kid＝言葉で直す の やりとりの 番号
  function undo(n){ if (kb && kb.on()) { kb.no(); return; } n = n > 0 ? n : 1; if (!st.undo.length) return; var a = n > 1 && kb ? kb.marks() : null;
    while (n-- > 0 && st.undo.length) { var u0 = st.undo.pop(), r0 = snapU(); if (u0.kid) r0.kid = u0.kid; if (u0.pt) { r0.pt = u0.pt; kb.patch(u0.pt, -1); } st.redo.push(r0); restU(u0, !!a); }
    if (a && ctx.texts) ctx.texts(kb.pairs(a, kb.marks())); st.pick = null; ctx.refreshM(); build(); ctx.onChange(); panel(); if (kb) kb.show(); ctx.prompt('元に 戻しました'); }
  function redo(){ if (!st.redo.length || kb && kb.on()) return; var u0 = st.redo.pop(), r0 = snapU(); if (u0.kid) r0.kid = u0.kid; if (u0.pt) { r0.pt = u0.pt; kb.patch(u0.pt, 1); } st.undo.push(r0); restU(u0); st.pick = null; ctx.refreshM(); build(); ctx.onChange(); panel(); if (kb) kb.show(); }

  // ── 選ぶ（面・辺） ──
  var ray = new THREE.Raycaster();
  function ndc(e){ var r = dom.getBoundingClientRect(); return new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); }
  function mesh(){ var g = V.group(), m = null; if (g) g.traverse(function(o){ if (!m && o.isMesh) m = o; }); return m; }
  function pickFace(e){
    var me = mesh(), I = info(); if (!me || !I) return null; ray.setFromCamera(ndc(e), cam); var h = ray.intersectObject(me, false)[0]; if (!h || !h.face) return null;
    var n3 = h.face.normal.clone(), p = toCad(h.point, I), n = [n3.x, -n3.z, n3.y];
    for (var k = 0; k < 3; k++) if (Math.abs(n[k]) > 0.9986) { n = [0, 0, 0]; n[k] = Math.sign(n3.getComponent([0, 2, 1][k]) * (k === 1 ? -1 : 1)); }   // 3° 以内は 軸に そろえる
    // CAD の 面（三角の 番号 → 面）：平らか・その 面の 三角
    var k = -1, ti = h.faceIndex * 3; (I.fg || []).forEach(function(g, j){ if (ti >= g.start && ti < g.start + g.count) k = j; });
    var fc = k >= 0 ? I.shape.faces[k] : null, flat = fc ? fc.geomType === 'PLANE' : true;
    return { p:p, n:n, tri:h.face, pt:h.point, fg:k >= 0 ? I.fg[k] : null, fk:k, flat:flat };
  }
  function edges(){
    if (EDG) return EDG; var I = info(); if (!I) return [];
    EDG = I.shape.edges.map(function(e){ var P = []; for (var i = 0; i <= 24; i++) { var q = e.pointAt(i / 24); P.push(toThree([q.x, q.y, q.z], I)); try { q.delete && q.delete(); } catch (er) {} }
      var m = e.pointAt(0.5), mid = [m.x, m.y, m.z]; try { m.delete && m.delete(); } catch (er) {} return { P:P, mid:mid }; });
    return EDG;
  }
  function pickEdge(e){
    var r = dom.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, best = null, bd = 9;
    edges().forEach(function(ed, i){ var S = ed.P.map(function(p){ var v = p.clone().project(cam); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, v.z]; });
      for (var k = 0; k + 1 < S.length; k++) { var a = S[k], b = S[k + 1]; if (a[2] > 1 || b[2] > 1) continue; var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((mx - a[0]) * dx + (my - a[1]) * dy) / L)) : 0;
        var d = Math.hypot(a[0] + dx * t - mx, a[1] + dy * t - my); if (d < bd) { bd = d; best = i; } } });
    return best;
  }

  // ── 重ねて 出す（選んだ 面・辺・形の 下見） ──
  function clearOver(){ while (over.children.length) { var o = over.children.pop(); if (o.geometry) o.geometry.dispose(); } }
  function lineOf(P, col){ var g = new THREE.BufferGeometry().setFromPoints(P), l = new THREE.Line(g, new THREE.LineBasicMaterial({ color:col, depthTest:false, transparent:true })); l.renderOrder = 11; return l; }
  // 太い 線（言葉で直す の 指した 辺・候補。WebGL の 線は 1 px なので 筒で）
  function fat(P, col){ var b = new THREE.Box3().setFromPoints(edges().reduce(function(a, e){ return a.concat([e.P[0], e.P[24]]); }, [])), d = b.min.distanceTo(b.max) * 0.0035, m = new THREE.MeshBasicMaterial({ color:col, depthTest:false, transparent:true });
    var o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 32, d, 6, false), m); o.renderOrder = 11; over.add(o); }
  function faceHi(f, col){
    var me = mesh(); if (!me) return; var pos = me.geometry.attributes.position, idx = me.geometry.index, N = f.tri.normal, d0 = N.dot(f.pt), out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
    if (f.fg) { for (var j = f.fg.start; j < f.fg.start + f.fg.count; j++) { a.fromBufferAttribute(pos, idx.getX(j)); out.push(a.x, a.y, a.z); } }   // その CAD の 面の 三角 そのまま
    else for (var i = 0; i < idx.count; i += 3) { a.fromBufferAttribute(pos, idx.getX(i)); b.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
      nn.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize(); if (nn.dot(N) < 0.9995 || Math.abs(N.dot(a) - d0) > 0.05 || Math.abs(N.dot(b) - d0) > 0.05) continue;
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color:col == null ? 0x1e88e5 : col, transparent:true, opacity:col == null ? 0.28 : 0.45, depthTest:false, side:THREE.DoubleSide })); m.renderOrder = 10; over.add(m);
  }
  function frame(f){ var n = f.n, x = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : norm(cross([0, 0, 1], n)); return { x:x, y:cross(n, x) }; }
  function cross(a, b){ return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a){ var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function dot(a, b){ return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function shapeHi(f, sk){
    if (Array.isArray(sk)) { sk.forEach(function(k){ shapeHi(f, k); }); return; }
    var I = info(); if (!I || !sk) return; var F = frame(f), o = f.o3, P = [], at = function(u, v){ return toThree([o[0] + F.x[0] * u + F.y[0] * v, o[1] + F.x[1] * u + F.y[1] * v, o[2] + F.x[2] * u + F.y[2] * v], I); };
    if (sk.k === 'circ') for (var i = 0; i <= 48; i++) { var t = i / 48 * Math.PI * 2; P.push(at(ev(sk.c[0]) + ev(sk.r) * Math.cos(t), ev(sk.c[1]) + ev(sk.r) * Math.sin(t))); }
    else if (sk.k === 'poly') { sk.pts.concat([sk.pts[0]]).forEach(function(q){ P.push(at(ev(q[0]), ev(q[1]))); }); }
    else { var cu = ev(sk.c[0]), cv = ev(sk.c[1]), w = ev(sk.w) / 2, h = ev(sk.h) / 2; [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]].forEach(function(q){ P.push(at(cu + q[0], cv + q[1])); }); }
    over.add(lineOf(P, 0xe65100));
  }
  function drawSel(){
    clearOver(); if (st.face) { faceHi(st.face); if (st.sk) shapeHi(st.face, st.sk); if (st.skL) shapeHi(st.face, st.skL); } else if (st.pick) faceHi(st.pick);
    if ((st.phase === 'xFace' || st.phase === 'reFace') && st.xF.length) st.xF.forEach(function(f){ if (f.fg) faceHi(f); });   // 選んで いる 面（v0.9.176）
    skLines(); if (st.cha) chaHandles(); if (st.x) xHandles();
    if (st.edges.length) { var E = edges(); st.edges.forEach(function(i){ if (E[i]) over.add(lineOf(E[i].P, 0xff6d00)); }); }
    if (st.hover != null && st.edges.indexOf(st.hover) < 0) { var E2 = edges(); if (E2[st.hover]) over.add(lineOf(E2[st.hover].P, 0xffb74d)); }
    if (kb) kb.draw();   // 言葉で直す：指した 所・候補・変わった 面
  }

  // ── スケッチ（v0.9.136）：面を 押す → 2D の 図の 画面で その 面を まっすぐ 見て 線・円弧・円・四角で かく（2D と 同じ 道具・スナップ・数）──
  // 面の 上に ある 辺（立体の 辺の うち 面から 0.2 mm 以内）を 参照の 線に して 渡す。u＝面の 横・v＝面の 縦（pl.x と n×x）
  function plFrame(pl){ var o = pl.o.map(ev), n = pl.n, x = pl.x; return { o:o, n:n, x:x, y:cross(n, x) }; }
  function planeOutline(pl){
    var I = info(); if (!I) return []; var F = plFrame(pl), out = [];
    I.shape.edges.forEach(function(e){ var P = [], ok = true; for (var i = 0; i <= 24 && ok; i++) { var q = e.pointAt(i / 24), d = [q.x - F.o[0], q.y - F.o[1], q.z - F.o[2]]; try { q.delete && q.delete(); } catch (er) {}
        if (Math.abs(dot(d, F.n)) > 0.2) ok = false; else P.push([dot(d, F.x), dot(d, F.y)]); } if (ok) out.push(P); });
    return out;
  }
  // モデルの 頂点（v0.9.233 本人「モデルの 頂点を スナップで 選択できる ように」）：立体の 辺の 端を スケッチの 面に まっすぐ 写す。[u, v, 面の 上なら 1]
  // 外す もの：輪に なった 辺（円）の つなぎ目・細かい 線で できた 曲線の 途中の 点（8 mm より 短い 辺が 少しだけ 曲がって 続く 所）・別の 面の R の 始まりなど なめらかに 続く 所（多すぎて 面の 角や 中点を じゃま する）
  function planeVerts(pl){
    var I = info(); if (!I) return []; var F = plFrame(pl), M = {}, seam = {}, key = function(q){ return q.map(function(x){ return Math.round(x * 20); }).join(','); };
    I.shape.edges.forEach(function(e){
      var at = function(t){ var q = e.pointAt(t), a = [q.x, q.y, q.z]; try { q.delete && q.delete(); } catch (er) {} return a; }, a = at(0), b = at(1), L; try { L = e.length; } catch (er) { L = Infinity; }
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01) { seam[key(a)] = 1; return; }
      [[a, at(0.02)], [b, at(0.98)]].forEach(function(x){ var d = [0, 1, 2].map(function(k){ return x[1][k] - x[0][k]; }), n = Math.hypot(d[0], d[1], d[2]) || 1, k = key(x[0]); (M[k] = M[k] || { p:x[0], ds:[] }).ds.push({ d:d.map(function(v){ return v / n; }), L:L }); }); });
    var out = [], seen = {};
    Object.keys(M).forEach(function(k){ if (seam[k]) return; var m = M[k], ds = m.ds;
      var r = [0, 1, 2].map(function(x){ return m.p[x] - F.o[x]; }), u = dot(r, F.x), v = dot(r, F.y), on = Math.abs(dot(r, F.n)) <= 0.2 ? 1 : 0, uk = Math.round(u * 20) + ',' + Math.round(v * 20);
      if (!on && ds.filter(function(x){ return x.L < 8; }).length > 1) return;   // 別の 面の 細かい 飾り
      for (var i = 0; i < ds.length; i++) for (var j = i + 1; j < ds.length; j++) { var c = -dot(ds[i].d, ds[j].d); if (c > 0.966 && (!on || ds[i].L < 8 && ds[j].L < 8 && c < 0.99993)) return; }
      if (seen[uk]) { if (on && !seen[uk][2]) { seen[uk][0] = u; seen[uk][1] = v; seen[uk][2] = 1; } return; }
      out.push(seen[uk] = [u, v, on]); });
    return out;
  }
  function faceName(n){ var a = [[2, 1, '上の 面'], [2, -1, '下の 面'], [1, -1, '正面'], [1, 1, '背面'], [0, 1, '右の 面'], [0, -1, '左の 面']]; for (var i = 0; i < a.length; i++) if (n[a[i][0]] * a[i][1] > 0.999) return a[i][2]; return '斜めの 面'; }
  function sketchOf(pl, loops, title, cb, dims, en){ ctx.sketch({ title:title, outline:planeOutline(pl), verts:planeVerts(pl), loops:(loops || []).map(function(k){ return evSk(k); }), dims:dims || [], en:en || null }, cb); }
  // 面の 外形を スケッチに 残す（囲まれた 所を 作る 線・v0.9.168）：0.01 mm に まるめ、同じ 所に 続く 点は 1 つ
  function olOf(pl){ var r2 = function(x){ return Math.round(x * 100) / 100; }; return planeOutline(pl).map(function(P){ var o = []; P.forEach(function(q){ var a = [r2(q[0]), r2(q[1])], b = o[o.length - 1]; if (!b || Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) o.push(a); }); return o; }).filter(function(P){ return P.length > 1; }); }   // dims＝スケッチの 寸法（v0.9.154・op.skd）
  function evSk(k){ if (k.k === 'circ') return { k:'circ', c:[ev(k.c[0]), ev(k.c[1])], r:ev(k.r), hole:k.hole };
    if (k.k === 'rect') { var cu = ev(k.c[0]), cv = ev(k.c[1]), w = ev(k.w) / 2, h = ev(k.h) / 2; return { k:'poly', pts:[[cu - w, cv - h], [cu + w, cv - h], [cu + w, cv + h], [cu - w, cv + h]], hole:k.hole }; }
    return { k:'poly', pts:k.pts.map(function(q){ return [ev(q[0]), ev(q[1])]; }), hole:k.hole }; }

  // ── コマンド ──
  function start(c){
    if (kb && kb.busy()) return; if (kb) kb.settle();
    if (st.phase === 'skOp' && (c === 'ext' || c === 'cut')) { st.cmd = c; st.phase = 'depth'; ctx.tool(c); ctx.prompt(NAME[c] + '：' + (c === 'ext' ? '高さ' : '深さ') + '（T＝貫通）<' + (st.dLast || 10) + '>'); return; }
    if (c === 'ext' || c === 'pp') c = 'x'; else if (c === 'cut') c = 'xc';   // 前の ボタン・コマンド名（v0.9.148 で 1 つに）
    if (c === 'del') { if (st.pick) delFace(); else { st.cmd = null; ctx.prompt('面の 削除：消したい 面を 押して から［面の 削除］か Delete'); } return; }
    st.cmd = c; st.face = null; st.sk = null; st.edges = []; st.xF = []; st.buf = ''; ctx.buf(''); st.last = c; st.pick = null; ctx.tool(c); drawSel();
    if (c === 'sk') { st.phase = 'skFace'; ctx.prompt('スケッチ：かく 面（平らな 面）を 押して ください'); return; }
    if (c === 'x' || c === 'xc') { st.cmd = 'x'; st.xNeg = c === 'xc'; ctx.tool('x'); st.phase = 'xFace'; ctx.prompt('押し出し：動かす 平らな 面 か 残った スケッチ（橙の 線）を 押して ください（Shift／Ctrl＋クリックで 面を いくつも → Enter・形を 足す／掘る ときは［✎ スケッチ］で かいて から）'); return; }
    if (c === 'pp') { st.phase = 'ppFace'; ctx.prompt('押し引き：出す／引っ込める 面（平らな 面）を 押して ください'); return; }
    if (c === 'ext' || c === 'cut') { st.phase = 'face'; ctx.prompt(NAME[c] + '：面を 押して ください'); }
    else if (c === 'fil' || c === 'cha') { st.phase = 'edges'; ctx.prompt(NAME[c] + '：辺を 押して 選ぶ（もう 一度 押すと 外す）→ Enter'); }
    else if (c === 'mir') { var L = ops(); if (!L.length) { ctx.prompt('鏡像：先に 押し出し・掘る・R などの 手順を 作って ください'); end(); return; }
      st.phase = 'mirAxis'; var k = st.sel >= 0 && st.sel < pos() ? st.sel : pos() - 1; if (k < 0) { ctx.prompt('鏡像：戻した 所より 前に 手順が ありません'); end(); return; } st.mirOf = k;
      ctx.prompt('鏡像（手順 ' + (k + 2) + ' を もう 1 つ）：Enter＝左右（中心で）／F＝前後（奥行の 中心で）'); }
  }
  function end(msg){ tlClose(); st.xF = []; st.hover = null; if (st.phase === 'reFace' || st.phase === 'reEdges') { st.at = st.reAt0 != null && st.reAt0 < ops().length ? st.reAt0 : null; st.phase = null; build(); panel(); } if (st.cha) chaRestore(); if (st.x) { var xa = st.x.at0, xe = st.x.edit; xRestore(); if (xe != null) { st.at = xa != null && xa < ops().length ? xa : null; build(); panel(); } } st.cmd = null; st.phase = null; st.face = null; st.sk = null; st.skL = null; st.edges = []; st.buf = ''; ctx.buf(''); ctx.tool(null); drawSel(); ctx.prompt(msg || 'コマンド：'); }
  function faceRef(f){
    // 面の 原点：面の 上で 原点に いちばん 近い 点（軸の 面は 0・D・H を 式で）。形の 中心は その 面の 横・縦
    var n = f.n, dd = dot(n, f.p), o3 = [n[0] * dd, n[1] * dd, n[2] * dd], m = ctx.getM(), F = frame(f), rel = [f.p[0] - o3[0], f.p[1] - o3[1], f.p[2] - o3[2]];
    var o = o3.map(function(v, k){ if (Math.abs(n[k]) !== 1) return r1(v); var L = [m.W, m.D, m.H][k], nm = ['W', 'D', 'H'][k];
      if (Math.abs(v) < 0.05) return 0; if (k > 0 && Math.abs(v - L) < 0.05) return nm; if (k === 0 && Math.abs(Math.abs(v) - L / 2) < 0.05) return (v < 0 ? '-' : '') + 'W/2'; return r1(v); });
    // 中心は 1 mm に まるめ、真ん中の 線（左右 中心）から 8 mm 以内は 0 に（石の 穴は 真ん中が 多い）
    var u = Math.round(dot(rel, F.x)), vv = Math.round(dot(rel, F.y)); if (Math.abs(n[0]) < 0.5 && Math.abs(u + o3[0] * F.x[0]) < 8) u = -Math.round(o3[0] * F.x[0]);
    f.o3 = o3; return { pl:{ o:o, x:F.x.map(r1v), n:n.map(r1v) }, u:u, v:vv };
  }
  function r1v(x){ return Math.round(x * 1e6) / 1e6; }
  function parseShape(t){
    t = String(t || '').replace(/[，、]/g, ',').replace(/\s/g, '').toLowerCase(); var m;
    if ((m = t.match(/^(?:c|φ|⌀|r)?(\d+(?:\.\d+)?)$/))) { var d = +m[1]; return t[0] === 'r' ? { k:'circ', r:d } : { k:'circ', r:d / 2 }; }
    if ((m = t.match(/^(\d+(?:\.\d+)?)[,x×*](\d+(?:\.\d+)?)$/))) return { k:'rect', w:+m[1], h:+m[2] };
    return null;
  }
  function enter(){
    var t = st.buf.trim(); st.buf = ''; ctx.buf('');
    if (!st.cmd) { var c = CMD[t.toUpperCase()]; if (c) { start(c); return true; } if (!t && st.last) { start(st.last); return true; } return !!t; }
    if (st.phase === 'reFace') { reFaceDone(); return true; }
    if (st.phase === 'reEdges') { reEdgeDone(); return true; }
    if (st.phase === 'xFace' && st.xF.length) { xOpenFaces(); return true; }
    if (st.phase === 'face' || st.phase === 'skFace' || st.phase === 'ppFace' || st.phase === 'xFace') { if (!t) end(); return true; }
    if (st.phase === 'xDlg') { var xx = st.x; if (t) { var tt = t.replace(/[＋]/g, '+').replace(/[－ー−]/g, '-').replace(/\s/g, '');
        if (/^t/i.test(tt)) { xx.thru = true; xx.mode = 'cut'; xx.d = -Math.abs(xx.d); } else { var xv = parseFloat(tt); if (!isFinite(xv) || !xv) { ctx.prompt('押し出し：距離を 打って Enter（＋外へ・−中へ・T＝貫通）'); return true; }
          xx.thru = false; xx.d = /^[+-]/.test(tt) ? xv : (xx.d < 0 ? -1 : 1) * Math.abs(xv); }
        xPrev(true); } xOk(); return true; }
    if (st.phase === 'skOp') { if (/^e/i.test(t)) start('ext'); else if (!t || /^c/i.test(t)) start('cut'); return true; }
    if (st.phase === 'shape') { var s = parseShape(t || st.shapeLast); if (!s) { ctx.prompt('形：円は 直径（60・R30）、四角は 幅,高さ（100,50）を 打って Enter'); return true; }
      st.shapeLast = t || st.shapeLast; s.c = [st.ref.u, st.ref.v]; st.sk = s; drawSel(); st.phase = 'depth';
      ctx.prompt(NAME[st.cmd] + '：' + (st.cmd === 'ext' ? '高さ' : '深さ') + '（T＝貫通）<' + (st.dLast || 10) + '>'); return true; }
    if (st.phase === 'depth') { var d = t ? (/^t/i.test(t) ? 'thru' : parseFloat(t)) : (st.dLast || 10); if (d !== 'thru' && !(d > 0)) { ctx.prompt('数を 打って ください（T＝貫通）'); return true; }
      if (d !== 'thru') st.dLast = d; var op = { t:st.cmd, pl:st.ref.pl, sk:st.skL ? st.skL : [st.sk], d:d };
      if (put1(op, NAME[st.cmd] + 'を 手順 # に 入れました（スペース で もう 一度）') >= 0) { st.cmd = null; st.phase = null; st.face = null; st.sk = null; st.skL = null; ctx.tool(null); drawSel(); } return true; }
    if (st.phase === 'ppDist') { var dd = t ? parseFloat(t) : (st.ppLast || 10); if (!isFinite(dd) || !dd) { ctx.prompt('距離を 打って ください（＋で 出す・−で 引っ込める）'); return true; } st.ppLast = dd;
      var opp = { t:'pp', pl:st.ref.pl, c:st.ppC, d:dd, nm:faceName(st.face.n) };
      if (put1(opp, NAME.pp + ' ' + (dd > 0 ? '出す ' : '引っ込める ') + Math.abs(dd) + ' を 手順 # に 入れました（スペース で もう 一度）') >= 0) { st.cmd = null; st.phase = null; st.face = null; ctx.tool(null); drawSel(); } return true; }
    if (st.phase === 'edges' && st.cmd === 'cha' && st.edges.length) { chaOpen(); return true; }
    if (st.phase === 'chaDlg') { if (t) { var mc = t.replace(/[，、]/g, ',').replace(/[＜]/g, '<').replace(/^c/i, '').match(/^(\d+(?:\.\d+)?)(?:[,x×*](\d+(?:\.\d+)?)|<(\d+(?:\.\d+)?))?$/);
        if (!mc) { ctx.prompt('面取り：10（同じ距離）・10,5（2 つの距離）・10<30（距離と角度）と 打って Enter'); return true; }
        var c0 = st.cha; c0.r = +mc[1]; if (mc[2]) { c0.k = 'two'; c0.r2 = +mc[2]; } else if (mc[3]) { c0.k = 'ang'; c0.a = +mc[3]; } else c0.k = 'eq'; }
      chaOk(); return true; }
    if (st.phase === 'edges') { if (!st.edges.length) { end(); return true; } st.phase = 'size'; ctx.prompt(NAME[st.cmd] + '：' + (st.cmd === 'fil' ? 'R の 大きさ' : '面取りの 大きさ（C）') + ' <' + (st.rLast || 10) + '>'); return true; }
    if (st.phase === 'size') { var r = t ? parseFloat(t.replace(/^[rc]/i, '')) : (st.rLast || 10); if (!(r > 0)) { ctx.prompt('数を 打って ください'); return true; } st.rLast = r;
      var E = edges(), op2 = { t:st.cmd, e:st.edges.map(function(i){ return { p:E[i].mid.map(r1v) }; }), r:r };
      if (put1(op2, NAME[st.cmd] + ' ' + r + ' を 手順 # に 入れました') >= 0) { st.cmd = null; st.phase = null; st.edges = []; ctx.tool(null); drawSel(); } return true; }
    if (st.phase === 'mirAxis') { var fb = /^f/i.test(t), L3 = ops().slice(); L3.splice(st.mirOf + 1, 0, fb ? { t:'mir', n:[0, 1, 0], o:[0, 'D/2', 0] } : { t:'mir', n:[1, 0, 0] });
      if (apply(L3, '鏡像（' + (fb ? '前後' : '左右') + '）を 入れました', st.mirOf + 1)) { if (st.at != null && st.mirOf < st.at) { st.at++; if (st.at >= ops().length) st.at = null; build(); panel(); } st.cmd = null; st.phase = null; ctx.tool(null); } return true; }
    return false;
  }
  function click(e){
    if (kb && (kb.busy() || kb.click(e))) return;   // 言葉で直す：［◎ 指す］の 間
    if (st.phase === 'xDlg' && st.x && st.x.kind === 'sk') { var hr = regHit(e, st.x.si); if (hr) xSelReg(hr.r); return; }   // 囲まれた 所を 押す（v0.9.168）
    var addK = e.shiftKey || e.ctrlKey || e.metaKey;
    if (st.phase === 'xDlg' && st.x && st.x.kind === 'face') { xFaceToggle(e); return; }   // 矢印が 出た あとも 面を 足す・外す（v0.9.176）
    if (st.phase === 'reFace') { var rf2 = pickFace(e); if (!rf2) return; if (!rf2.flat || !(rf2.fk >= 0)) { ctx.prompt('平らな 面を 押して ください'); return; }
      var it2 = faceIt(rf2); if (addK) { selToggle(it2); panel(); ctx.prompt('手順 ' + (st.reI + 2) + ' の 面：' + st.xF.length + ' 面（Shift／Ctrl＋クリックで 足す・外す）→ Enter'); return; }
      if (!st.xF.some(function(f){ return f.fk === it2.fk; })) st.xF = [it2]; reFaceDone(); return; }
    if (!st.cmd) { var pf = pickFace(e); st.pick = pf && pf.fg ? pf : null; drawSel();   // コマンド なしで 面を 押す＝選ぶ（Fusion と 同じ：Delete で 面の 削除）
      ctx.prompt(st.pick ? '面を 選びました：Delete で 消す（その 面を 作った 手順・穴を 消して 埋める）／Esc で やめる' : 'コマンド：'); return; }
    if (st.phase === 'skFace') { var f0 = pickFace(e); if (!f0) return; if (!f0.flat) { ctx.prompt('スケッチは 平らな 面に かきます。平らな 面を 押して ください'); return; }
      var rf = faceRef(f0); ctx.prompt('スケッチ中：左の 線・円弧・四角・円で 閉じた 形を かいて［✓ スケッチ 終了］');
      var ol0 = olOf(rf.pl);
      sketchOf(rf.pl, [], faceName(f0.n), function(loops, dims, en){ if (!loops) { end('スケッチを やめました'); return; } if (!(en && en.length) && !loops.length) { end('スケッチに 何も かいて いません'); return; }
        var sop = { t:'sk', id:'s' + Date.now().toString(36), pl:rf.pl, sk:loops, nm:faceName(f0.n) }; if (en && en.length) { sop.en = en; sop.ol = ol0; } if (dims && dims.length) sop.skd = dims;   // スケッチを 手順に 残す（v0.9.149）・かいた 線 en と 面の 外形 ol（v0.9.168）
        var ps = put1(sop, 'スケッチを 手順 # に 入れました'); if (ps < 0) { end(); return; }
        st.cmd = 'x'; st.xNeg = false; ctx.tool('x'); xFromSk(ps); }); return; }
    if (st.phase === 'xFace') { if (!addK && !st.xF.length) { var rh = regHit(e); if (rh) { var Lr = ops(); xFromSk(rh.i, [regsOf(Lr[rh.i])[rh.r].seed]); return; } var si = skPick(e); if (si >= 0) { xFromSk(si); return; } }
      var fx = pickFace(e); if (!fx) return; if (!fx.flat || !(fx.fk >= 0)) { ctx.prompt('押し出しは 平らな 面です。平らな 面を 押して ください（曲面は［✎ スケッチ］）'); return; }
      var itx = faceIt(fx); if (addK) { selToggle(itx); ctx.prompt('押し出し：面 ' + st.xF.length + ' つ（Shift／Ctrl＋クリックで 足す・外す）→ Enter か 面を 押す'); return; }   // 面を いくつも（v0.9.176）
      if (!st.xF.some(function(f){ return f.fk === itx.fk; })) st.xF.push(itx); xOpenFaces(); return; }
    // 押し引き（v0.9.137）：押した 面の まん中を 覚える（形が 変わっても その 平面で いちばん 近い 面を 押す）
    if (st.phase === 'ppFace') { var fp = pickFace(e); if (!fp) return; if (!fp.flat || !(fp.fk >= 0)) { ctx.prompt('押し引きは 平らな 面です。平らな 面を 押して ください'); return; }
      var rp = faceRef(fp), I2 = info(), q = I2.shape.faces[fp.fk].center, Fp = plFrame(rp.pl), dq = [q.x - Fp.o[0], q.y - Fp.o[1], q.z - Fp.o[2]];
      st.face = fp; st.ref = rp; st.ppC = [r1(dot(dq, Fp.x)), r1(dot(dq, Fp.y))]; st.phase = 'ppDist'; st.pick = { fg:fp.fg, tri:fp.tri, pt:fp.pt }; drawSel();
      ctx.prompt('押し引き（' + faceName(fp.n) + '）：距離 ― ＋で 出す・−で 引っ込める <' + (st.ppLast || 10) + '>'); return; }
    if (st.phase === 'face') { var f = pickFace(e); if (!f) return; st.face = f; st.ref = faceRef(f); st.phase = 'shape'; drawSel();
      ctx.prompt((!f.flat ? '（曲面です：押した 所に 接する 平らな 面に かきます）' : '') + NAME[st.cmd] + '：形 ― 円は 直径（60・R30）、四角は 幅,高さ（100,50）を 打って Enter（中心＝押した 所・あとで 右で 直せる）' + (st.shapeLast ? ' <' + st.shapeLast + '>' : '')); return; }
    if (st.phase === 'edges' || st.phase === 'reEdges') { var i = pickEdge(e); if (i == null) return; var k = st.edges.indexOf(i); if (k >= 0) st.edges.splice(k, 1); else st.edges.push(i); drawSel();
      if (st.phase === 'reEdges') { panel(); ctx.prompt('手順 ' + (st.reI + 2) + ' の 辺：' + st.edges.length + ' 本（押すと 足す・外す）→ Enter か［✓ 決める］'); return; }
      ctx.prompt(NAME[st.cmd] + '：辺 ' + st.edges.length + ' 本（続けて 押す・Enter で 次へ）'); return; }
  }
  var down = null;
  dom.addEventListener('pointerdown', function(e){ if (e.button === 0) down = [e.clientX, e.clientY]; });
  dom.addEventListener('pointerup', function(e){ if (e.button !== 0 || !down) return; var mv = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (mv < 5) click(e); });
  dom.addEventListener('pointermove', function(e){ if (st.phase !== 'edges' && st.phase !== 'reEdges' || e.buttons) return; var i = pickEdge(e); if (i !== st.hover) { st.hover = i; drawSel(); } });
  dom.addEventListener('pointermove', function(e){ if (e.buttons || st.xDrag || st.chaDrag) return; var on = st.phase === 'xFace' || st.phase === 'xDlg' && st.x && st.x.kind === 'sk';   // 囲まれた 所を 薄い 青で（v0.9.168）
    var h = on ? (st.phase === 'xFace' ? regHit(e) : regHit(e, st.x.si)) : null, k = h ? h.i + ':' + h.r : ''; if (k !== (st.rhK || '')) { st.rhK = k; st.rh = h; drawSel(); } });
  dom.addEventListener('contextmenu', function(e){ e.preventDefault(); if (st.cmd) enter(); });   // 右クリック＝Enter（2D と 同じ）

  // キー：3D の 間は ここで 受ける（2D の コマンドに 渡さない）
  function key(e){
    var tg = e.target, ci = tg && tg.id === 'cmdIn'; if (tg && !ci && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return false;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { if (st.cha || st.x) { end('*キャンセル*'); return true; } e.shiftKey ? redo() : undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { redo(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (ci) st.buf = tg.value;
    if (e.key === 'Escape') { if (ci) tg.blur(); st.pick = null; end('*キャンセル*'); return true; }
    if (e.key === 'Enter' || (e.key === ' ' && !(st.phase === 'shape' && /,$/.test(st.buf)))) { if (ci) { tg.value = ''; tg.blur(); } enter(); return true; }
    if (e.key === 'Delete' && ci && !tg.value && !st.cmd && st.pick) { delFace(); return true; }   // v0.9.157：コマンド欄に 文字が 入って いない ときは Delete＝面の 削除（前は コマンド欄に 字を 打つ 所が 先に 取って いた）
    if (ci) return false;   // コマンド欄で 打って いる 文字は そのまま
    if (e.key === 'Backspace') { st.buf = st.buf.slice(0, -1); ctx.buf(st.buf); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace' && !st.buf) && !st.cmd && st.pick) { delFace(); return true; }
    if (e.key === 'Delete' && !st.cmd && st.sel >= 0) { del(st.sel); return true; }
    if (e.key.length === 1) { st.buf += e.key; ctx.buf(st.buf); return true; }
    return false;
  }

  // ── 面の 削除（Fusion の Delete Face と 同じ 使い方）──
  // CAD の 部品に「面を 消して 埋める」が 無い ので、その 面を 作った もの（手順・図の 穴／欠き）を 探して 消す。
  // 後ろの 手順から 1 つずつ 外して 作り直し、その 面が 無く なった ものが 元。元の 形（外形）の 面は 消せない
  // v0.9.155：1 つの 手順が 形を いくつも 作る とき（スケッチの 円 2 つを まとめて 掘る・R／面取りの 辺 いくつも・鏡像で もう 1 つ）は
  //   先に その 中の 1 つ だけ 外して みる（本人「選んで いない 面が 消える」：穴 1 つの 面を 消すと 両方の 穴の 掘りが 消えて いた）
  function cands(){ var c = [], L = ops(), v = view();
    for (var i = L.length - 1; i >= 0; i--) { var o = L[i]; if (!o || o.off || o.bad) continue;
      if ((o.t === 'ext' || o.t === 'cut') && o.sk) { var ks = []; o.sk.forEach(function(k, q){ if (!k.hole) ks.push(q); }); if (ks.length > 1) ks.forEach(function(q){ c.push({ k:'opk', i:i, q:q }); }); }
      if ((o.t === 'fil' || o.t === 'cha') && o.e && o.e.length > 1) o.e.forEach(function(x, q){ c.push({ k:'ope', i:i, q:q }); });
      if (o.t === 'pp' && o.fs && o.fs.length) [o].concat(o.fs).forEach(function(x, q){ c.push({ k:'opf', i:i, q:q }); });   // 押し引きの 面 1 つ（v0.9.176）
      if (o.t !== 'mir' && o.t !== 'sk' && L[i + 1] && L[i + 1].t === 'mir' && !L[i + 1].off) c.push({ k:'opm', i:i });   // 鏡像の 元の 側：写しの 側だけ 残す（写しの 側は 鏡像の 手順を 外す 候補で 出る）
      c.push({ k:'op', i:i }); }
    [['front', 'holes', '正面の 穴'], ['side', 'holes', '側面の 穴'], ['side', 'cuts', '側面の 欠き'], ['top', 'holes', '上からの 穴'], ['top', 'cuts', '上からの 欠き']].forEach(function(a){
      ((v[a[0]] && v[a[0]][a[1]]) || []).forEach(function(h, j){ c.push({ k:'v', f:a[0], a:a[1], j:j, nm:a[2] }); }); });
    return c; }
  function healed(sv, cd){ var v = JSON.parse(JSON.stringify(sv)); cd.fn(v); return v; }
  function faceN(f){ var c = f.center, m = f.normalAt(c); return [m.x, m.y, m.z]; }
  function without(sv, cd){ var v = JSON.parse(JSON.stringify(sv)); if (cd.k === 'op') { var n = cd.i + 1 < (v.ops || []).length && v.ops[cd.i + 1].t === 'mir' ? 2 : 1; v.ops.splice(cd.i, n); }
    else if (cd.k === 'opk') { var o = v.ops[cd.i], keep = o.sk.filter(function(k, q){ return q !== cd.q; }); o.sk = keep.some(function(k){ return !k.hole; }) ? keep : []; delete o.skRef; delete o.rg; }   // スケッチから 写した 形は 切り離す（スケッチは そのまま）
    else if (cd.k === 'ope') v.ops[cd.i].e = v.ops[cd.i].e.filter(function(x, q){ return q !== cd.q; });
    else if (cd.k === 'opf') { var of = v.ops[cd.i], FF = [{ pl:of.pl, c:of.c, nm:of.nm }].concat(of.fs); FF.splice(cd.q, 1); of.pl = FF[0].pl; of.c = FF[0].c; of.nm = FF[0].nm; if (FF.length > 1) of.fs = FF.slice(1); else delete of.fs; }
    else if (cd.k === 'opm') v.ops.splice(cd.i, 2, mirOp(v.ops[cd.i], v.ops[cd.i + 1]));
    else { var hp = v[cd.f][cd.a][cd.j]; v[cd.f][cd.a].splice(cd.j, 1); if (v.ops && hp && hp.pts) { var L2 = [];
        for (var t = 0; t < v.ops.length; t++) { var o = v.ops[t]; if (!ppIn(o, cd.f, hp.pts)) { L2.push(o); continue; } if (v.ops[t + 1] && v.ops[t + 1].t === 'mir') { L2.push(mirOp(o, v.ops[t + 1])); t++; } }   // 鏡像で 写して いた ときは 写しの 側だけ 残す
        v.ops = L2; } }   // その 穴の 中の 面を 押し引き した 手順も 外す（v0.9.158：残すと 同じ 高さの 別の 穴の 底を 押して しまう）
    return v; }
  // 押し引きの 面の 点が 図の 穴の 中（その 図の 向きの 面）か
  function ppIn(o, f, pts){ if (o && o.t === 'pp' && o.fs && o.fs.length) return [o].concat(o.fs).some(function(x){ return ppIn1({ t:'pp', pl:x.pl, c:x.c }, f, pts); }); return ppIn1(o, f, pts); }
  function ppIn1(o, f, pts){ if (!o || o.t !== 'pp' || !o.pl) return false; var n = o.pl.n, x = o.pl.x, ax = f === 'top' ? 2 : f === 'front' ? 1 : 0; if (Math.abs(n[ax]) < 0.99) return false;
    var y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]], c = o.c || [0, 0], u = ev(c[0]), w = ev(c[1]), O = o.pl.o.map(ev), P = [0, 1, 2].map(function(i){ return O[i] + x[i] * u + y[i] * w; });
    var q = f === 'top' ? [P[0], P[1]] : f === 'front' ? [P[0], P[2]] : [P[1], P[2]], ins = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var a = pts[i], b = pts[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins; }
    return ins; }
  // 手順を 鏡で 写した 手順に（鏡像の 元の 側を 消す とき：写しだけ 残す）。面の 縦（n×x）は 鏡で 逆に なる ので スケッチの v を 逆に
  function mirOp(op, mr){ var o = JSON.parse(JSON.stringify(op)), n = mr.n || [1, 0, 0], l2 = n[0] * n[0] + n[1] * n[1] + n[2] * n[2], mo = (mr.o || [0, 0, 0]).map(ev);
    var md = function(d){ var k = 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l2; return [d[0] - k * n[0], d[1] - k * n[1], d[2] - k * n[2]].map(r3); };
    var mp = function(q){ q = q.map(ev); return md([q[0] - mo[0], q[1] - mo[1], q[2] - mo[2]]).map(function(x, i){ return r3(x + mo[i]); }); };
    var ng = function(x){ return typeof x === 'number' ? -x : '-(' + x + ')'; };
    if (o.pl) { o.pl.o = mp(o.pl.o); o.pl.x = md(o.pl.x); o.pl.n = md(o.pl.n); }
    (o.sk || []).forEach(function(k){ if (k.c) k.c = [k.c[0], ng(k.c[1])]; if (k.pts) k.pts = k.pts.map(function(q){ return [q[0], ng(q[1])]; }).reverse(); });
    if (o.c) o.c = [o.c[0], ng(o.c[1])];
    (o.fs || []).forEach(function(f){ if (f.pl) f.pl = { o:mp(f.pl.o), x:md(f.pl.x), n:md(f.pl.n) }; if (f.c) f.c = [f.c[0], ng(f.c[1])]; });
    if (o.e) o.e.forEach(function(x){ x.p = mp(x.p); });
    delete o.skRef; delete o.rg; if (o.id) o.id = o.id + 'm'; return o; }
  function r3(x){ return Math.round(x * 1000) / 1000; }
  // 外形・穴・欠きの 角の 面取り／R（図の 点の 列の 一部）は その 点を 抜いて 両どなりの 辺を 伸ばした 角に する（Fusion の 面の 削除と 同じ：まわりが 伸びて 埋まる・v0.9.137）
  function heals(sv, fc, n){
    var VW = [['front', 1, function(q){ return [q[0], q[2]]; }, '正面'], ['side', 0, function(q){ return [q[1], q[2]]; }, '側面'], ['top', 2, function(q){ return [q[0], q[1]]; }, '平面']], out = [];
    var B3 = []; fc.edges.forEach(function(e){ var L = []; for (var i = 0; i <= 24; i++) { var q = e.pointAt(i / 24); L.push([q.x, q.y, q.z]); try { q.delete && q.delete(); } catch (er) {} } B3.push(L); });
    var flat = fc.geomType === 'PLANE';
    VW.forEach(function(w){
      if (flat && Math.abs(n[w[1]]) > 0.02) return;   // 平らな 面は その 図で 線に 見える ときだけ
      var B = B3.map(function(L){ return L.map(w[2]); });
      var dist = function(p){ var m = Infinity; B.forEach(function(L){ for (var i = 0; i + 1 < L.length; i++) { var a = L[i], b = L[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
        m = Math.min(m, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)); } }); return m; };
      var V = sv[w[0]]; if (!V) return; var polys = [];
      if (V.out) polys.push({ get:function(v){ return v[w[0]].out; }, set:function(v, P){ v[w[0]].out = P; }, nm:w[3] + 'の 外形' });
      ['holes', 'cuts'].forEach(function(a){ (V[a] || []).forEach(function(h, j){ if (h && h.pts) polys.push({ get:function(v){ return v[w[0]][a][j].pts; }, set:function(v, P){ v[w[0]][a][j].pts = P; }, nm:w[3] + 'の ' + (a === 'holes' ? '穴' : '欠き') }); }); });
      polys.forEach(function(pg){ var P = pg.get(sv), N = P.length; if (!P || N < 4) return; var on = P.map(function(q){ return dist(q) < 0.3; });
        if (on.every(Boolean) || !on.some(Boolean)) return; var st0 = on.indexOf(false);
        for (var k = 1; k <= N; k++) { var i0 = (st0 + k) % N; if (!on[i0] || on[(i0 - 1 + N) % N]) continue; var i1 = i0, c = 1; while (on[(i1 + 1) % N]) { i1 = (i1 + 1) % N; c++; } if (c < 2 || c > N - 3) continue;
          var pr = P[(i0 - 1 + N) % N], a = P[i0], b = P[i1], nx = P[(i1 + 1) % N], d1 = [a[0] - pr[0], a[1] - pr[1]], d2 = [nx[0] - b[0], nx[1] - b[1]], cr = d1[0] * d2[1] - d1[1] * d2[0];
          if (Math.abs(cr) < 1e-9 * Math.hypot(d1[0], d1[1]) * Math.hypot(d2[0], d2[1]) + 1e-12) continue;   // 両どなりが 平行＝角に できない
          var t = ((b[0] - a[0]) * d2[1] - (b[1] - a[1]) * d2[0]) / cr, X = [a[0] + d1[0] * t, a[1] + d1[1] * t], ch = Math.hypot(b[0] - a[0], b[1] - a[1]);
          var s2 = ((X[0] - b[0]) * d2[0] + (X[1] - b[1]) * d2[1]) / (d2[0] * d2[0] + d2[1] * d2[1]);
          // 角の 面取り／R だけ：両どなりの 辺を 前へ 伸ばした 角（逆向きは だめ）・角まで 近い・面が どちらかの 隣より ずっと 小さい（壁の 面を 消して 形が 崩れない ように）
          if (t < -1e-6 || s2 > 1e-6 || Math.hypot(X[0] - a[0], X[1] - a[1]) > 1.5 * ch + 0.5 || Math.hypot(X[0] - b[0], X[1] - b[1]) > 1.5 * ch + 0.5 || ch > 0.6 * Math.max(Math.hypot(d1[0], d1[1]), Math.hypot(d2[0], d2[1]))) continue;
          (function(i0, i1, X){ out.push({ k:'heal', nm:pg.nm + 'の 角', fn:function(v){ var Q = pg.get(v).slice(), M = Q.length, keep = [];
            for (var r = 0; r < M; r++) { var inRun = i0 <= i1 ? r >= i0 && r <= i1 : r >= i0 || r <= i1; if (!inRun) keep.push(Q[r]); else if (r === i0) keep.push([Math.round(X[0] * 1000) / 1000, Math.round(X[1] * 1000) / 1000]); }
            pg.set(v, keep); } }); })(i0, i1, X); } });
    });
    return out;
  }
  function delFace(cb){   // cb(消せたか, 理由)＝言葉で直す から（v0.9.237）
    var say = function(t){ ctx.prompt(t); if (cb) cb(false, t.replace(/（.*$/, '')); };
    if (st.at != null) { say('面の 削除は［⏩ 最後へ］で 戻して から'); return; }
    var pk = st.pick, I = info(); if (!pk || !I) return; var k = (I.fg || []).indexOf(pk.fg), sg = k >= 0 ? ctx.mod.faceSig(I.shape, k) : null; if (!sg) { if (cb) cb(false, '見つからない'); return; }
    var PR = null; try { PR = ctx.mod.faceProbe ? ctx.mod.faceProbe(I.shape, k) : null; } catch (e) { PR = null; }
    // 消えた＝同じ 面が 無く、選んだ 面の 上の 点の 8 割 以上が 面から 外れた（埋まった・無く なった）。点が 取れない ときは しるし だけ（v0.9.158）
    var goneIn = function(sh){ if (ctx.mod.hasFace(sh, sg)) return false; return !PR || !PR.length || ctx.mod.probeGone(sh, PR) >= 0.8; };
    var m = ctx.getM(), sv = m.comps[0].views, C = [], i = 0; try { C = heals(sv, I.shape.faces[k], pk.n || faceN(I.shape.faces[k])); } catch (e) { C = []; } C = C.concat(cands()); ctx.prompt('面を 作った ものを 探して います…（' + C.length + ' 個）');
    (function next(){
      if (i >= C.length) { say('この 面は 元の 形（外形）の 面なので 消せません。外形は 2D の 図で 直して［🧊 2D 図面から 3D モデルを 作る］'); return; }
      var cd = C[i++], gone = false, w = null, drop = [];
      try { w = cd.k === 'heal' ? healed(sv, cd) : without(sv, cd);
        // v0.9.157：外した ために 作れなく なった あとの 手順（穴を 消すと その 穴の 底を 押し引きした 手順 など）は 一緒に 外す（本人「円筒を 削除 できない」：
        //   コピーした 部材の 穴＝図の 穴＋3D で 深く した 手順 → 前は 作れない ので 候補から 落ち「元の 形の 面」と 出て いた）
        for (var g = 0; g < 8; g++) { try { gone = goneIn(ctx.mod.occBuild(w, m.W, m.D, m.H)); break; }
          catch (e) { var oi = e && e.op; if (cd.k === 'heal' || typeof oi !== 'number' || !w.ops || !w.ops[oi]) { gone = false; break; }
            drop.push(label(w.ops[oi])[0]); w.ops.splice(oi, oi + 1 < w.ops.length && w.ops[oi + 1].t === 'mir' ? 2 : 1); } }
        // 埋めた 穴の 中に あとの 手順（鏡像で 写した 押し引き など）の 掘りが 閉じた すき間で 残る ときは、すき間が 無く なる 手順を 1 つ 外す
        if (gone && cd.k !== 'heal' && ctx.mod.shellN && w.ops && w.ops.length) { var sn0 = ctx.mod.shellN(I.shape), sh = ctx.mod.occBuild(w, m.W, m.D, m.H);
          if (ctx.mod.shellN(sh) > sn0) { var fx = false; for (var j = w.ops.length - 1; j >= 0 && !fx; j--) { var o2 = w.ops[j]; if (!o2 || o2.off || o2.t === 'sk') continue;
              var w3 = JSON.parse(JSON.stringify(w)); w3.ops.splice(j, 1); try { var s3 = ctx.mod.occBuild(w3, m.W, m.D, m.H); if (ctx.mod.shellN(s3) <= sn0 && goneIn(s3)) { drop.push(label(o2)[0]); w = w3; fx = true; } } catch (e) {} }
            if (!fx) gone = false; } } } catch (e) { gone = false; }
      if (!gone) { setTimeout(next, 0); return; }
      if (cd.k === 'heal') { var okh = applyV(function(v){ cd.fn(v); v.rev = (v.rev || 0) + 1; }, '面を 消しました＝' + cd.nm + 'を 両どなりの 辺を 伸ばして 角に しました（Ctrl+Z で 戻す）'); if (cb) cb(okh); return; }
      var lp = cd.k !== 'v' ? '手順 ' + (cd.i + 2) + '（' + label(ops()[cd.i])[0] + '）' : '';
      var lb = cd.k === 'op' ? lp : cd.k === 'opk' ? lp + ' の 形 1 つ' : cd.k === 'ope' ? lp + ' の 辺 1 本' : cd.k === 'opf' ? lp + ' の 面 1 つ' : cd.k === 'opm' ? lp + ' の 鏡像の 元の 側' : '図の ' + cd.nm;
      var W2 = JSON.stringify(w), okw = applyV(function(v){ var w2 = JSON.parse(W2); Object.keys(v).forEach(function(x){ delete v[x]; }); Object.keys(w2).forEach(function(x){ v[x] = w2[x]; }); if (cd.k === 'v') v.rev = (v.rev || 0) + 1; },
        '面を 消しました＝' + lb + ' を 消しました' + (drop.length ? '（それで 作れなく なった 手順も 外しました：' + drop.join('・') + '）' : '') + '（Ctrl+Z で 戻す）'); if (cb) cb(okw);
    })();
  }

  // ── 不均等の 面取り（Fusion の 面取りの 窓・v0.9.144）──
  // 本人（2026-11-30）「均等では なく 不均等の 面取りも」「Fusion の 様な 操作」。辺を 選んで Enter → 右の 欄で 種類（同じ距離／2 つの距離／距離と角度）・
  // 距離（● を ドラッグでも）→ すぐ 3D に 出る（下見）→ OK／Enter。距離 1（青）は 上の 面 → 正面 → 横の 順の 面、［⇄ 入れ替え］で もう 片方
  function chaTxt(op){ return op.k === 'two' ? num(op.r) + '×' + num(op.r2) : op.k === 'ang' ? num(op.r) + '・' + num(op.a) + '°' : 'C' + num(op.r); }
  function chaOp(){ var c = st.cha, op = { t:'cha', e:c.E, r:c.r }; if (c.k === 'two') { op.k = 'two'; op.r2 = c.r2; } else if (c.k === 'ang') { op.k = 'ang'; op.a = c.a; } if (c.fl && c.k !== 'eq') op.fl = true; return op; }
  function chaOpen(){
    var E = edges(), I = info(), mid = E[st.edges[0]] && E[st.edges[0]].mid;
    st.cha = { k:st.chaK || 'eq', r:st.rLast || 10, r2:st.r2Last || 5, a:st.aLast || 30, fl:false, E:st.edges.map(function(i){ return { p:E[i].mid.map(r1v) }; }), base:ops().slice(), prev:snap(), err:'', H:null };
    try { st.cha.H = I && mid && ctx.mod.chaDirs ? ctx.mod.chaDirs(I.shape, mid, false) : null; } catch (e) { st.cha.H = null; }
    st.edges = []; st.hover = null; st.phase = 'chaDlg'; chaPrev(true); panel();
    ctx.prompt('面取り：右の 欄で 種類・距離（● を ドラッグでも）→ Enter か OK。打っても よい：10・10,5・10<30');
  }
  function chaPrev(now){ var c = st.cha; if (!c) return; clearTimeout(st.chaT);
    if (!now) { drawSel(); st.chaT = setTimeout(function(){ chaPrev(true); }, 250); return; }
    var v = JSON.parse(JSON.stringify(c.prev)); v.ops = insAt(c.base, chaOp());
    try { tryBuild(v, posOf(c.base)); c.err = ''; } catch (e) { c.err = String(e && e.message || e).replace(/^手順 \d+ が 作れない：/, ''); putV(JSON.parse(JSON.stringify(c.prev))); ctx.refreshM(); }
    build(); var er = document.getElementById('e3chErr'); if (er) er.textContent = c.err ? '⚠ この 大きさでは 作れません（' + c.err + '）' : ''; }
  function chaRestore(){ var c = st.cha; if (!c) return; clearTimeout(st.chaT); st.cha = null; st.chaDrag = null; putV(JSON.parse(JSON.stringify(c.prev))); ctx.refreshM(); build(); panel(); }
  function chaOk(){ var c = st.cha; if (!c) return; if (c.err) { ctx.prompt('⚠ この 大きさでは 作れません。距離を 小さく するか［⇄ 入れ替え］'); return; } var op = chaOp(); st.chaK = c.k; st.rLast = c.r; st.r2Last = c.r2; st.aLast = c.a; chaRestore();
    put1(op, '面取り ' + chaTxt(op) + ' を 手順 # に 入れました（スペース で もう 一度）');
    st.cmd = null; st.phase = null; st.edges = []; ctx.tool(null); drawSel(); }
  function chaDlg(){ var c = st.cha, row = function(l, k, v){ return '<div class="row"><label>' + l + '</label><input type="text" class="w e3chv" data-k="' + k + '" value="' + esc(v) + '"></div>'; };
    return '<div class="e3cha"><div class="e3chh">面取り<small>辺 ' + c.E.length + ' 本</small></div><div class="e3seg">' +
      [['eq', '同じ距離'], ['two', '2 つの距離'], ['ang', '距離と角度']].map(function(o){ return '<span data-k="' + o[0] + '"' + (c.k === o[0] ? ' class="on"' : '') + '>' + o[1] + '</span>'; }).join('') + '</div>' +
      row('<span style="color:#1f6fd1">● ' + (c.k === 'two' ? '距離 1' : '距離') + '</span>', 'r', c.r) +
      (c.k === 'two' ? row('<span style="color:#d1401f">● 距離 2</span>', 'r2', c.r2) : c.k === 'ang' ? row('<span style="color:#d1401f">角度（°）</span>', 'a', c.a) : '') +
      (c.k !== 'eq' ? '<div class="row"><label></label><button class="b2 e3chf" title="距離 1 を 取る 面を 入れ替え">⇄ 入れ替え</button></div>' : '') +
      '<div id="e3chErr" class="e3cherr">' + (c.err ? '⚠ この 大きさでは 作れません（' + esc(c.err) + '）' : '') + '</div>' +
      '<div class="row e3chb"><button class="b2 e3cho">OK</button><button class="b2 e3chc">キャンセル</button></div></div>'; }
  function chaWire(box){ var c = st.cha;
    box.querySelectorAll('.e3seg span').forEach(function(sp){ sp.onclick = function(){ if (c.k === sp.dataset.k) return; c.k = sp.dataset.k; chaPrev(true); panel(); }; });
    box.querySelectorAll('.e3chv').forEach(function(inp){ inp.oninput = function(){ var n = parseFloat(String(inp.value).replace(/[^\d.]/g, '')); if (!(n > 0)) return; c[inp.dataset.k] = n; chaPrev(false); };
      inp.onkeydown = function(e){ e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); chaOk(); } else if (e.key === 'Escape') end('*キャンセル*'); }; });
    var f = box.querySelector('.e3chf'); if (f) f.onclick = function(){ c.fl = !c.fl; chaPrev(true); };
    box.querySelector('.e3cho').onclick = chaOk; box.querySelector('.e3chc').onclick = function(){ end('*キャンセル*'); }; }
  function chaSync(){ document.querySelectorAll('#pn3dB .e3chv').forEach(function(inp){ var k = inp.dataset.k; if (document.activeElement !== inp) inp.value = r1(st.cha[k]); }); }
  // ●：辺の まん中から 面に 沿って 距離の 所（青＝距離 1・赤＝距離 2／角度）
  function chaLen(){ var c = st.cha; return [c.r, c.k === 'two' ? c.r2 : c.k === 'ang' ? c.r * Math.tan(c.a * Math.PI / 180) : c.r]; }
  function chaGeo(){ var c = st.cha, h = c && c.H, I = info(); if (!h || !I) return null; var D = [c.fl && c.k !== 'eq' ? h.d2 : h.d1, c.fl && c.k !== 'eq' ? h.d1 : h.d2], L = chaLen();
    return { I:I, m:h.m, D:D, P:[0, 1].map(function(i){ return [0, 1, 2].map(function(k){ return h.m[k] + D[i][k] * L[i]; }); }) }; }
  function pxW(p){ var h = dom.getBoundingClientRect().height || 600; return p.distanceTo(cam.position) * 2 * Math.tan(cam.fov * Math.PI / 360) / h; }
  function scr(q, I){ var r = dom.getBoundingClientRect(), v = toThree(q, I).project(cam); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }
  function chaHandles(){ var g = chaGeo(); if (!g) return; var M = toThree(g.m, g.I);
    [0x1f6fd1, 0xd1401f].forEach(function(col, i){ var Q = toThree(g.P[i], g.I), sp = new THREE.Mesh(new THREE.SphereGeometry(pxW(Q) * 6, 16, 12), new THREE.MeshBasicMaterial({ color:col, depthTest:false, transparent:true }));
      over.add(lineOf([M, Q], col)); sp.position.copy(Q); sp.renderOrder = 12; over.add(sp); }); }
  function chaHit(e){ var g = chaGeo(); if (!g) return -1; for (var i = 1; i >= 0; i--) { var s = scr(g.P[i], g.I); if (Math.hypot(e.clientX - s[0], e.clientY - s[1]) < 12) return i; } return -1; }
  dom.addEventListener('pointerdown', function(e){ if (e.button !== 0 || !st.cha) return; var i = chaHit(e); if (i < 0) return; var g = chaGeo(), a = scr(g.m, g.I), b = scr([0, 1, 2].map(function(k){ return g.m[k] + g.D[i][k] * 10; }), g.I);
    st.chaDrag = { i:i, u:[(b[0] - a[0]) / 10, (b[1] - a[1]) / 10], x:e.clientX, y:e.clientY, L:chaLen()[i], r:st.cha.r }; try { dom.setPointerCapture(e.pointerId); } catch (er) {} e.stopImmediatePropagation(); }, true);
  dom.addEventListener('pointermove', function(e){ var d = st.chaDrag, c = st.cha;
    if (!d) { if (c && !e.buttons) dom.style.cursor = chaHit(e) >= 0 ? 'grab' : ''; return; }
    var uu = d.u[0] * d.u[0] + d.u[1] * d.u[1]; if (!(uu > 1e-9)) return; var L = d.L + ((e.clientX - d.x) * d.u[0] + (e.clientY - d.y) * d.u[1]) / uu;
    L = Math.max(0.5, Math.round(L * 2) / 2);
    if (d.i === 0 || c.k === 'eq') c.r = L;
    else { if (c.k === 'two') c.r2 = L; else if (c.k === 'ang') c.a = Math.max(1, Math.min(89, Math.round(Math.atan2(L, c.r) * 180 / Math.PI * 2) / 2)); }
    chaSync(); chaPrev(false); e.stopImmediatePropagation(); }, true);
  dom.addEventListener('pointerup', function(e){ if (!st.chaDrag) return; st.chaDrag = null; down = null; try { dom.releasePointerCapture(e.pointerId); } catch (er) {} chaPrev(true); e.stopImmediatePropagation(); }, true);

  // ── スケッチを 残す（v0.9.149）：op { t:'sk', id, pl, sk, nm }＝形は 変えない 手順。3D に 橙の 線で 出す（［止める］で 隠す）。
  //   押し出し（ext／cut）は skRef＝その id で 形を 写して 持つ。スケッチを かき直すと 写しも 変わる
  function skIdx(id){ var L = ops(); for (var i = 0; i < L.length; i++) if (L[i] && L[i].t === 'sk' && L[i].id === id) return i; return -1; }
  // ── スケッチの 囲まれた 所（v0.9.168）：en（かいた 線）＋ol（面の 外形）から 領域。前の スケッチ（en なし）は 閉じた 形を 線に して 同じ ように ──
  var REG = new Map();
  function skEn(op){ return op.en && op.en.length ? op.en : SR.enOfLoops((op.sk || []).map(evSk)); }
  function regsOf(op){ var key = JSON.stringify([skEn(op), op.ol || []]), F = REG.get(key);
    if (!F) { try { F = SR.regions(skEn(op), op.ol || []); } catch (e) { console.error(e); F = []; } REG.set(key, F); if (REG.size > 60) REG.delete(REG.keys().next().value); } return F; }
  // 押し出しの 形を スケッチに 合わせる：rg（選んだ 所の 中の 点）が あれば その 点を 含む 領域、無ければ（前の データ）閉じた 形 ぜんぶ
  function skSync(L, i){ var s0 = L[i], n = 0; if (!s0 || s0.t !== 'sk' || !s0.id) return 0;
    L.forEach(function(o){ if (!o || o.skRef !== s0.id) return; o.pl = JSON.parse(JSON.stringify(s0.pl)); n++;
      if (o.rg) { var F = regsOf(s0), ks = []; o.rg.forEach(function(p){ var k = SR.regionAt(F, p); if (k >= 0 && ks.indexOf(k) < 0) ks.push(k); }); o.sk = SR.regionLoops(ks.map(function(k){ return F[k]; })); }
      else o.sk = JSON.parse(JSON.stringify(s0.sk)); }); return n; }
  function skLoops3(op){ var I = info(); if (!I) return []; var F = plFrame(op.pl), out = [], at = function(u, v){ return toThree([0, 1, 2].map(function(j){ return F.o[j] + F.x[j] * u + F.y[j] * v; }), I); };
    if (op.en && op.en.length) { op.en.forEach(function(e){ if (e.cn) return; var P = SR.flat(e); if (P.length > 1) out.push(P.map(function(q){ return at(q[0], q[1]); })); }); return out; }
    (op.sk || []).forEach(function(k0){ var k = evSk(k0), P = [];
      if (k.k === 'circ') for (var a = 0; a <= 48; a++) { var t = a / 48 * Math.PI * 2; P.push(at(k.c[0] + k.r * Math.cos(t), k.c[1] + k.r * Math.sin(t))); }
      else k.pts.concat([k.pts[0]]).forEach(function(q){ P.push(at(q[0], q[1])); });
      out.push(P); }); return out; }
  // 3D に 出す スケッチ：戻した 所より 前・止めて いない・👁（全体 st.skShow と 1 つずつ op.hide）。押し出しで 使って いる スケッチは いつも
  function skVis(L){ var n = st.at == null ? L.length : Math.min(st.at, L.length), out = [], act = st.x && st.x.kind === 'sk' ? st.x.si : -1;
    for (var i = 0; i < n; i++) { var op = L[i]; if (!op || op.t !== 'sk') continue; if (i === act || !op.off && !op.hide && st.skShow) out.push(i); } return out; }
  function skBase(){ return st.cha ? st.cha.base : st.x ? st.x.base : ops(); }
  function skLines(){ st.skHit = []; var L = skBase();
    skVis(L).forEach(function(i){ var op = L[i]; skLoops3(op).forEach(function(P){ var l = lineOf(P, 0xe65100); l.material.opacity = 0.85; over.add(l); st.skHit.push({ i:i, P:P }); }); });
    var x = st.x; if (x && x.kind === 'sk' && L[x.si]) { var F = regsOf(L[x.si]); x.selR.forEach(function(k){ if (F[k]) regMesh(L[x.si], F[k], 0x1e88e5, 0.5); }); if (st.rh && st.rh.i === x.si && x.selR.indexOf(st.rh.r) < 0 && F[st.rh.r]) regMesh(L[x.si], F[st.rh.r], 0x64b5f6, 0.35); }
    else if (st.rh && L[st.rh.i] && (st.phase === 'xFace')) { var F2 = regsOf(L[st.rh.i]); if (F2[st.rh.r]) regMesh(L[st.rh.i], F2[st.rh.r], 0x64b5f6, 0.35); } }
  function regMesh(op, g, col, opa){ var I = info(); if (!I) return; var F = plFrame(op.pl), V2 = function(q){ return new THREE.Vector2(q[0], q[1]); };
    var sh = new THREE.Shape(g.out.map(V2)); g.holes.forEach(function(h){ sh.holes.push(new THREE.Path(h.map(V2))); });
    var geo = new THREE.ShapeGeometry(sh), ps = geo.attributes.position;
    for (var k = 0; k < ps.count; k++) { var u = ps.getX(k), v = ps.getY(k), q = toThree([0, 1, 2].map(function(j){ return F.o[j] + F.x[j] * u + F.y[j] * v + F.n[j] * 0.2; }), I); ps.setXYZ(k, q.x, q.y, q.z); }
    geo.computeBoundingSphere(); var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:opa, depthTest:false, side:THREE.DoubleSide })); m.renderOrder = 10; over.add(m); }
  // マウスの 下の スケッチの 面の 点（u,v）
  function rayUV(e, op){ var I = info(); if (!I) return null; ray.setFromCamera(ndc(e), cam); var O = toCad(ray.ray.origin, I), d3 = ray.ray.direction, d = [d3.x, -d3.z, d3.y], F = plFrame(op.pl), dn = dot(d, F.n);
    if (Math.abs(dn) < 1e-9) return null; var t = dot([F.o[0] - O[0], F.o[1] - O[1], F.o[2] - O[2]], F.n) / dn; if (!(t > 0)) return null;
    var P = [O[0] + d[0] * t - F.o[0], O[1] + d[1] * t - F.o[1], O[2] + d[2] * t - F.o[2]]; return { u:dot(P, F.x), v:dot(P, F.y), t:t }; }
  // 押した 所の 領域：only＝その スケッチ だけ。外の 輪に スケッチの 線が 無い 所（面の 外形 だけ）は 選んで いる スケッチ でしか 取らない（面を 押す 方を 先に）
  function regHit(e, only){ var L = skBase(), best = null; (only != null ? [only] : skVis(L)).forEach(function(i){ var op = L[i]; if (!op) return; var q = rayUV(e, op); if (!q || best && q.t >= best.t) return;
      var F = regsOf(op), k = SR.regionAt(F, [q.u, q.v]); if (k < 0 || only == null && !F[k].sk) return; best = { i:i, r:k, t:q.t }; }); return best; }
  function skPick(e){ var r = dom.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, best = -1, bd = 8;
    (st.skHit || []).forEach(function(h){ var S = h.P.map(function(p){ var v = p.clone().project(cam); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; });
      for (var k = 0; k + 1 < S.length; k++) { var a = S[k], b = S[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((mx - a[0]) * dx + (my - a[1]) * dy) / l2)) : 0, d = Math.hypot(a[0] + dx * t - mx, a[1] + dy * t - my);
        if (d < bd) { bd = d; best = h.i; } } }); return best; }
  // スケッチ i から 押し出す：囲まれた 所を 押して 選ぶ（もう 一度 押すと 外す）。seeds＝はじめに 選んで おく 所の 点、edit＝直す 押し出しの 手順の 番号
  function xFromSk(i, seeds, edit){ var op = ops()[i]; if (!op || op.t !== 'sk') return; var F = regsOf(op), sel = [];
    if (edit == null && st.at != null && i >= st.at) { st.at = i + 1 >= ops().length ? null : i + 1; build(); }   // スケッチより 前には 入れられない
    if (seeds) seeds.forEach(function(p){ var k = SR.regionAt(F, p); if (k >= 0 && sel.indexOf(k) < 0) sel.push(k); }); else if (F.length === 1) sel = [0];
    var o = { kind:'sk', ref:{ pl:op.pl }, si:i, sid:op.id, selR:sel, n:op.pl.n, nm:'スケッチ（手順 ' + (i + 2) + '・' + (op.nm || '面') + '）' };
    if (edit != null) { var e0 = ops()[edit]; o.edit = edit; o.d0 = e0.d === 'thru' ? null : (e0.t === 'cut' || e0.rev ? -1 : 1) * Math.abs(ev(e0.d)); if (e0.t === 'cut' || e0.rev) o.mode = e0.rev ? 'add' : 'cut'; o.thru0 = e0.d === 'thru'; o.id0 = e0.id; }
    xAnchor(o); xOpen(o);
    if (!F.length) ctx.prompt('この スケッチには 囲まれた 所が ありません（線で 囲んで ください）'); }
  function xAnchor(o){ var op = (o.base || ops())[o.si]; if (!op) return; var F = regsOf(op), P = plFrame(op.pl), cu = 0, cv = 0, cn = 0;
    (o.selR.length ? o.selR : F.map(function(_, k){ return k; })).forEach(function(k){ if (F[k]) { cu += F[k].seed[0]; cv += F[k].seed[1]; cn++; } }); cn = cn || 1; cu /= cn; cv /= cn;
    o.a = [0, 1, 2].map(function(j){ return P.o[j] + P.x[j] * cu + P.y[j] * cv; }); }
  function xSelReg(k){ var x = st.x, j = x.selR.indexOf(k); if (j >= 0) x.selR.splice(j, 1); else x.selR.push(k); xAnchor(x); xPrev(true); panel();
    ctx.prompt('押し出し：選んだ 所 ' + x.selR.length + ' か所（もう 一度 押すと 外す）→ ● を ドラッグ か 数 → Enter／OK'); }

  // ── 押し出しを 矢印で（Fusion の 押し出し・v0.9.148）──
  // 本人（2026-11-30）「押し出し・掘る・押し引きが やりずらい」「変更する 面を 選択したら 矢印が 出て、感覚的に わかりやすい 操作に」。
  // スケッチの 形は 中へ 足す こともできる（v0.9.234 本人「矢印の 向きに モデルを 作りたいのですが、彫ると なって しまい 作れません」＝親柱の 角の R60 の 外を 埋める）：t:'ext'・rev:true。
  //   向き（＋外へ・−中へ）と 足す／掘る は 別。中へ 向けた とき、選んだ 所の うしろが 石なら 掘る・空なら 足す を はじめに 選ぶ（x.mode＝ボタンで 選んだ 方が 先）
  // 面を 押す＝その 面を そのまま 動かす（押し引き op t:'pp'）、スケッチの 形＝その 形だけ（t:'ext'／'cut'）。距離は 符号つき（＋出す・−掘る）、貫通は 掘る だけ
  // 選んだ 所の うしろが 空か：面の 外形（ol）の 外 か 面の 穴の 中（外形の 線を 横に 何回 またぐ か・奇数＝石の 上）。外形の 無い 前の スケッチは 石と 見る
  function xVoid(x){ var op = x.base[x.si]; if (!op || !op.ol || !op.ol.length || !x.selR.length) return false; var F = regsOf(op);
    return x.selR.every(function(k){ if (!F[k]) return false; var p = F[k].seed, c = false;
      op.ol.forEach(function(P){ for (var i = 0; i + 1 < P.length; i++) { var a = P[i], b = P[i + 1]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } }); return !c; }); }
  function xAdd(x){ return x.thru ? false : x.d > 0 ? true : x.kind !== 'sk' ? false : x.mode ? x.mode === 'add' : xVoid(x); }   // 足す か（外へ は いつも 足す）
  function xOp(){ var x = st.x, d = x.thru ? 'thru' : r1(x.d);
    if (x.kind === 'face') { var po = { t:'pp', pl:x.ref.pl, c:x.c, d:d, nm:x.F ? x.F[0].nm : x.nm }; if (x.F && x.F.length > 1) po.fs = x.F.slice(1).map(function(f){ return { pl:f.ref.pl, c:f.c, nm:f.nm }; }); return po; }
    var L = x.base, F = regsOf(L[x.si]), G = x.selR.map(function(k){ return F[k]; }).filter(Boolean); if (!G.length) return null;
    var o = { t:xAdd(x) ? 'ext' : 'cut', pl:x.ref.pl, sk:SR.regionLoops(G), d:x.thru ? 'thru' : r1(Math.abs(x.d)), skRef:x.sid, rg:G.map(function(g){ return g.seed.slice(); }) };
    if (o.t === 'ext' && x.d < 0) o.rev = true;
    if (o.t === 'cut') o.id = x.id0 && x.edit != null ? x.id0 : 'x' + Date.now().toString(36); return o; }
  function xOpen(o){ var L0 = st.xLast || 10; st.x = Object.assign(o, { d:o.d0 != null ? o.d0 : (st.xNeg ? -1 : 1) * L0, thru:!!o.thru0, mode:o.mode || (st.xNeg ? 'cut' : null), base:ops().slice(), prev:snap(), err:'' });
    st.face = null; st.sk = null; st.skL = null; st.pick = null; st.phase = 'xDlg'; xPrev(true); panel();
    ctx.prompt(o.kind === 'sk' ? '押し出し（' + o.nm + '）：囲まれた 所を 押して 選ぶ（もう 一度 押すと 外す）→ ● を ドラッグ か 数（＋40＝外へ・−20＝中へ・T＝貫通）→ Enter'
      : '押し出し（' + o.nm + '）：矢印の ● を ドラッグ（外へ＝出す・中へ＝掘る）か 数を 打って Enter（＋40・−20・T＝貫通）'); }
  // 数を 打った とき・選ぶ 所を 変えた ときも 向きの ボタンの 印を 合わせる（窓を かき直すと 入力の 欄から 外れる ので 印だけ、v0.9.234）
  function xSeg(){ var x = st.x, neg = x.thru || x.d < 0, on = !neg ? 'out' : xAdd(x) ? 'inadd' : 'in'; document.querySelectorAll('#pn3dB .e3xs span').forEach(function(sp){ sp.className = sp.dataset.k !== on ? '' : on === 'in' ? 'on r' : 'on'; }); }
  // 下見の 手順の 並び（入れる＝戻した 所に・直す＝その 所を 入れ替え）と その 番号
  function xList(op){ var x = st.x; if (x.edit != null) { var L = x.base.slice(); L[x.edit] = op; return { L:L, own:x.edit }; } return { L:insAt(x.base, op), own:posOf(x.base) }; }
  function xPrev(now){ var x = st.x; if (!x) return; clearTimeout(st.xT);
    if (!now) { drawSel(); st.xT = setTimeout(function(){ xPrev(true); }, 250); return; }
    var op = xOp(); x.none = !op;
    if (!op) { putV(JSON.parse(JSON.stringify(x.prev))); ctx.refreshM(); x.err = ''; }
    else { var v = JSON.parse(JSON.stringify(x.prev)), xl = xList(op); v.ops = xl.L;
      try { tryBuild(v, xl.own); x.err = ''; } catch (e) { x.err = String(e && e.message || e).replace(/^手順 \d+ が 作れない：/, ''); putV(JSON.parse(JSON.stringify(x.prev))); ctx.refreshM(); } }
    xSeg(); build(); var er = document.getElementById('e3xErr'); if (er) er.textContent = x.err ? '⚠ この 距離では 作れません（' + x.err + '）' : x.none ? '囲まれた 所を 押して 選んで ください' : ''; }
  function xRestore(){ var x = st.x; if (!x) return; clearTimeout(st.xT); st.x = null; st.xDrag = null; st.rh = null; putV(JSON.parse(JSON.stringify(x.prev))); ctx.refreshM(); build(); panel(); }
  function xOk(){ var x = st.x; if (!x) return; if (x.err) { ctx.prompt('⚠ この 距離では 作れません。数を 変えて ください'); return; } var op = xOp(); if (!op) { ctx.prompt('押し出し：囲まれた 所を 押して 選んで ください'); return; }
    if (!x.thru) st.xLast = r1(Math.abs(x.d));
    var lb = x.thru ? '貫通' : (xAdd(x) ? (x.d < 0 ? '中へ 足す ' : '出す ') : '掘る ') + r1(Math.abs(x.d)); xRestore();
    if (x.edit != null) { var L = ops().slice(); L[x.edit] = op; apply(L, '手順 ' + (x.edit + 2) + ' の 押し出しを 直しました（' + lb + '）', x.edit); st.at = x.at0; build(); panel(); }
    else put1(op, '押し出し（' + x.nm + '）' + lb + ' を 手順 # に 入れました（スペース で もう 一度）');
    st.cmd = null; st.phase = null; ctx.tool(null); drawSel(); }
  function xDlg(){ var x = st.x, neg = x.thru || x.d < 0, add = xAdd(x), dn = x.n[2] < -0.5, ao = dn ? ' ⬇' : ' ⬆', ai = dn ? ' ⬆' : ' ⬇';   // 矢印の 字：下の 面は 外へ＝下（v0.9.234）
   
    return '<div class="e3cha"><div class="e3chh">押し出し<small>' + esc(x.nm) + '</small></div>' + (x.kind === 'face' ? '<div class="row"><label>面</label><b>' + (x.F ? x.F.length : 1) + ' つ</b>&nbsp;<span class="muted">面を 押すと 足す・外す</span></div>' : '') + (x.kind === 'sk' ? '<div class="row"><label>形</label><b>' + (x.selR.length ? x.selR.length + ' か所' : '―') + '</b>&nbsp;<span class="muted">囲まれた 所を 押す</span></div>' : '') +
      '<div class="row"><label>距離</label><input type="text" class="w e3xv" value="' + (x.thru ? '貫通' : r1(Math.abs(x.d))) + '"' + (x.thru ? ' disabled' : '') + '> mm</div>' +
      '<div class="row"><label>向き</label><div class="e3seg e3xs" style="flex:1;margin:0"><span data-k="out"' + (!neg ? ' class="on"' : '') + '>出す' + ao + '</span>' + (x.kind === 'sk' ? '<span data-k="inadd"' + (neg && add ? ' class="on"' : '') + ' title="面の 中の 向きへ 石を 足す（角の R の 外を 埋める など）">中へ 足す' + ai + '</span>' : '') + '<span data-k="in"' + (neg && !add ? ' class="on r"' : '') + '>掘る' + ai + '</span></div></div>' +
      '<div class="row"><label>深さ</label><div class="e3seg e3xt" style="flex:1;margin:0"><span data-k="d"' + (!x.thru ? ' class="on"' : '') + '>距離</span><span data-k="t"' + (x.thru ? ' class="on r"' : '') + '>貫通</span></div></div>' +
      '<div id="e3xErr" class="e3cherr">' + (x.err ? '⚠ この 距離では 作れません（' + esc(x.err) + '）' : x.none ? '囲まれた 所を 押して 選んで ください' : '') + '</div>' +
      '<div class="row e3chb"><button class="b2 e3cho">OK</button><button class="b2 e3chc">キャンセル</button></div></div>'; }
  function xWire(box){ var x = st.x;
    box.querySelectorAll('.e3xs span').forEach(function(sp){ sp.onclick = function(){ var k = sp.dataset.k, neg = k !== 'out'; if (k !== 'in') x.thru = false; x.mode = k === 'inadd' ? 'add' : k === 'in' ? 'cut' : null; x.d = (neg ? -1 : 1) * Math.abs(x.d); xPrev(true); panel(); }; });
    box.querySelectorAll('.e3xt span').forEach(function(sp){ sp.onclick = function(){ x.thru = sp.dataset.k === 't'; if (x.thru) { x.d = -Math.abs(x.d); x.mode = 'cut'; } xPrev(true); panel(); }; });
    var inp = box.querySelector('.e3xv'); if (inp) { inp.oninput = function(){ var t = String(inp.value).trim(), n = parseFloat(t.replace(/[^\d.-]/g, '')); if (!isFinite(n) || !n) return; x.d = /^-/.test(t) ? -Math.abs(n) : (x.d < 0 ? -1 : 1) * Math.abs(n); xPrev(false); };
      inp.onkeydown = function(e){ e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); xOk(); } else if (e.key === 'Escape') end('*キャンセル*'); }; }
    box.querySelector('.e3cho').onclick = xOk; box.querySelector('.e3chc').onclick = function(){ end('*キャンセル*'); }; }
  // 矢印：面（形）の まん中から 法線の 向きに 距離 だけ（足す＝青・掘る＝赤）。先の ● を ドラッグ
  function xBig(){ var m = ctx.getM(), n = st.x.n; return Math.abs(n[0]) * m.W + Math.abs(n[1]) * m.D + Math.abs(n[2]) * m.H; }
  function xGeo(){ var x = st.x, I = info(); if (!x || !I) return null; var L = x.thru ? -xBig() : x.d; return { I:I, a:x.a, n:x.n, L:L, h:[0, 1, 2].map(function(k){ return x.a[k] + x.n[k] * L; }) }; }
  function xLabel(txt, col, px){ var c = document.createElement('canvas'); c.width = 160; c.height = 56; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 4;
    g.beginPath(); g.rect(2, 2, 156, 52); g.fill(); g.stroke(); g.fillStyle = col; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 80, 30);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(c), depthTest:false, transparent:true })); sp.scale.set(px * 64, px * 22.4, 1); sp.renderOrder = 13; return sp; }
  function xHandles(){ var g = xGeo(); if (!g) return; var x = st.x, neg = !xAdd(x), col = neg ? 0xc0392b : 0x1f6fd1, css = neg ? '#c0392b' : '#1f6fd1';
    var A = toThree(g.a, g.I), H = toThree(g.h, g.I), dir = new THREE.Vector3(g.n[0], g.n[2], -g.n[1]).multiplyScalar(g.L < 0 ? -1 : 1).normalize(), px = pxW(H);
    over.add(lineOf([A, H], col)); var cone = new THREE.Mesh(new THREE.ConeGeometry(px * 9, px * 24, 20), new THREE.MeshBasicMaterial({ color:col, depthTest:false, transparent:true }));
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); cone.position.copy(H).addScaledVector(dir, px * 12); cone.renderOrder = 12; over.add(cone);
    var sp = new THREE.Mesh(new THREE.SphereGeometry(px * 7, 16, 12), new THREE.MeshBasicMaterial({ color:col, depthTest:false, transparent:true })); sp.position.copy(H); sp.renderOrder = 12; over.add(sp);
    var lb = xLabel(x.thru ? '貫通' : (g.L > 0 ? '+' : neg ? '−' : '') + r1(Math.abs(g.L)), css, px); lb.position.copy(H).addScaledVector(dir, px * 44); over.add(lb); }
  function xHit(e){ var g = xGeo(); if (!g) return false; var s = scr(g.h, g.I); return Math.hypot(e.clientX - s[0], e.clientY - s[1]) < 16; }
  dom.addEventListener('pointerdown', function(e){ if (e.button !== 0 || !st.x || !xHit(e)) return; var g = xGeo(), a = scr(g.a, g.I), b = scr([0, 1, 2].map(function(k){ return g.a[k] + g.n[k] * 10; }), g.I);
    st.xDrag = { u:[(b[0] - a[0]) / 10, (b[1] - a[1]) / 10], x:e.clientX, y:e.clientY, L:g.L }; try { dom.setPointerCapture(e.pointerId); } catch (er) {} e.stopImmediatePropagation(); }, true);
  dom.addEventListener('pointermove', function(e){ var d = st.xDrag, x = st.x;
    if (!d) { if (x && !e.buttons) dom.style.cursor = xHit(e) ? 'grab' : ''; return; }
    var uu = d.u[0] * d.u[0] + d.u[1] * d.u[1]; if (!(uu > 1e-9)) return; var L = d.L + ((e.clientX - d.x) * d.u[0] + (e.clientY - d.y) * d.u[1]) / uu;
    L = Math.round(L * (e.shiftKey ? 10 : 1)) / (e.shiftKey ? 10 : 1); if (Math.abs(L) < 0.5) L = L < 0 ? -0.5 : 0.5;   // 1 mm 刻み（Shift で 0.1）
    var was = x.thru || x.d < 0; x.thru = false; x.d = L; var inp = document.querySelector('#pn3dB .e3xv'); if (inp) { inp.disabled = false; inp.value = r1(Math.abs(L)); }
    if (was !== L < 0 || inp && inp.disabled) panel(); xPrev(false); e.stopImmediatePropagation(); }, true);
  dom.addEventListener('pointerup', function(e){ if (!st.xDrag) return; st.xDrag = null; down = null; try { dom.releasePointerCapture(e.pointerId); } catch (er) {} xPrev(true); panel(); e.stopImmediatePropagation(); }, true);

  // ── 右の 手順の 一覧 ──
  function label(op){
    var sk = op.sk && op.sk[0], s = op.rg ? 'スケッチ ' + op.rg.length + ' か所' : !sk ? '' : op.sk.length > 1 || sk.k === 'poly' ? 'スケッチ（' + op.sk.length + ' 個）' : sk.k === 'circ' ? '円 φ' + num(typeof sk.r === 'number' ? sk.r * 2 : sk.r + '×2') : sk.k === 'rect' ? '四角 ' + num(sk.w) + '×' + num(sk.h) : '形';
    if (op.t === 'ext') return [NAME.ext + '：' + s, (op.rev ? '中へ ' : '高 ') + num(op.d)];
    if (op.t === 'cut') return [NAME.cut + '：' + s, op.d === 'thru' ? '貫通' : '深 ' + num(op.d)];
    if (op.t === 'sk') return ['スケッチ：' + (op.nm || '面'), (op.en ? '線 ' + op.en.length : (op.sk || []).length + ' 個') + (op.skd && op.skd.length ? '・寸法 ' + op.skd.length : '')];
    var pnm = (op.nm || '面') + (op.fs && op.fs.length ? ' ほか ' + op.fs.length + ' 面' : '');
    if (op.t === 'pp' && op.d === 'thru') return [NAME.pp + '：' + pnm, '貫通'];
    if (op.t === 'pp') { var dv = ev(op.d); return [NAME.pp + '：' + pnm, (dv < 0 ? '引っ込める ' : '出す ') + (typeof op.d === 'number' ? r1(Math.abs(op.d)) : op.d)]; }
    if (op.t === 'fil') return ['R ' + num(op.r), (op.e || []).length + ' 辺'];
    if (op.t === 'cha') return ['面取り ' + chaTxt(op), (op.e || []).length + ' 辺'];
    if (op.t === 'mir') return ['鏡像：前の 手順を ' + (op.n && op.n[1] ? '前後' : '左右') + 'に', ''];
    return [op.t, ''];
  }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  function fields(op, i){
    var f = [], sk = op.sk && op.sk[0];
    if (sk && sk.k === 'circ') f.push(['直径', 'd', typeof sk.r === 'number' ? r1(sk.r * 2) : '(' + sk.r + ')*2']);
    if (sk && sk.k === 'rect') { f.push(['幅', 'w', sk.w]); f.push(['高さ', 'h', sk.h]); }
    if (sk && sk.c) { f.push(['中心 横', 'cu', sk.c[0]]); f.push(['中心 縦', 'cv', sk.c[1]]); }
    if (op.t === 'ext' || op.t === 'cut') f.push([op.t === 'ext' ? (op.rev ? '中へ 足す 長さ' : '高さ') : '深さ（T＝貫通）', 'dp', op.d === 'thru' ? 'T' : op.d]);
    if (op.t === 'fil') f.push(['R', 'r', op.r]);
    if (op.t === 'cha') { f.push([op.k === 'two' ? '距離 1' : op.k === 'ang' ? '距離' : 'C', 'r', op.r]); if (op.k === 'two') f.push(['距離 2', 'r2', op.r2]); if (op.k === 'ang') f.push(['角度（°）', 'a', op.a]); }
    if (op.t === 'pp') f.push(['距離（＋出す・−引っ込める）', 'dp', op.d]);
    var h = '';
    if (op.sk && op.sk.length > 1 || sk && sk.k === 'poly' || op.en) { f = f.filter(function(x){ return x[1] === 'dp'; }); h = '<div class="muted">形：' + op.sk.length + ' 個（スケッチ）</div>'; }   // スケッチの 形は 数で なく かき直しで
    if (op.t === 'cha') h += '<div class="row"><label>種類</label><select class="e3fk" data-i="' + i + '">' + [['eq', '同じ距離'], ['two', '2 つの距離'], ['ang', '距離と角度']].map(function(o){ return '<option value="' + o[0] + '"' + ((op.k || 'eq') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      (op.k === 'two' || op.k === 'ang' ? ' <button class="b2 e3fl" data-i="' + i + '" title="距離 1 を 取る 面を 入れ替え">⇄ 入れ替え</button>' : '') + '</div>';
    var reB = op.t === 'pp' ? '<div class="row"><button class="b2 e3rf" data-i="' + i + '">面を 選び直す</button></div>' : op.t === 'fil' || op.t === 'cha' ? '<div class="row"><button class="b2 e3re" data-i="' + i + '">辺を 選び直す</button></div>' : '';   // v0.9.176
    if ((st.phase === 'reFace' || st.phase === 'reEdges') && st.reI === i) reB = '<div class="e3resel"><b>選び直し中：' + (st.phase === 'reFace' ? '面 ' + st.xF.length + ' つ' : '辺 ' + st.edges.length + ' 本') + '</b><div class="muted">' + (st.phase === 'reFace' ? '面を 押す（Shift／Ctrl＋クリックで 足す・外す）' : '辺を 押すと 足す・外す') + '</div><div class="row"><button class="b2 e3rok">✓ 決める</button> <button class="b2 e3rno">やめる</button></div></div>';
    if (op.bad) h = '<div class="e3cherr">⚠ 作れません：' + esc(op.bad) + '</div>' + (reB || '<div class="muted">数を 直す・前の 手順を 直す・止める・消す の どれかで</div>') + h; else h = reB + h;
    if (op.skRef && skIdx(op.skRef) >= 0) { f = f.filter(function(x){ return x[1] === 'dp'; }); h += '<div class="muted">形は スケッチ（手順 ' + (skIdx(op.skRef) + 2) + '）の ' + (op.rg ? op.rg.length + ' か所' : '閉じた 形') + '。スケッチを かき直すと ここも 変わります</div><div class="row"><button class="b2 e3rg" data-i="' + i + '">選ぶ 所を 変える</button></div>'; }
    else if (op.sk) h += '<div class="row"><button class="b2 e3sk" data-i="' + i + '">✏ 形を かき直す（スケッチ）</button>' + (op.t === 'sk' ? ' <button class="b2 e3skx" data-i="' + i + '">⬆ 押し出し</button>' : '') + '</div>';
    return h + f.map(function(x){ return '<div class="row"><label>' + x[0] + '</label><input type="text" class="w e3f" data-i="' + i + '" data-k="' + x[1] + '" value="' + esc(x[2]) + '"></div>'; }).join('');
  }
  function setField(i, k, val){
    var L = JSON.parse(JSON.stringify(ops())), op = L[i]; if (!op) return; var sk = op.sk && op.sk[0], t = String(val).trim(), n = /^[-+*\/().0-9WDH\s]+$/.test(t) && !/[WDH]/.test(t) ? +t : t;
    if (k !== 'dp' && (t === '' || !(/^[-+*\/().0-9WDH\s]+$/.test(t)))) { panel(); return; }
    if (k === 'd') sk.r = typeof n === 'number' ? n / 2 : '(' + t + ')/2';
    else if (k === 'w' || k === 'h') sk[k] = n; else if (k === 'cu') sk.c[0] = n; else if (k === 'cv') sk.c[1] = n;
    else if (k === 'dp') op.d = /^t/i.test(t) ? 'thru' : n;
    if (op.t === 'sk') skSync(L, i); else if (k === 'r') op.r = n; else if (k === 'r2') op.r2 = n; else if (k === 'a') op.a = n;
    apply(L, '手順 ' + (i + 2) + ' を 直しました');
  }
  function del(i){ var L = ops().slice(); L.splice(i, 1); if (apply(L, '手順 ' + (i + 2) + ' を 消しました（Ctrl+Z で 戻す）')) { st.sel = -1; panel(); } }
  function panel(){
    if (st.at != null && st.at >= ops().length && !st.x && !st.cha) st.at = null;
    var L = st.cha ? st.cha.base : st.x ? st.x.base : ops(), M = ctx.getM(), atn = st.at == null ? L.length : Math.min(st.at, L.length);
    var mk = function(last){ return '<div class="e3mk' + (last ? ' end' : '') + '" title="ドラッグで 戻す 所を 変える（手順の 間へ）"><span>▼ ' + (last ? '最後' : 'ここまで（新しい 手順は ここに 入る）') + '</span>' + (last ? '' : '<button class="e3b e3end">⏩ 最後へ</button>') + '</div>'; };
    var h = '<div class="e3st e3base" data-i="-1"><span class="n">1</span>今の 形（図から）<small>' + r1(M.W) + '×' + r1(M.D) + '×' + r1(M.H) + '</small></div>';
    if (atn === 0 && L.length) h += mk(false);
    L.forEach(function(op, i){ var lb = label(op), rb = i >= atn;
      h += '<div class="e3st' + (i === st.sel ? ' sel' : '') + (op.off ? ' off' : '') + (rb ? ' rb' : '') + (op.bad ? ' bad' : '') + '" data-i="' + i + '"' + (op.bad ? ' title="作れません：' + esc(op.bad) + '（押して 直す）"' : '') + '><span class="n">' + (i + 2) + '</span><span class="lb">' + (op.bad ? '⚠ ' : '') + esc(lb[0]) + '</span><small>' + esc(op.bad ? '作れない' : lb[1]) + '</small>' +
        (op.t === 'sk' ? '<button class="e3b" data-a="eye" data-i="' + i + '" title="この スケッチを 3D に 出す／隠す">' + (op.hide ? '◌' : '👁') + '</button>' : '') +
        '<button class="e3b" data-a="off" data-i="' + i + '" title="' + (op.off ? '使う' : '止める（形から 外す・消さない）') + '">' + (op.off ? '使う' : '止める') + '</button><button class="e3b" data-a="del" data-i="' + i + '" title="消す（Ctrl+Z で 戻す）">✕</button></div>';
      if (i === st.sel) h += '<div class="e3ed">' + fields(op, i) + '</div>';
      if (i + 1 === atn && atn < L.length) h += mk(false); });
    if (L.length) h += mk(true);
    if (!L.length) h += '<div class="muted">左の［押し出し］［✎ スケッチ］［R］［面取り］で 手順を 足します。数は あとで ここで 直せます</div>';
    h += '<div class="muted" style="margin-top:6px">押す＝数を 直す・右クリック＝戻す／前に 入れる・［止める］＝形から 外す・✕＝消す・Ctrl+Z＝戻す。数は W・D・H の 式でも（例 W/2-40）</div>';
    if (st.cha) h = chaDlg() + h; if (st.x) h = xDlg() + h;
    var box = ctx.panel(h); if (!box) return; if (st.cha) chaWire(box); if (st.x) xWire(box);
    box.querySelectorAll('.e3st[data-i]').forEach(function(el){ var i = +el.dataset.i;
      if (i >= 0) { el.onclick = function(e){ if (e.target.closest('.e3b')) return; st.sel = st.sel === i ? -1 : i; panel(); }; el.ondblclick = function(e){ if (e.target.closest('.e3b')) return; tlEdit(i); }; }
      el.oncontextmenu = function(e){ e.preventDefault(); tlMenu(e, i); }; });
    var me = box.querySelector('.e3end'); if (me) me.onclick = function(){ setAt(null); };
    box.querySelectorAll('.e3mk:not(.end)').forEach(function(m){ m.onpointerdown = function(e){ if (e.target.closest('.e3b')) return; e.preventDefault(); tlDrag(box, e); }; });
    box.querySelectorAll('.e3b').forEach(function(b){ if (b.classList.contains('e3end')) return; b.onclick = function(){ var i = +b.dataset.i; if (b.dataset.a === 'del') del(i);
      else if (b.dataset.a === 'eye') { var L3 = JSON.parse(JSON.stringify(ops())); if (L3[i].hide) delete L3[i].hide; else L3[i].hide = true; apply(L3, '手順 ' + (i + 2) + ' の スケッチを ' + (L3[i].hide ? '隠しました' : '出します')); }
      else { var L2 = JSON.parse(JSON.stringify(ops())); L2[i].off = !L2[i].off; if (!L2[i].off) delete L2[i].off; apply(L2, '手順 ' + (i + 2) + ' を ' + (L2[i].off ? '止めました' : '使います'), L2[i].off ? null : i); } }; });
    box.querySelectorAll('.e3fk').forEach(function(sl){ sl.onchange = function(){ var i = +sl.dataset.i, L = JSON.parse(JSON.stringify(ops())), op = L[i]; if (!op) return; var r = ev(op.r);
      delete op.k; delete op.r2; delete op.a; delete op.fl; if (sl.value === 'two') { op.k = 'two'; op.r2 = r1(r / 2); } else if (sl.value === 'ang') { op.k = 'ang'; op.a = 30; } apply(L, '手順 ' + (i + 2) + ' の 面取りを 直しました', i); }; });
    box.querySelectorAll('.e3fl').forEach(function(b){ b.onclick = function(){ var i = +b.dataset.i, L = JSON.parse(JSON.stringify(ops())); if (!L[i]) return; if (L[i].fl) delete L[i].fl; else L[i].fl = true; apply(L, '手順 ' + (i + 2) + ' の 面取りの 向きを 入れ替えました', i); }; });
    box.querySelectorAll('.e3sk').forEach(function(b){ b.onclick = function(){ skRedo(+b.dataset.i); }; });
    box.querySelectorAll('.e3skx').forEach(function(b){ b.onclick = function(){ var i = +b.dataset.i; end(); st.cmd = 'x'; st.xNeg = false; ctx.tool('x'); xFromSk(i); }; });
    box.querySelectorAll('.e3rg').forEach(function(b){ b.onclick = function(){ rgRedo(+b.dataset.i); }; });
    box.querySelectorAll('.e3rf').forEach(function(b){ b.onclick = function(){ reFace(+b.dataset.i); }; });
    box.querySelectorAll('.e3re').forEach(function(b){ b.onclick = function(){ reEdge(+b.dataset.i); }; });
    box.querySelectorAll('.e3rok').forEach(function(b){ b.onclick = function(){ if (st.phase === 'reFace') reFaceDone(); else if (st.phase === 'reEdges') reEdgeDone(); }; });
    box.querySelectorAll('.e3rno').forEach(function(b){ b.onclick = function(){ end('選び直しを やめました'); }; });
    box.querySelectorAll('.e3f').forEach(function(inp){ inp.onchange = function(){ setField(+inp.dataset.i, inp.dataset.k, inp.value); }; inp.onkeydown = function(e){ if (e.key === 'Enter') inp.blur(); e.stopPropagation(); }; });
  }
  // ── タイムライン（v0.9.168・本人「fusion360 の 様に さかのぼって 編集や 作業を 挿入」）──
  // 印（st.at）より 後の 手順は 灰色で 3D に 出さない。新しい 手順は 印の 所に 入る。直した あと 後の 手順は 作り直し（作れない 手順は 赤 ⚠ で とばす）
  function setAt(n, msg){ end(); var L = ops(); st.at = n == null || n >= L.length ? null : Math.max(0, n); st.pick = null; st.rh = null; build(); panel();
    ctx.prompt(msg || (st.at == null ? '最後まで 戻しました（ぜんぶの 手順）' : '手順 ' + (st.at + 1) + ' まで 戻しました。新しい 手順は ここに 入ります（［⏩ 最後へ］で 戻る）')); }
  function tlEdit(i){ var op = ops()[i]; if (!op) return; st.sel = i;
    if (op.t === 'sk') skRedo(i); else if (op.skRef && skIdx(op.skRef) >= 0 && (op.t === 'ext' || op.t === 'cut')) rgRedo(i);   // 終わると 前の 印へ
    else setAt(i + 1, '手順 ' + (i + 2) + ' を 直します（この 時点の 形）。右の 欄で 数を 直す →［⏩ 最後へ］'); }
  function tlMenu(e, i){ tlClose(); var L = ops(), op = L[i], it = [];
    if (i < 0) it.push(['back', '⏪ ここまで 戻す（形の はじめ）']);
    else { it.push(['edit', '✏ 直す（この 時点の 形で）'], ['back', '⏪ ここまで 戻す（後に 入れる）'], ['before', '➕ この 前に 入れる'], ['off', op && op.off ? '使う' : '止める'], ['del', '✕ 消す']); }
    if (st.at != null) it.push(['end', '⏩ 最後へ']);
    var m = document.createElement('div'); m.className = 'e3menu'; m.innerHTML = it.map(function(a){ return '<div data-a="' + a[0] + '">' + a[1] + '</div>'; }).join('');
    m.style.left = e.clientX + 'px'; m.style.top = e.clientY + 'px'; document.body.appendChild(m); st.menu = m;
    var r = m.getBoundingClientRect(); if (r.right > innerWidth) m.style.left = Math.max(0, innerWidth - r.width - 4) + 'px'; if (r.bottom > innerHeight) m.style.top = Math.max(0, innerHeight - r.height - 4) + 'px';
    m.onclick = function(ev2){ var a = ev2.target.dataset.a; tlClose(); if (!a) return;
      if (a === 'edit') tlEdit(i); else if (a === 'back') setAt(i + 1); else if (a === 'before') setAt(i); else if (a === 'end') setAt(null);
      else if (a === 'del') del(i); else if (a === 'off') { var L2 = JSON.parse(JSON.stringify(ops())); L2[i].off = !L2[i].off; if (!L2[i].off) delete L2[i].off; apply(L2, '手順 ' + (i + 2) + ' を ' + (L2[i].off ? '止めました' : '使います'), L2[i].off ? null : i); } };
    setTimeout(function(){ document.addEventListener('pointerdown', tlAway, true); }, 0); }
  function tlAway(e){ if (st.menu && !st.menu.contains(e.target)) tlClose(); }
  function tlClose(){ if (st.menu) { st.menu.remove(); st.menu = null; } document.removeEventListener('pointerdown', tlAway, true); }
  // 印を ドラッグ：放した 高さより 上に ある 手順の 数
  function tlDrag(box, e0){ var rows = Array.prototype.slice.call(box.querySelectorAll('.e3st[data-i]')).filter(function(r){ return +r.dataset.i >= 0; }), ln = document.createElement('div'); ln.className = 'e3mkg'; box.appendChild(ln);
    var at = function(y){ var n = 0; rows.forEach(function(r){ var b = r.getBoundingClientRect(); if (b.top + b.height / 2 < y) n = Math.max(n, +r.dataset.i + 1); }); return n; };
    var mvf = function(e){ var n = at(e.clientY), br = box.getBoundingClientRect(), r = n > 0 ? rows.filter(function(x){ return +x.dataset.i === n - 1; })[0] : box.querySelector('.e3base'); if (!r) return; var b = r.getBoundingClientRect(); ln.style.top = (b.bottom - br.top + box.scrollTop) + 'px'; };
    var up = function(e){ document.removeEventListener('pointermove', mvf); document.removeEventListener('pointerup', up); ln.remove(); setAt(at(e.clientY)); };
    document.addEventListener('pointermove', mvf); document.addEventListener('pointerup', up); mvf(e0); }
  // スケッチを かき直す：その スケッチの 時点に 戻して かく（面の 外形も その 時点）→ 終わったら 前の 印へ
  function skRedo(i){ var op = ops()[i]; if (!op) return; var at0 = st.at; end(); st.at = i + 1 >= ops().length ? null : i + 1; build(); panel();
    var ol0 = olOf(op.pl), back = function(){ st.at = at0 != null && at0 < ops().length ? at0 : null; build(); panel(); };
    sketchOf(op.pl, op.sk, '手順 ' + (i + 2) + ' の 形', function(loops, dims, en){ if (!loops) { back(); ctx.prompt('かき直しを やめました'); return; }
      if (!(en && en.length) && !loops.length) { back(); ctx.prompt('何も かいて いない ので 変えて いません'); return; }
      var L = JSON.parse(JSON.stringify(ops())); L[i].sk = loops; if (en && en.length) { L[i].en = en; L[i].ol = ol0; } else { delete L[i].en; delete L[i].ol; }
      if (dims && dims.length) L[i].skd = dims; else delete L[i].skd; var nn = skSync(L, i); st.at = at0 != null && at0 < L.length ? at0 : null;
      apply(L, '手順 ' + (i + 2) + ' の 形を かき直しました' + (nn ? '（この スケッチの 押し出し ' + nn + ' 個も）' : '')); build(); panel(); }, op.skd, op.en); }
  // 押し出しの 選ぶ 所を 変える：その 押し出しの 時点に 戻し、今 選んで いる 所（rg か 前の 形の 中の 所）を 選んだ 状態で
  function rgRedo(i){ var op = ops()[i]; if (!op || !op.skRef) return; var si = skIdx(op.skRef); if (si < 0) return; var at0 = st.at; end();
    var seeds = op.rg ? op.rg : (function(){ var F = regsOf(ops()[si]), K = (op.sk || []).map(evSk), inK = function(p, k){ return k.k === 'circ' ? Math.hypot(p[0] - k.c[0], p[1] - k.c[1]) < k.r : SR.inRing(p, k.pts); };
      return F.filter(function(g){ var n = 0; K.forEach(function(k){ if (inK(g.seed, k)) n += k.hole ? -1 : 1; }); return n > 0; }).map(function(g){ return g.seed; }); })();
    st.at = i + 1 >= ops().length ? null : i + 1; st.cmd = 'x'; ctx.tool('x'); xFromSk(si, seeds, i); if (st.x) st.x.at0 = at0; }
  // 押し引きの 面・R／面取りの 辺を 選び直す（v0.9.176 本人「面取りの 対象が なくなった エラー」で その 手順の まま 選び直す）：
  //   その 手順の 時点（st.at＝i）の 形で、今 覚えて いる 面・辺を 先に 選んだ 状態に して 出す → 押して 足す・外す → Enter／［✓ 決める］。前の 印へ 戻る
  function reStart(i, ph){ var op = ops()[i]; if (!op) return null; var at0 = st.at; end(); st.reI = i; st.reAt0 = at0; st.sel = i; st.at = i; st.cmd = 're'; st.phase = ph; build(); return op; }
  function reFace(i){ var op = reStart(i, 'reFace'); if (!op) return; st.xF = ppPre(op); drawSel(); panel();
    ctx.prompt('手順 ' + (i + 2) + ' の 面を 選び直す：平らな 面を 押す（Shift／Ctrl＋クリックで いくつも）→ Enter・Esc で やめる'); }
  function reEdge(i){ var op = reStart(i, 'reEdges'); if (!op) return; ctx.tool(op.t); var E = edges();
    (op.e || []).forEach(function(q){ var p = q.p.map(ev), b = -1, bd = 0.5; E.forEach(function(ed, k){ var d = Math.hypot(ed.mid[0] - p[0], ed.mid[1] - p[1], ed.mid[2] - p[2]); if (d < bd) { bd = d; b = k; } }); if (b >= 0 && st.edges.indexOf(b) < 0) st.edges.push(b); });
    drawSel(); panel(); ctx.prompt('手順 ' + (i + 2) + ' の 辺を 選び直す：辺を 押すと 足す・外す（今 ある 辺は オレンジ ' + st.edges.length + ' 本）→ Enter・Esc で やめる'); }
  function reBack(){ var a0 = st.reAt0, n = ops().length; st.phase = null; st.cmd = null; st.edges = []; st.xF = []; ctx.tool(null); st.at = a0 != null && a0 < n ? a0 : null; }
  function reFaceDone(){ var i = st.reI, L = JSON.parse(JSON.stringify(ops())), o = L[i], F = st.xF.slice(); if (!o) { end(); return; } if (!F.length) { ctx.prompt('面を 押して ください'); return; }
    o.pl = F[0].ref.pl; o.c = F[0].c; o.nm = F[0].nm; if (F.length > 1) o.fs = F.slice(1).map(function(f){ return { pl:f.ref.pl, c:f.c, nm:f.nm }; }); else delete o.fs; delete o.bad; reBack();
    apply(L, '手順 ' + (i + 2) + ' の 面を 選び直しました（' + F.length + ' 面）', i); build(); panel(); }
  function reEdgeDone(){ var i = st.reI, L = JSON.parse(JSON.stringify(ops())), o = L[i]; if (!o) { end(); return; } if (!st.edges.length) { ctx.prompt('辺を 押して ください（1 本 以上）'); return; }
    var E = edges(); o.e = st.edges.map(function(k){ return { p:E[k].mid.map(r1v) }; }); delete o.bad; var n = st.edges.length; reBack();
    if (!apply(L, '手順 ' + (i + 2) + ' の 辺を 選び直しました（' + n + ' 本）', i)) { build(); panel(); return; } build(); panel(); }
  // 押した 面 → 押し引きの 面（面の 平面・まん中・名前）。fk＝今の 形の 面の 番号（同じ 面か を 見る）
  function faceIt(f){ var r = faceRef(f), q = info().shape.faces[f.fk].center, P = plFrame(r.pl), a = [q.x, q.y, q.z], d = [a[0] - P.o[0], a[1] - P.o[1], a[2] - P.o[2]];
    return { ref:r, c:[r1(dot(d, P.x)), r1(dot(d, P.y))], a:a, n:r.pl.n, nm:faceName(f.n), fk:f.fk, fg:f.fg, tri:f.tri, pt:f.pt }; }
  function selToggle(it){ var j = -1; st.xF.forEach(function(f, k){ if (f.fk === it.fk) j = k; }); if (j >= 0) st.xF.splice(j, 1); else st.xF.push(it); drawSel(); }
  // 手順の 面（1 つ め＋fs）を 今の 形の 面に（applyOps の ppTool と 同じ：その 平面で まん中に いちばん 近い 平らな 面）
  function ppPre(op){ var I = info(), out = []; if (!I) return out;
    [{ pl:op.pl, c:op.c, nm:op.nm }].concat(op.fs || []).forEach(function(f){ if (!f.pl) return; var F = plFrame(f.pl), c = f.c || [0, 0], P = [0, 1, 2].map(function(j){ return F.o[j] + F.x[j] * ev(c[0]) + F.y[j] * ev(c[1]); }), b = -1, bd = Infinity;
      I.shape.faces.forEach(function(fc, k){ if (fc.geomType !== 'PLANE') return; var q = fc.center, m = fc.normalAt(q); if (m.x * F.n[0] + m.y * F.n[1] + m.z * F.n[2] < 0.999) return;
        if (Math.abs((q.x - F.o[0]) * F.n[0] + (q.y - F.o[1]) * F.n[1] + (q.z - F.o[2]) * F.n[2]) > 0.2) return; var d = Math.hypot(q.x - P[0], q.y - P[1], q.z - P[2]); if (d < bd) { bd = d; b = k; } });
      if (b < 0 || out.some(function(x){ return x.fk === b; })) return; var q2 = I.shape.faces[b].center;
      out.push({ ref:{ pl:f.pl }, c:f.c, a:[q2.x, q2.y, q2.z], n:f.pl.n, nm:f.nm, fk:b, fg:I.fg && I.fg[b], tri:{ normal:new THREE.Vector3() }, pt:new THREE.Vector3() }); });
    return out; }
  // 押し引きの 窓を 選んだ 面で 開く
  function xOpenFaces(){ var F = st.xF.slice(); st.xF = []; if (!F.length) return; var o = { kind:'face', F:F }; xFaces(o); xOpen(o); }
  function xFaces(o){ var F = o.F, f = F[0]; o.ref = f.ref; o.c = f.c; o.a = f.a; o.n = f.n; o.nm = f.nm + (F.length > 1 ? ' ほか ' + (F.length - 1) + ' 面' : ''); }
  // 矢印が 出た あと：面を 押して 足す・外す。3D は 下見で 動いた 形 なので、選んだ 面が 動いた 先（a＋n·d）も 同じ 面と 見る
  function xFaceToggle(e){ var x = st.x, f = pickFace(e); if (!f) return; if (!f.flat || !(f.fk >= 0)) { ctx.prompt('平らな 面を 押して ください'); return; }
    // 同じ 向きで、動いた 先の 平面（下見が 作れない ときは 元の 平面）に ある 選んだ 面の うち まん中が いちばん 近い もの
    var q = info().shape.faces[f.fk].center, c = [q.x, q.y, q.z], d = x.err || x.thru ? 0 : x.d, j = -1, bd = Infinity;
    x.F.forEach(function(s, k){ if (dot(f.n, s.n) < 0.999 || Math.abs(dot(s.n, c) - dot(s.n, s.a) - d) > 0.3) return; var m = Math.hypot(c[0] - s.a[0], c[1] - s.a[1], c[2] - s.a[2]); if (m < bd) { bd = m; j = k; } });
    if (j >= 0) { if (x.F.length === 1) { ctx.prompt('最後の 1 面は 外せません（やめる ときは Esc）'); return; } x.F.splice(j, 1); }
    else x.F.push(faceIt(f));
    xFaces(x); xPrev(true); panel(); ctx.prompt('押し出し（' + x.nm + '）：面を 押すと 足す・外す → ● を ドラッグ か 数 → Enter／OK'); }

  // 言葉で直す（v0.9.237・zumen-kotoba.js）
  function swap(t, ps){ ps.forEach(function(p){ t = String(t).replace(/R\s*(\d+(?:\.\d+)?)(\s*[（(]?\s*上から\s*)(\d+(?:\.\d+)?)/g, function(m, r, a, n){ return p.t0 != null && Math.abs(+n - p.t0) < 1 && (p.R0 == null || Math.abs(+r - p.R0) < 0.6) ? 'R' + (p.R1 || r) + a + p.t1 : m; });
    var v = p.mv; if (v && v.all && v.dia0 && v.dia1 && (v.dia0 !== v.dia1 || v.dp0 !== v.dp1)) t = holeText(t, v); }); return t; }
  // 「Φ8 深55」「8×8 深 55」の 数を 今の 穴に
  function holeText(t, v){ var n = '(\\d+(?:\\.\\d+)?)', eq = function(a, b){ return b != null && Math.abs(+a - b) < 0.6; }, z = function(x){ return String(Math.round(x * 10) / 10); };
    return String(t).replace(new RegExp('(?:([φΦ⌀]\\s*)' + n + '|' + n + '(\\s*[×xX]\\s*)' + n + ')(?:(\\s*深さ?\\s*)' + n + ')?', 'g'), function(m, a, d, w, x, h, k, e){ var dd = d || w; if (!eq(dd, v.dia0) || h && !eq(h, v.dia0) || k && !eq(e, v.dp0)) return m; var c = z(v.dia1);
      return (a ? a + c : c + x + c) + (k ? v.dp1 >= 9999 ? '　貫通' : k + z(v.dp1) : ''); }); }
  var kb = KB.create({ undo:undo, redo:redo, ctx:ctx, st:st, dom:dom, over:over, view:view, ops:ops, info:info, build:build, panel:panel, tryBuild:tryBuild, snapU:snapU, restU:restU, pickFace:pickFace, pickEdge:pickEdge, edges:edges, fat:fat, faceHi:faceHi, lineOf:lineOf, faceIt:faceIt, faceName:faceName, plFrame:plFrame, ev:ev, label:label, delFace:delFace, skSync:skSync, drawSel:drawSel, end:end, swap:swap, texts:function(ps){ if (ps.length && ctx.texts) ctx.texts(ps); } });
  build(); panel(); ctx.prompt('3D：左の［押し出し］［✎ スケッチ］［R］［面取り］［鏡像］か、E（Q）・SK・F・CHA・MI を 打って Enter');
  return { delFace:delFace, start:start, key:key, panel:panel, resize:function(){ V.resize(); }, refit:function(){ V.refit(); }, rebuild:build, busy:function(){ return !!st.cmd; },
    dispose:function(){ tlClose(); V.dispose(); if (eyeB.parentNode) eyeB.remove(); }, cancel:function(){ end(); }, swap:swap, holeText:holeText, endMove:KB.endMove, kbDrop:function(){ kb.drop(); }, kbOver:function(c){ kb.over(c); }, kbOpen:function(){ kb.open(); },
    dbg:{ kb:kb, cam:cam, dom:dom, edges:function(){ return edges(); }, ops:ops, info:info, st:st, setAt:setAt, put1:put1, apply:apply, regsOf:regsOf, xFromSk:xFromSk, xOk:xOk, scr:function(p){ return scr(p, info()); }, end:end, pickK:function(k){ var I = info(); st.pick = { fg:I.fg[k], tri:{ normal:new THREE.Vector3(0, 1, 0) }, pt:new THREE.Vector3() }; drawSel(); } } };   // ためしの 道具（画面の テスト 用）
}
