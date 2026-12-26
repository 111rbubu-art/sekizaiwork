// 組み立て（kumitate.html）の 3D 表示（Three.js r160・同梱）。位置と 大きさは kumitate-engine.js の 答え（boxes）を 使う
import * as THREE from './lib/three-0.160.0/three.module.min.js';
import { OrbitControls } from './lib/three-0.160.0/OrbitControls.js?v=2';
import { partGroup, featureEdges, fusionMouse, useOcc, occOn } from './zumen-3d.js?v=0.9.234';

export function create(box, onPick, onDbl, onCtx, onBox){
  var renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0xf3f5f8);
  box.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';
  var scene = new THREE.Scene();
  var cam = new THREE.PerspectiveCamera(32, 1, 10, 60000);
  var controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.495;
  fusionMouse(controls, renderer.domElement, function(){ fit(); });
  // ホイールの ズーム：近づき すぎ・離れ すぎで 消えない ように 距離に 限りを つけ、近い・遠い 切る 面（near・far）を 距離に 合わせて 毎回 直す
  controls.minDistance = 300; controls.maxDistance = 40000; controls.zoomSpeed = 0.8;
  function clip(){ var d = cam.position.distanceTo(controls.target); var n = Math.max(1, d / 200), f = Math.max(d * 30, 60000); if (Math.abs(cam.near - n) > n * 0.2 || cam.far !== f) { cam.near = n; cam.far = f; cam.updateProjectionMatrix(); } }
  controls.addEventListener('change', clip);
  var hemi = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.5); scene.add(hemi);
  var dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(800, 1500, 1200); scene.add(dl);
  var dl2 = new THREE.DirectionalLight(0xffffff, 0.45); dl2.position.set(-900, 600, -700); scene.add(dl2);
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({ color:0xdcdcd6, roughness:1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1; scene.add(ground);
  var grid = new THREE.GridHelper(12000, 120, 0xc4c4bc, 0xcbcbc4); scene.add(grid);
  var group = new THREE.Group(); scene.add(group);
  // ── 写実（v0.8.164 本人「左の 様な 感じに」）：線なし・格子なし・単色の 背景・周りの 映り込み（空の グラデーション＋光の 板）・やわらかい 影・ACES・磨きの 艶 ──
  var envTex = null, baseG = new THREE.Group(); scene.add(baseG);
  // 映り込む 周り：上が 明るい 空・横は 灰・下は 暗い ＋ 上の 前と 横に 白い 光の 板（磨いた 面に 照りが 出る）
  function envOf(){ if (!envTex) { var pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
      var sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false,
        vertexShader:'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:'varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(vec3(0.42,0.43,0.48), vec3(0.95,0.96,1.0), pow(y, 1.1)) : mix(vec3(0.42,0.43,0.48), vec3(0.03,0.03,0.035), pow(-y, 0.35)); gl_FragColor = vec4(c, 1.0); }' }));
      es.add(sky);
      [[-20, 26, -22, 24, 10, 5.0], [-16, 14, 26, 16, 5, 5.0], [26, 10, 8, 4, 12, 3.0]].forEach(function(q){ var pl = new THREE.Mesh(new THREE.PlaneGeometry(q[3], q[4]), new THREE.MeshBasicMaterial({ color:new THREE.Color(q[5], q[5], q[5]), side:THREE.DoubleSide })); pl.position.set(q[0], q[1], q[2]); pl.lookAt(0, 0, 0); es.add(pl); });
      envTex = pm.fromScene(es, 0.02).texture; pm.dispose(); } return envTex; }
  // 艶の 強さ（GLOSS 0＝弱・1＝中・2＝強）。磨いた 石は 色が 濃く 見える（濡れ色）ので 石目の 写真を 少し 濃く する
  var GLOSS = 2, GL_P = [{ r:0.4, cc:0.6, ccr:0.08, env:0.7, wet:1.0 }, { r:0.32, cc:1, ccr:0.03, env:1.0, wet:1.15 }, { r:0.26, cc:1, ccr:0.012, env:1.25, wet:1.3 }];
  var wetU = { value:1 };
  // 写実の 面の 境（水垂・面取りの 折れ目 など）に 薄い 光の 線（v0.8.166 本人「水垂を もう 少し 目立たせる」）。磨いた 角が 光る ように 白を 薄く
  var REDGE = true, edgeMat = new THREE.LineBasicMaterial({ color:0xffffff, transparent:true, opacity:0.25, depthWrite:false });
  function setRealEdge(on){ REDGE = !!on; if (last && MODE === 'real') update(last.r, last.col, last.sel, last.site, false); }
  // ── 石どうしの 映り込み（v0.8.164 本人「お客様に 提出する 資料を エクスポートする 時に」）：書き出す ときだけ。
  //    部材の 天端の 高さ ごとに、その 面を 鏡に した カメラで 描き（Reflector と 同じ 求め方）、上を 向いた 天端に 薄く 重ねる ──
  var RLV = new Map();   // 天端の 高さ（mm を 丸め）→ { y, map, mat, on }
  function rlvOf(y){ var k = Math.round(y), L = RLV.get(k); if (!L) { L = { y:y, map:{ value:null }, mat:{ value:new THREE.Matrix4() }, on:{ value:0 } }; RLV.set(k, L); } return L; }
  var reflK = { value:0.4 };
  function reflHook(mat, L){ var prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey;
    mat.onBeforeCompile = function(sh, r){ if (prev) prev.call(mat, sh, r);
      sh.uniforms.reflMap = L.map; sh.uniforms.reflMat = L.mat; sh.uniforms.reflOn = L.on; sh.uniforms.reflY = { value:L.y }; sh.uniforms.reflK = reflK;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRwp; varying vec3 vRwn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRwp = (modelMatrix * vec4(transformed, 1.0)).xyz; vRwn = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D reflMap; uniform mat4 reflMat; uniform float reflOn; uniform float reflY; uniform float reflK; varying vec3 vRwp; varying vec3 vRwn;')
        .replace('#include <opaque_fragment>', 'if (reflOn > 0.5 && vRwn.y > 0.95 && abs(vRwp.y - reflY) < 3.0) { vec4 tc = reflMat * vec4(vRwp, 1.0); vec3 rc = texture2DProj(reflMap, tc).rgb; outgoingLight = mix(outgoingLight, rc, reflK); }\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = function(){ return (pk ? pk.call(mat) : '') + '-refl'; };
    return mat; }
  function reflRender(){
    var sz = renderer.getDrawingBufferSize(new THREE.Vector2()), rts = [], vc = new THREE.PerspectiveCamera(), n = new THREE.Vector3(0, 1, 0);
    var cp = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), rot = new THREE.Matrix4().extractRotation(cam.matrixWorld), au = renderer.shadowMap.autoUpdate;
    RLV.forEach(function(L){ L.on.value = 0; });
    renderer.shadowMap.autoUpdate = false;
    RLV.forEach(function(L){
      if (cp.y <= L.y + 1) return;   // 下から 見る 天端は 映さない
      var P = new THREE.Vector3(controls.target.x, L.y, controls.target.z);
      var view = new THREE.Vector3().subVectors(P, cp).reflect(n).negate().add(P);
      var look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cp), tg = new THREE.Vector3().subVectors(P, look).reflect(n).negate().add(P);
      vc.position.copy(view); vc.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); vc.lookAt(tg); vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
      L.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
      var rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type:THREE.HalfFloatType }); rts.push(rt);
      renderer.clippingPlanes = [new THREE.Plane(n, -(L.y + 0.5))];   // 天端より 下は 映さない
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vc); renderer.setRenderTarget(null); renderer.clippingPlanes = [];
      L.map.value = rt.texture; L._on = 1; });
    renderer.shadowMap.autoUpdate = au;
    RLV.forEach(function(L){ L.on.value = L._on ? 1 : 0; L._on = 0; });
    return function(){ RLV.forEach(function(L){ L.on.value = 0; L.map.value = null; }); rts.forEach(function(rt){ rt.dispose(); }); };
  }
  function setGloss(g){ GLOSS = Math.max(0, Math.min(2, g | 0)); if (last && MODE === 'real') update(last.r, last.col, last.sel, last.site, false); }
  function applyLook(){ var real = MODE === 'real';
    renderer.toneMapping = real ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; renderer.toneMappingExposure = real ? 0.95 : 1;
    renderer.setClearColor(real ? 0xaeb0c4 : 0xf3f5f8); scene.environment = real ? envOf() : null;
    renderer.shadowMap.enabled = real; renderer.shadowMap.type = THREE.PCFSoftShadowMap; dl.castShadow = real; dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0004; dl.shadow.normalBias = 1.5; dl.shadow.radius = 4;
    grid.visible = !real; if (real) ground.visible = false; setLight(LT); }
  var jMeshes = [], JM = null;   // 砂利の 板（押して 外す ため）
  var meshes = [], wakuMeshes = [], wakuTags = [], areaRects = [], ancMeshes = [], alive = true, fitted = false, last = null, viewName = '3d';
  var badMat = new THREE.MeshBasicMaterial({ color:0xd92020, transparent:true, opacity:0.32, depthWrite:false, side:THREE.DoubleSide }), badLine = new THREE.LineBasicMaterial({ color:0xb42020 });
  var jmMat = new THREE.MeshBasicMaterial({ color:0x06b6d4, transparent:true, opacity:0.35, depthWrite:false, side:THREE.DoubleSide }), jmLine = new THREE.LineBasicMaterial({ color:0x0e7490 }), jmWMat = new THREE.MeshBasicMaterial({ color:0xf59e0b, transparent:true, opacity:0.4, depthWrite:false, side:THREE.DoubleSide }), jmWLine = new THREE.LineBasicMaterial({ color:0xb45309 });
  var ghostLine = new THREE.LineBasicMaterial({ color:0x334155, transparent:true, opacity:0.28, depthWrite:false });
  var lineMat = new THREE.LineBasicMaterial({ color:0x1a1a1a }), darkLine = new THREE.LineBasicMaterial({ color:0x9aa0a8 }), selMat = new THREE.LineBasicMaterial({ color:0xe07a1f }), selDash = new THREE.LineDashedMaterial({ color:0xe07a1f, dashSize:14, gapSize:10 }), hitMat = new THREE.LineBasicMaterial({ color:0xd92020 }), kidMat = new THREE.LineBasicMaterial({ color:0xf0a050 });   // 子（親と 一緒に 動く）＝薄い 橙 v0.8.272

  function size(){ var w = box.clientWidth || 300, h = box.clientHeight || 300; renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'; cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; }
  new ResizeObserver(size).observe(box); size();

  // 線のみ の 線の 色：ソリッドの 色の まま。明るい 色（黄・既製品の 灰 など）は 白い 地で 見える ように 少し 濃く
  function colLine(c){ var q = c.getHSL({}), cc = c.clone(); if (q.l > 0.5) cc.setHSL(q.h, q.s, 0.5); return new THREE.LineBasicMaterial({ color:cc }); }
  // 材質は すぐ 捨てず、次に 描いた あとで 捨てる（v0.8.272 本人「モデルを 動かすと 重い」）。
  //   すぐ 捨てると 同じ 描き方（シェーダー）を 使う 材質が 0 に なり、three が プログラムを 消して 次の 描画で 作り直して いた（動かす 1 歩で 約 5 本）。
  //   新しい 材質が 同じ プログラムを 使って から 前の 材質を 捨てれば、作り直さない
  var MBIN = [];
  function matBin(m){ if (!m) return; [].concat(m).forEach(function(x){ if (x && MBIN.indexOf(x) < 0) MBIN.push(x); }); if (MBIN.length > 3000) MBIN.splice(0, MBIN.length - 3000).forEach(function(x){ x.dispose(); }); }
  function matFlush(){ if (!MBIN.length) return; var L = MBIN; MBIN = []; L.forEach(function(x){ x.dispose(); }); }
  function clear(){ wtMap = new WeakMap(); var keep = [ghostLine, edgeMat, lineMat, darkLine, selMat, selDash, hitMat, kidMat, badMat, badLine, jmMat, jmLine, jmWMat, jmWLine]; while (group.children.length) { group.children.pop().traverse(function(c){ if (c.geometry && !c.geometry.userData.cached) c.geometry.dispose(); if (c.material && keep.indexOf(c.material) < 0) matBin(c.material); }); } meshes = []; wakuMeshes = []; wakuTags = []; jMeshes = []; ancMeshes = []; }

  // 形の ある 部材の 立体（CSG・面の ならし・かどの 線）は 重いので、形が 同じ 間は 作り直さない。
  // 選ぶ・敷地を 打つ などで update が 来ても、形の 中身（JSON）が 同じなら 前に 作った 形を 写して 色と 線だけ 付け直す
  var cache = new Map(), CACHE_MAX = 80, phMat = new THREE.MeshBasicMaterial(), phLine = new THREE.LineBasicMaterial();
  // 形の 鍵＝形を 決める 中身（寸法 params・dims と 形 components）だけ（v0.8.303 本人「起動が 遅い」）。
  //   前は 部材の 写し 全部（加工図面 sketch・絵 kzu・見本 mihon・版・保存日 など 1 部材 500 KB）を 鍵に して いて、
  //   SP から 読み直して 加工図面が 付いた だけで 鍵が 変わり、同じ 形を もう 1 回 作って いた（花立 10 秒 × 2）
  function shapeKey(shp){ try { if (shp && shp.components) return JSON.stringify({ p:shp.params || null, d:shp.dims || null, c:shp.components });
      return JSON.stringify(shp, function(k, v){ return k === 'thumb' ? undefined : v; }); } catch (e) { return null; } }
  function shapeProto(shp){
    var key = shapeKey(shp), hit = key && cache.get(key);
    if (hit) { cache.delete(key); cache.set(key, hit); return hit; }   // 使った 順に 並べ直す（古い ものから 捨てる）
    // 3D の 手順（加工図面の［3D］で 足した 押し出し・押し引き など・views.ops）が ある 部材は CAD の しくみ（OpenCascade）で 作る（段階 4・v0.8.134）。
    //   しくみを 読む 間は 前の 形で 出し、読めたら 作り直す。手順の ない 部材は 今まで どおり
    var m = window.BZ.model(shp, window.BZ.solve(shp)), ops = hasOps(m);
    if (ops && !occOn()) { loadOcc(); return phOf(m, shp, key); }
    // v0.8.264 本人「部材を 差し替えると フリーズ した ように なる。読み込み中なら 表示して」：
    //   3D の 手順の ある 部材を CAD の しくみで 作るのは 1 個 1〜数 秒 かかり、その 間 画面が 止まって いた（ほかの 部材を 押しても 反応 なし）。
    //   まず 仮の 形で 出し、本物は 下の 欄に「3D の 形を 作り中」を 出して から 1 個ずつ 間を あけて 作る（でき次第 差し替わる）
    if (ops && key) { occQueue(key, shp); return phOf(m, shp, key); }
    // v0.8.294 本人「開くのに 20 秒」（花立 6.5 秒・水鉢 5 秒＝図から 作る 部材の CSG）：図から 作る 部材は
    //   ① まず 仮の 箱で 出し ② PC（IndexedDB）に 覚えた 形が あれば それ、無ければ 1 個ずつ 作って 覚える（でき次第 差し替わる）
    if (key && GEO_ON && hasViews(m)) { geoQueue(key, shp); return boxOf(m, key); }
    var pg = partGroup(m, true, phMat, phLine, ops ? phMat : null);
    pg.traverse(function(o){ if (o.geometry) o.geometry.userData.cached = true; });
    // 3D の 手順で 箱より 外へ 出た 部材（v0.8.155）：置く 箱は 3D の 外形 なので、形の 外形の 底面の 中心を 0 に 合わせる
    if (ops && window.BZ.grow && window.BZ.grow(shp)) { var bb = new THREE.Box3().setFromObject(pg); if (isFinite(bb.min.y)) { var wr = new THREE.Group(); pg.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); wr.add(pg); pg = wr; } }
    if (key) { cache.set(key, pg); trim(); }
    return pg;
  }
  // 仮の 形（CAD の しくみを 使わない 三角の 形）。3D の 手順で 外へ 出た 分は 外形に 伸ばす。同じ 形の 間は 覚えて おく
  var phCache = new Map();
  function phOf(m, shp, key){ var hit = key && phCache.get(key); if (hit) return hit;
    var pg0 = partGroup(m, true, phMat, phLine); pg0.traverse(function(o){ if (o.geometry) o.geometry.userData.cached = true; });
      // v0.8.184 本人「切出水鉢だけ 小さい サイズで 読み込まれてから 大きさが 変わる」：しくみ（約 23 MB）を 読む 間の 仮の 形は 手順（押し引きで 外へ 出す 耳・高さ）を 入れて いない ので
      //   2D の 大きさ（394×348×142）で 出て いた。仮の 形を 3D の 外形（BZ.grow・424×378×151）に 伸ばして 置く（しくみが 読めたら 本物に 差し替わる）
      var g0 = window.BZ.grow && window.BZ.grow(shp), bb0 = g0 && new THREE.Box3().setFromObject(pg0);
      if (g0 && isFinite(bb0.min.y)) { var sz = bb0.getSize(new THREE.Vector3()), W0 = sz.x + g0.x0 + g0.x1, H0 = sz.y + g0.h0 + g0.h1, D0 = sz.z + g0.d0 + g0.d1, wr0 = new THREE.Group();
        pg0.scale.set(W0 / sz.x, H0 / sz.y, D0 / sz.z); pg0.position.set(-(bb0.min.x + bb0.max.x) / 2 * W0 / sz.x, -bb0.min.y * H0 / sz.y, -(bb0.min.z + bb0.max.z) / 2 * D0 / sz.z); wr0.add(pg0); pg0 = wr0; }
    if (key) { phCache.set(key, pg0); if (phCache.size > 40) phCache.delete(phCache.keys().next().value); }
    return pg0; }
  // ── 作った 3D の 形を PC に 覚える（v0.8.294・案 1＋2）──
  //   鍵＝形の 中身（shapeKey）＋3D を 作る しくみの 版（関数の 中身の 印）。しくみが 変われば 作り直す
  var GEO_ON = typeof indexedDB !== 'undefined', GEO_DB = null, geoQ = [], geoQK = new Set(), geoQT = 0, geoQN = 0, boxCache = new Map();
  function h53(str, seed){ var h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0); for (var i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36); }
  var GEO_VER = 'g1.' + h53(partGroup.toString() + featureEdges.toString());
  function geoId(key){ return GEO_VER + '.' + key.length + '.' + h53(key) + h53(key, 7); }
  function hasViews(m){ return !!(m && m.comps && m.comps.some(function(c){ return c.type === 'views'; })); }
  function geoDb(){ return GEO_DB || (GEO_DB = new Promise(function(ok, ng){ try { var r = indexedDB.open('kumitate-geo', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('g'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ng(r.error); }; } catch (e) { ng(e); } })); }
  function geoGet(id){ return geoDb().then(function(db){ return new Promise(function(ok){ try { var q = db.transaction('g').objectStore('g').get(id); q.onsuccess = function(){ ok(q.result || null); }; q.onerror = function(){ ok(null); }; } catch (e) { ok(null); } }); }, function(){ return null; }); }
  function geoPut(id, v){ geoDb().then(function(db){ try { var st = db.transaction('g', 'readwrite').objectStore('g'); st.put(v, id);
      var c = st.count(); c.onsuccess = function(){ if (c.result > 300) { var all = st.openCursor(), L = []; all.onsuccess = function(){ var cu = all.result; if (cu) { L.push([cu.key, cu.value.at || 0]); cu.continue(); } else { L.sort(function(a, b){ return a[1] - b[1]; }); L.slice(0, L.length - 250).forEach(function(x){ st.delete(x[0]); }); } }; } }; } catch (e) {} }, function(){}); }
  // Three の 形 → 文字に しない 写し（Float32Array の まま IndexedDB へ）
  function geoOut(o){ var r = { k:o.isMesh ? 'M' : o.isLineSegments ? 'S' : o.isLineLoop ? 'O' : o.isLine ? 'L' : 'G', p:o.position.toArray(), q:o.quaternion.toArray(), s:o.scale.toArray(), u:o.userData && Object.keys(o.userData).length ? JSON.parse(JSON.stringify(o.userData)) : null, c:o.children.map(geoOut) };
    if (o.geometry) { var g = o.geometry, a = {}; Object.keys(g.attributes).forEach(function(n){ var at = g.attributes[n]; a[n] = { v:at.array, n:at.itemSize }; });
      var gu = {}; Object.keys(g.userData || {}).forEach(function(k){ if (k !== 'cached') gu[k] = g.userData[k]; });
      r.g = { a:a, i:g.index ? g.index.array : null, u:gu }; }
    return r; }
  function geoIn(r){ var g = null, o;
    if (r.g) { g = new THREE.BufferGeometry(); Object.keys(r.g.a).forEach(function(n){ g.setAttribute(n, new THREE.BufferAttribute(r.g.a[n].v, r.g.a[n].n)); }); if (r.g.i) g.setIndex(new THREE.BufferAttribute(r.g.i, 1)); g.userData = Object.assign({}, r.g.u || {}, { cached:true }); g.computeBoundingSphere(); }
    o = r.k === 'M' ? new THREE.Mesh(g, phMat) : r.k === 'S' ? new THREE.LineSegments(g, phLine) : r.k === 'O' ? new THREE.LineLoop(g, phLine) : r.k === 'L' ? new THREE.Line(g, phLine) : new THREE.Group();
    o.position.fromArray(r.p); o.quaternion.fromArray(r.q); o.scale.fromArray(r.s); if (r.u) o.userData = r.u; (r.c || []).forEach(function(c){ o.add(geoIn(c)); }); return o; }
  // 仮の 箱（形の 外の 大きさ。底面の 中心が 原点・前が +z）
  function boxOf(m, key){ var hit = boxCache.get(key); if (hit) return hit; var W = m.W || 100, H = m.H || 100, D = m.D || 100, g0 = new THREE.Group(), bg = new THREE.BoxGeometry(W, H, D).translate(0, H / 2, 0);
    bg.userData.cached = true; var eg = new THREE.EdgesGeometry(bg); eg.userData.cached = true; g0.add(new THREE.Mesh(bg, phMat)); g0.add(new THREE.LineSegments(eg, phLine)); g0.userData.geoWait = true;
    boxCache.set(key, g0); if (boxCache.size > 60) boxCache.delete(boxCache.keys().next().value); return g0; }
  function geoQueue(key, shp){ if (geoQK.has(key)) return; geoQK.add(key); geoQ.push({ key:key, shp:shp }); geoQN++; geoTick(); }
  function geoMsg(){ if (window.ldSet) window.ldSet('geob', '3D の 形を 作り中', geoQN - geoQ.length, geoQN); }
  function geoTick(){ if (geoQT) return; geoMsg();
    geoQT = setTimeout(function(){ geoQT = -1; var it = geoQ.shift(); if (!it) { geoQT = 0; return; }
      var t0 = performance.now(), id = geoId(it.key);
      geoGet(id).then(function(v){ var pg = null, from = '';
        if (alive && !cache.has(it.key)) {
          if (v && v.r) { try { pg = geoIn(v.r); from = 'PC の 3D'; } catch (e) { pg = null; } }
          if (!pg) { try { var m = window.BZ.model(it.shp, window.BZ.solve(it.shp)); pg = partGroup(m, true, phMat, phLine, null); pg.traverse(function(o){ if (o.geometry) o.geometry.userData.cached = true; }); from = '3D を 作る';
              try { geoPut(id, { r:geoOut(pg), at:Date.now() }); } catch (e) {} } catch (e) { console.error('3D の 形を 作れません', e); } }
          if (pg) { cache.set(it.key, pg); trim(); }
          if (window.skNetMark && from) window.skNetMark(from, (it.shp && (it.shp.name || it.shp.id)) || '', performance.now() - t0, 0);
        } }).then(function(){ geoQK.delete(it.key); geoQT = 0;
        if (geoQ.length) { geoTick(); return; }
        geoQN = 0; if (window.ldDone) window.ldDone('geob');
        if (alive && last) update(last.r, last.col, last.sel, last.site, false); }); }, 30); }
  // CAD の しくみで 作る 待ちの 形：1 個ずつ（あいだに 画面を 動かす）。できたら 覚えて 描き直す
  var occQ = [], occQK = new Set(), occQT = 0, occQN = 0;
  function occQueue(key, shp){ if (occQK.has(key)) return; occQK.add(key); occQ.push({ key:key, shp:JSON.parse(JSON.stringify(shp)) }); occQN++; occTick(); }
  function occMsg(){ if (window.ldSet) window.ldSet('occb', '3D の 形を 作り中（部材の 差し替え など）', occQN - occQ.length, occQN); }
  function occTick(){ if (occQT) return; occMsg();
    // 少し 待って から（知らせと 仮の 形を 先に 画面に 出す。押した 操作も この 間に 通る）
    occQT = setTimeout(function(){ occQT = 0; var it = occQ.shift();
      if (it && alive && !cache.has(it.key)) { try { var m = window.BZ.model(it.shp, window.BZ.solve(it.shp)), pg = partGroup(m, true, phMat, phLine, phMat);
          pg.traverse(function(o){ if (o.geometry) o.geometry.userData.cached = true; });
          if (window.BZ.grow && window.BZ.grow(it.shp)) { var bb = new THREE.Box3().setFromObject(pg); if (isFinite(bb.min.y)) { var wr = new THREE.Group(); pg.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); wr.add(pg); pg = wr; } }
          cache.set(it.key, pg); trim(); } catch (e) { console.error('3D の 形を 作れません', e); } }
      if (it) occQK.delete(it.key);
      if (occQ.length) { occTick(); return; }
      occQN = 0; if (window.ldDone) window.ldDone('occb');
      if (alive && last) update(last.r, last.col, last.sel, last.site, false); }, 60); }
  // ── 石目（v0.8.57）：部材に 石の 写真を 貼る。形に UV が 無いので 3 方向から 映す（triplanar）。部材の 座標で 映すので 動かしても 石目は ずれない ──
  // texFn(鍵) → { key, url, scale(写真 1 枚の 幅 mm) } か null。砂利も 同じ しくみ（r.jari）
  var texFn = null, texCache = new Map(), texLoader = new THREE.TextureLoader();
  function texOf(src){
    var t = texCache.get(src.key);
    if (!t) { t = texLoader.load(src.url, function(){ dirty = true; }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); texCache.set(src.key, t); }
    return t;
  }
  function seedOf(k){ var h = 0; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; return new THREE.Vector2(((h & 1023) / 1024), (((h >> 10) & 1023) / 1024)); }
  // 石目の 大きさは 画像ごとに 1 つの uniform を 分けあう（つまみを 動かす 間は 作り直さず 数だけ 変える・v0.8.63）
  var scU = new Map();
  function scOf(key, sc){ var u = scU.get(key); if (!u) { u = { value:sc }; scU.set(key, u); } else u.value = sc; return u; }
  function setTexScale(key, sc){ var u = scU.get(key); if (u && sc > 0) { u.value = sc; dirty = true; } }
  function triMat(mat, src, k, world){
    var tex = texOf(src), sc = +src.scale > 0 ? +src.scale : 600, off = seedOf(k || ''), su = scOf(src.key, sc);
    mat.onBeforeCompile = function(sh){
      sh.uniforms.triMap = { value:tex }; sh.uniforms.triWet = wetU; sh.uniforms.triScale = su; sh.uniforms.triOff = { value:off };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
        .replace('#include <begin_vertex>', world ? '#include <begin_vertex>\nvTriP = (modelMatrix * vec4(position, 1.0)).xyz; vTriN = normal;' : '#include <begin_vertex>\nvTriP = position; vTriN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D triMap; uniform float triWet; uniform float triScale; uniform vec2 triOff; varying vec3 vTriP; varying vec3 vTriN;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 bw = pow(abs(normalize(vTriN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-5); vec3 q = vTriP / triScale;' +
          ' vec3 tc = texture2D(triMap, q.zy + triOff).rgb * bw.x + texture2D(triMap, q.xz + triOff.yx).rgb * bw.y + texture2D(triMap, q.xy + triOff * 1.7).rgb * bw.z; diffuseColor.rgb *= pow(tc, vec3(triWet)); }');
    };
    mat.customProgramCacheKey = function(){ return world ? 'ishime-w' : 'ishime'; };
    return mat;
  }
  // 光（v0.8.57 本人「光源の 位置や 強さも 変更できるように」）：L = { az:方向（度・0＝前・90＝右）, el:高さ（度）, main:日の 強さ, amb:周りの 明るさ }
  // v0.8.63（本人「光の 調整が 難しい」）：L.follow＝見る 向きに 合わせる（az は 見て いる 向きから の 角度。回しても 見て いる 面が 暗く ならない）、
  // L.exp＝明るさ（日と 周りを まとめて 掛ける）、L.col＝日の 色
  var LT = {};
  function placeLight(){ var real = MODE === 'real', az = (real ? -38 : LT.az != null ? +LT.az : 34) * Math.PI / 180, el = (real ? 58 : LT.el != null ? +LT.el : 46) * Math.PI / 180, R = 2000, x, z;   // 写実は 見る 向きの 左上から（上の 面が 明るく、右の 面が 暗い）
    if (LT.follow || real) { var v = cam.position.clone().sub(controls.target); var a0 = Math.atan2(v.x, v.z); x = Math.sin(a0 + az); z = Math.cos(a0 + az); } else { x = Math.sin(az); z = Math.cos(az); }
    dl.position.set(x * Math.cos(el) * R, Math.sin(el) * R, z * Math.cos(el) * R); if (MODE === 'real') dl.position.add(dl.target.position); dl2.position.set(-dl.position.x, 600, -dl.position.z); }
  function setLight(L){ LT = L || {}; var ex = LT.exp != null ? +LT.exp : 1;
    dl.intensity = (LT.main != null ? +LT.main : 1.6) * ex; hemi.intensity = (LT.amb != null ? +LT.amb : 1.5) * ex; dl2.intensity = 0.45 * hemi.intensity / 1.5;
    dl.color.set(LT.col || '#ffffff'); if (MODE === 'real') { hemi.intensity *= 0.12; dl2.intensity *= 0.3; dl.intensity *= 1.25; } placeLight(); dirty = true; }
  function setTexture(fn){ texFn = fn || null; if (last) update(last.r, last.col, last.sel, last.site, false); }
  // 見た目（v0.8.74 本人「石の テクスチャ ON・ソリッド・線のみ（隠れて いる 部材も 選べる）」）：'tex'｜'solid'｜'line'
  var MODE = 'tex';
  function setMode(m){ MODE = m === 'solid' || m === 'line' || m === 'real' ? m : 'tex'; applyLook(); if (last) update(last.r, last.col, last.sel, last.site, false); else tagsBuild(null); }
  // 線のみ の ときの 部材名の 札（本人「隠れた 部材は 選びにくい。部材名を 出して 押したら 選べるように」）。押す＝選ぶ・右クリック＝メニュー・ダブルクリック＝加工図面
  var tagL = document.createElement('div'); tagL.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:3';
  if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
  box.appendChild(tagL);
  var tagSt = document.createElement('style'); tagSt.textContent = '.k3tag{position:absolute;pointer-events:auto;cursor:pointer;font-size:12px;line-height:1;padding:3px 7px;border-radius:10px;background:#ffffffe6;border:1px solid #64748b;color:#1e293b;white-space:nowrap;transform:translate(-50%,-50%);user-select:none;font-family:inherit}' +
    '.k3tag:hover{background:#fff3e0;border-color:#e07a1f;z-index:2}.k3tag.on{background:#e07a1f;border-color:#e07a1f;color:#fff;font-weight:700;z-index:3}';
  document.head.appendChild(tagSt);
  var tags = [];
  function tagsBuild(r, sel){ tagL.textContent = ''; tags = []; if (MODE !== 'line' || !r) return;
    Object.keys(r.boxes).forEach(function(k){ var b = r.boxes[k], p = r.parts[k]; if (!p || !(b.x1 > b.x0)) return;
      var el = document.createElement('div'), on = sel && typeof sel === 'object' ? !!sel[k] : k === sel; el.className = 'k3tag' + (on ? ' on' : ''); el.textContent = p.dname || p.name || k; el.title = (p.dname || p.name || k) + '（押すと 選ぶ）';
      el.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
      el.addEventListener('click', function(e){ e.stopPropagation(); if (onPick) onPick(k, e); });
      el.addEventListener('dblclick', function(e){ e.stopPropagation(); if (onDbl) onDbl(k); });
      el.addEventListener('contextmenu', function(e){ e.preventDefault(); e.stopPropagation(); if (onCtx) onCtx(k, e.clientX, e.clientY); });
      tagL.appendChild(el); tags.push({ k:k, el:el, p:new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2), on:on }); });
    tagsPlace(); }
  // 札の 置き場：部材の 真ん中。重なる ときは 下へ ずらす（選んだ 札は 動かさない）
  function tagsPlace(){ if (!tags.length) return; var rc = { width:box.clientWidth, height:box.clientHeight }, put = [];
    tags.map(function(t){ var v = t.p.clone().project(cam); return { t:t, x:(v.x + 1) / 2 * rc.width, y:(1 - v.y) / 2 * rc.height, out:v.z > 1 }; })
      .sort(function(a, b){ return (b.t.on - a.t.on) || (a.y - b.y); })
      .forEach(function(q){ var el = q.t.el; if (q.out) { el.style.display = 'none'; return; } el.style.display = ''; var w = el.offsetWidth || 60, h = (el.offsetHeight || 18) + 2, y = q.y;
        for (var i = 0; i < 12; i++) { var hit = put.filter(function(o){ return Math.abs(o.x - q.x) < (o.w + w) / 2 && Math.abs(o.y - y) < h; })[0]; if (!hit) break; y = hit.y + h; }
        put.push({ x:q.x, y:y, w:w }); el.style.left = q.x + 'px'; el.style.top = y + 'px'; }); }
  var inUse = new Set();
  function hasOps(m){ return (m.comps || []).some(function(c){ return c.type === 'views' && c.views && (c.views.ops || []).some(function(o){ return o && !o.off; }); }); }
  var occLoading = false;
  // v0.8.189 本人「スマホでは 不要な もの 読み込みは 無しに」「どの 程度 経過して いるか 表示」：
  //   スマホ（window.KM_LITE）は 3D の しくみ（約 23 MB）を 読まず 仮の 形の まま。帯の［読む］で 読む（window.kmOccLoad）。読む 間は 下の 欄に 経った 秒
  function loadOcc(force){ if (occLoading) return; if (window.KM_LITE && !force) { if (window.kmOccAsk) window.kmOccAsk(); return; } occLoading = true;
    if (window.ldSet) window.ldSet('occ', '3D の 細かい 形の しくみを 読み込み中（約 23 MB・初回だけ）');   // 経った 秒と 流れる メーターは ldg が 出す（v0.8.190）
    var end = function(){ if (window.ldDone) window.ldDone('occ'); };
    useOcc(true).then(function(){ end(); if (alive && last) update(last.r, last.col, last.sel, last.site); }).catch(function(e){ end(); occLoading = false; console.error('3D の しくみを 読めません', e); }); }
  window.kmOccLoad = function(){ loadOcc(true); };
  function trim(){
    if (cache.size <= CACHE_MAX) return;
    for (var it = cache.keys(), k = it.next(); !k.done && cache.size > CACHE_MAX; k = it.next()) {
      var pg = cache.get(k.value); if (inUse.has(pg)) continue;
      cache.delete(k.value); pg.traverse(function(o){ if (o.geometry) o.geometry.dispose(); });
    }
  }

  // r = KM.compute の 答え（かくした 部材は 抜いて ある）、col(key) → '#rrggbb'、sel＝選んだ 部材の 鍵 か {鍵:1}、site＝{W,D}（null で 敷地の 線を 出さない）
  function update(r, col, sel, site, refit){
    RLV = new Map();
    wetU.value = MODE === 'real' ? GL_P[GLOSS].wet : 1;
    last = { r:r, col:col, sel:sel, site:site };
    clear(); inUse = new Set();
    var hit = {}; if (MODE !== 'real') r.hits.forEach(function(h){ hit[h.a] = hit[h.b] = 1; });
    Object.keys(r.boxes).forEach(function(k){
      var b = r.boxes[k], w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0;
      if (!(w > 0 && h > 0 && d > 0)) return;
      var bad = MODE !== 'real' && r.bad && r.bad[k], c0 = new THREE.Color(col(k)); var hl = r.hl && r.hl[k]; if (hl) c0 = new THREE.Color(hl); else if (bad) c0.lerp(new THREE.Color(0xd9534f), 0.85);   // 開いた 札の 部材は 選択肢の 部材名と 同じ 色（v0.8.47）   // ✕ の 部材は 赤く（v0.8.23）
      var src = texFn && (MODE === 'tex' || MODE === 'real') ? texFn(k) : null; if (src) { var tint = hl ? new THREE.Color(hl) : bad ? new THREE.Color(0xd9534f) : null; c0 = new THREE.Color(0xffffff); if (tint) c0.lerp(tint, 0.6); }   // 石目：写真の 色を そのまま（✕・札の 部材は 色を 少し 重ねる）
      var g = new THREE.BoxGeometry(w, h, d), dark = src ? !!(src.dark) : c0.getHSL({}).l < 0.25;
      var met = !src && !hl && !bad && col.metal && col.metal(k);   // 金具・既製品＝ステンレス（v0.8.170）
      var sm = met ? new THREE.MeshPhysicalMaterial({ color:c0, roughness:MODE === 'real' ? 0.22 : 0.35, metalness:MODE === 'real' ? 0.75 : 0.25, envMapIntensity:MODE === 'real' ? 1.4 : 1, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1, side:THREE.DoubleSide })
        : MODE === 'real'   // 写実：磨いた 石の 艶（塗りの 上に 薄い つや層・周りが 映る）
        ? new THREE.MeshPhysicalMaterial({ color:c0, roughness:GL_P[GLOSS].r, metalness:0, clearcoat:GL_P[GLOSS].cc, clearcoatRoughness:GL_P[GLOSS].ccr, envMapIntensity:GL_P[GLOSS].env, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1, side:THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ color:c0, roughness:src ? 0.32 : 0.4, metalness:0.05, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1, side:THREE.DoubleSide });
      if (src) triMat(sm, src, k, false);
      if (MODE === 'real') reflHook(sm, rlvOf(b.y1));   // 天端に 石どうしの 映り込み（書き出す ときだけ 効く）
      var gh = !!r.ghost && !hl; if (gh) { sm.transparent = true; sm.opacity = 0.16; sm.depthWrite = false; }   // 一覧で 選んだ 所の ほかは 薄く（v0.8.312）
      if (MODE === 'line') { sm.colorWrite = false; sm.depthWrite = false; }   // 面は 描かない（奥の 線も 見える）。押す ための 面は 残す
      var on = sel && typeof sel === 'object' ? !!sel[k] : k === sel; // sel＝1 つの 鍵 か、{鍵:1}（外柵 ぜんぶ など）
      var kd = !on && r.kid && r.kid[k] && !hl && !bad; if (kd) { sm.color.lerp(new THREE.Color(0xf0a050), src ? 0.45 : 0.4); if (sm.emissive) sm.emissive = new THREE.Color(0x3a1a00); }   // 選んだ 親の 子・孫（親と 一緒に 動く）＝薄い 橙（v0.8.272）
      var lm = gh ? ghostLine : on ? selMat : kd ? kidMat : hit[k] || bad ? hitMat : MODE === 'line' ? colLine(c0) : dark ? darkLine : lineMat;   // 線のみ＝ソリッドと 同じ 色の 線（v0.8.88）
      var rot = +(r.parts[k].rot || 0) * Math.PI / 180;   // 足した 部材の 回転（箱＝回した 形を 囲む 箱）
      if (rot) { g.dispose(); g = new THREE.BoxGeometry(r.parts[k].ow || r.parts[k].w, h, r.parts[k].od || r.parts[k].d); }
      var m = new THREE.Mesh(g, sm);
      m.position.set(b.x0 + w / 2, b.y0 + h / 2, b.z0 + d / 2); m.rotation.y = rot; m.userData.key = k;
      var shp = r.parts[k].shape, pg = null;
      if (shp && window.BZ) { try { var pr = shapeProto(shp); inUse.add(pr); pg = pr.clone(); pg.traverse(function(o){ if (o.isMesh) { o.material = sm; o.castShadow = o.receiveShadow = MODE === 'real'; } else if (o.isLine) { o.material = lm; if (MODE === 'real' && !(on || kd || hit[k] || bad)) { if (REDGE) o.material = edgeMat; else o.visible = false; } } }); } catch (err) { pg = null; } }
      if (pg) { // 形の ある 部材：底面の 中心に 置く。押せる ように 中の 面に 鍵を つける
        g.dispose(); pg.traverse(function(o){ if (o.isMesh) { o.userData.key = k; meshes.push(o); } });
        var tl = r.parts[k].tilt || 0, rl = r.parts[k].roll || 0;
        if (tl || rl) {   // 倒した・裏返した 部材（v0.8.78）：形の 真ん中を 回して、囲む 箱の 真ん中に 置く
          var H0 = window.BZ && shp.params && shp.params.H ? +(shp.params.H.value != null ? shp.params.H.value : shp.params.H.default) : h; if (window.BZ && window.BZ.outer) { var oo = window.BZ.outer(shp); if (oo) H0 = oo[2]; }
          var gR = new THREE.Group(), gT = new THREE.Group(), gY = new THREE.Group(); pg.position.set(0, -H0 / 2, 0); gR.add(pg); gR.rotation.z = rl * Math.PI / 2; gT.add(gR); gT.rotation.x = tl * Math.PI / 2; gY.add(gT);
          gY.position.set(b.x0 + w / 2, b.y0 + h / 2, b.z0 + d / 2); gY.rotation.y = rot; group.add(gY);
        } else { pg.position.set(b.x0 + w / 2, b.y0, b.z0 + d / 2); pg.rotation.y = rot; group.add(pg); }
      } else {
        group.add(m); meshes.push(m); m.castShadow = m.receiveShadow = MODE === 'real';
        var e = new THREE.LineSegments(new THREE.EdgesGeometry(g), lm); e.position.copy(m.position); e.rotation.y = rot; if (MODE === 'real' && !(on || kd || hit[k] || bad)) { if (REDGE) e.material = edgeMat; else e.visible = false; } group.add(e);
      }
      if (k === sel && typeof sel === 'string' && !(r.parts[k].role === '金具' || /金具/.test(r.parts[k].name || '') || (shp && shp.bolts && shp.bolts.length))) { var e2 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 14, h + 14, d + 14)), selDash); e2.computeLineDistances(); e2.position.copy(m.position); group.add(e2); }   // 選んだ 印の 外の 枠（各面 7 mm 外）は 破線、石の 線は 実線（v0.8.85 本人「二重の 線を 実線と 破線に」）
    });
    // アンカーの ボルト（v0.8.78）：金具の 根元から 石の 中へ 深さ ぶん。当たる 石が 無い・端に 近いは 赤、ほかは 濃い 灰
    (r.anc || []).forEach(function(a){ var L = a.depth + 10, rr = Math.max(a.dia / 2, 3), cg = new THREE.CylinderGeometry(rr, rr, L, 12);
      var dv = new THREE.Vector3(a.dir[0], a.dir[1], a.dir[2]), cm = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color:a.hit && !a.warn ? 0x8a1c1c : 0xe03030, depthTest:false, transparent:true, opacity:0.85 }));
      cm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv); cm.position.set(a.p[0], a.p[1], a.p[2]).add(dv.clone().multiplyScalar(L / 2 - 10)); cm.renderOrder = 5; cm.userData.anc = a; group.add(cm); ancMeshes.push(cm); });
    tagsBuild(r, sel);
    // 砂利（v0.8.57）：外柵の 内側の 部材の 無い 所に 敷く 板。r.jari = { y:上の 高さ, rects:[{x0,z0,x1,z1}], src:{key,url,scale} }
    if (r.jari && r.jari.rects && r.jari.rects.length) {
      var jm = new THREE.MeshStandardMaterial({ color:0xffffff, roughness:0.95, metalness:0 }), jt = 20;
      if (r.jari.src) triMat(jm, r.jari.src, 'jari', true); else jm.color.set(r.jari.color || '#d8d4cc');
      var jOff = new THREE.MeshBasicMaterial({ color:0xd92020, transparent:true, opacity:0.28, depthWrite:false });   // 外した 所（選んで いる 間だけ 見せる）
      r.jari.rects.forEach(function(q){ var w = q.x1 - q.x0, d = q.z1 - q.z0; if (!(w > 1 && d > 1)) return;
        var jg = new THREE.BoxGeometry(w, jt, d), mm = new THREE.Mesh(jg, q.off ? jOff : jm); mm.position.set(q.x0 + w / 2, r.jari.y - jt / 2, q.z0 + d / 2); mm.userData.jari = q.key || 1; group.add(mm); jMeshes.push(mm); });
    }
    if (MODE === 'real') site = null;   // 写実は 敷地・石塔設置枠の 印を 出さない
    siteBands = []; areaRects = [];   // エリアの 隅・辺の 中心・中心（置く 先の 点・v0.8.307）
    if (site && site.W > 20 && site.D > 20) {
      // 設置寸法 ちょうどに 描く（v0.8.77 本人「青の 線が 敷地では？ 部材が はみ出て 見える」。前は 各辺 10 mm 内側＝W−20・D−20 で、外柵の 外の 面が 線より 外に 見えて いた）
      var ol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(site.W, site.D)), new THREE.LineBasicMaterial({ color:0x1f1f1f }));
      ol.rotation.x = -Math.PI / 2; ol.position.y = 2; ol.renderOrder = 2; group.add(ol);
      // 敷地を 目立たせる（v0.8.148 本人「敷地の 範囲を 目立つ ように」）：中を 薄い 青で 塗り、外側に 太い 帯（石の 外なので 隠れない）、前に「敷地 W × D」の 札
      // 色は 部材の グループの 12 色と 重ならない ように 黒と 黄の しま（工事の 区画の 印）
      var sf = new THREE.Mesh(new THREE.PlaneGeometry(site.W, site.D), new THREE.MeshBasicMaterial({ color:0xfde047, transparent:true, opacity:0.22, depthWrite:false }));
      sf.rotation.x = -Math.PI / 2; sf.position.y = 0.5; sf.renderOrder = 1; group.add(sf);
      var bw = Math.max(25, Math.min(60, Math.max(site.W, site.D) / 40)), bm = new THREE.MeshBasicMaterial({ map:stripeTex() });
      siteBands = [];
      [[0, site.D / 2 + bw / 2, site.W + bw * 2, bw, 'F'], [0, -site.D / 2 - bw / 2, site.W + bw * 2, bw, 'B'], [site.W / 2 + bw / 2, 0, bw, site.D, 'R'], [-site.W / 2 - bw / 2, 0, bw, site.D, 'L']].forEach(function(q){
        var bm2 = bm.clone(); bm2.map = bm.map.clone(); bm2.map.needsUpdate = true; bm2.map.repeat.set(Math.max(q[2], q[3]) / (bw * 2), 1); if (q[3] > q[2]) bm2.map.rotation = Math.PI / 2;
        var bd = new THREE.Mesh(new THREE.PlaneGeometry(q[2], q[3]), bm2); bd.rotation.x = -Math.PI / 2; bd.position.set(q[0], 1.5, q[1]); bd.renderOrder = 2; bd.userData.site = q[4]; siteBands.push(bd); group.add(bd); });   // 帯を 押すと 設置寸法の 線（v0.8.212）
      // 札は 名前だけ・中心・半分の 大きさ。寸法は 選んだ ときだけ（v0.8.279・2026-12-14 本人「エリア名に 寸法は 不要で、選択した 際に 表示・エリアの 中心・文字を 半分」）
      if (r.selK === '#site') areaDims(group, -site.W / 2, site.W / 2, -site.D / 2, site.D / 2, 3, '#1f1f1f', String(Math.round(site.W)), String(Math.round(site.D)), bw + 60);   // 帯の 外に
      var sl = textSprite('設置寸法', '#1f1f1f', '#fde047', pxSc(13));   /* 半分では 読めない（v0.8.307 本人「設置寸法という 表記も 小さすぎ」） */ sl.center.set(0.5, 0.5); sl.position.set(0, 3, site.D / 2 + bw / 2);   /* 敷地の 中心は 石塔設置エリアの 札と 重なる ので 前の 帯の 真ん中 */ sl.renderOrder = 8; group.add(sl);   /* 前の 外柵に 隠れて 読めない ので いつも 前に（v0.8.307。前は 石の 下で 隠れた） */
    }
    // 石塔設置枠（v0.8.149・2026-12-05 本人「石塔設置枠も 表示できますか」）：外柵の 内側を 橙の 破線と 薄い 面、前に「石塔設置枠 W×D」の 札。
    // 塔婆立なしの 墓所は 腰石後の 上（後ろの 端）まで 薄く 広げる。腰石の 天面の 高さに 描き、石に 隠れない（depthTest なし）
    if (MODE !== 'real' && r.waku && r.waku.W > 10 && r.waku.D > 10) {
      var wk = r.waku, wy = wk.y + 1.5, wcx = (wk.x0 + wk.x1) / 2;
      var wRect = function(z0, z1, op, dash, main){ var w = wk.x1 - wk.x0, d = z1 - z0;
        var pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color:wk.sel && main ? 0xf59e0b : main ? 0xf97316 : 0xfdba74, transparent:true, opacity:wk.sel && main ? 0.5 : main ? 0.34 : op,   /* 石塔設置エリアを 濃く（v0.8.308 本人「色が 薄くて わかりづらい」。前は 0xfdba74・0.16） */ depthWrite:false, depthTest:false, side:THREE.DoubleSide }));
        pl.rotation.x = -Math.PI / 2; pl.position.set(wcx, wy, z0 + d / 2); pl.renderOrder = 6; group.add(pl);
        if (main) { pl.userData.key = '#waku'; wakuMeshes.push(pl); }   // v0.8.267 自動の 枠も 石塔設置エリア（自動）として 押して 選ぶ   // 石塔設置エリアは 部材と 同じ ように 押して 選ぶ・右クリック（v0.8.246）
        var pts = [[wk.x0, z0], [wk.x1, z0], [wk.x1, z1], [wk.x0, z1], [wk.x0, z0]].map(function(q){ return new THREE.Vector3(q[0], wy, q[1]); });
        var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color:main ? 0xc2410c : 0xe07a1f, dashSize:dash, gapSize:dash * (main ? 0.35 : 0.7), transparent:true, opacity:op > 0.1 ? 1 : 0.55, depthTest:false }));
        ln.computeLineDistances(); ln.renderOrder = 7; group.add(ln); };
      wRect(wk.z0, wk.z1, 0.16, 40, true); areaRects.push({ key:'#waku', x0:wk.x0, x1:wk.x1, z0:wk.z0, z1:wk.z1, y:+wk.y || 0, col:'#e07a1f' });
      if (wk.ext && wk.ext.z0 < wk.z0 - 1) wRect(wk.ext.z0, wk.z0, 0.07, 25);
      if (wk.ext && wk.ext.z1 > wk.z1 + 1) wRect(wk.z1, wk.ext.z1, 0.07, 25);   // 前の 最大（v0.8.187）
      if (wk.wmin) [-1, 1].forEach(function(sg){ var x = wcx + sg * wk.wmin / 2, z0 = wk.ext ? Math.min(wk.z0, wk.ext.z0) : wk.z0, z1 = wk.ext ? Math.max(wk.z1, wk.ext.z1) : wk.z1;   // 横の 最小＝細い 点線（v0.8.187）
        var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, wy, z0), new THREE.Vector3(x, wy, z1)]), new THREE.LineDashedMaterial({ color:0xe07a1f, dashSize:10, gapSize:12, depthTest:false }));
        ln.computeLineDistances(); ln.renderOrder = 7; group.add(ln); });
      if (r.selK === '#waku') areaDims(group, wk.x0, wk.x1, wk.z0, wk.z1, wy + 2, '#c2410c', '' + (wk.wmin ? Math.round(wk.wmin) + '〜' : '') + Math.round(wk.W), '' + Math.round(wk.D) + (wk.ext && wk.ext.D > wk.D + 0.5 ? '〜' + Math.round(wk.ext.D) : ''));   // 選んだ ときだけ 寸法線（v0.8.279）
      var wl = textSprite(wk.lbl || (wk.man ? wk.nm || '石塔設置エリア' : '石塔設置エリア（自動）'), '#fff7ed', '#c2410c', pxSc(13));   // 名前だけ・中心（v0.8.279）。字は 13px（v0.8.307 本人「エリアの 名前の 札も 大きく」）
      wl.center.set(0.5, 0.5); wl.position.set(wcx, wy + 10, (wk.z0 + wk.z1) / 2); wl.renderOrder = 8; if (wl.material) wl.material.depthTest = false; group.add(wl);
      wl.userData.key = '#waku'; wakuTags.push(wl);   // 札を 押しても 選ぶ（自動も v0.8.267）   // 札を 押しても 選ぶ（エリアは 石の 下に 隠れる ため）
    }
    // 拝石エリア・塔婆建てエリア（v0.8.248）：青・緑の 破線と 面・札。押す・右クリックで 選ぶ（石塔設置エリアと 同じ）
    if (MODE !== 'real') (r.areas || []).forEach(function(A){ var w = A.x1 - A.x0, d = A.z1 - A.z0, ay = A.y0 + 2, cx = (A.x0 + A.x1) / 2; if (!(w > 1 && d > 1)) return;
      var pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color:A.fill, transparent:true, opacity:A.sel ? 0.5 : 0.22, depthWrite:false, depthTest:false, side:THREE.DoubleSide }));
      pl.rotation.x = -Math.PI / 2; pl.position.set(cx, ay, A.z0 + d / 2); pl.renderOrder = 6; pl.userData.key = A.key; group.add(pl); wakuMeshes.push(pl); areaRects.push({ key:A.key, x0:A.x0, x1:A.x1, z0:A.z0, z1:A.z1, y:A.y0, col:'#' + ('00000' + A.col.toString(16)).slice(-6) });
      var pts = [[A.x0, A.z0], [A.x1, A.z0], [A.x1, A.z1], [A.x0, A.z1], [A.x0, A.z0]].map(function(q){ return new THREE.Vector3(q[0], ay, q[1]); });
      var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color:A.col, dashSize:30, gapSize:20, depthTest:false })); ln.computeLineDistances(); ln.renderOrder = 7; group.add(ln);
      if (A.sel) areaDims(group, A.x0, A.x1, A.z0, A.z1, ay + 2, '#' + ('00000' + A.col.toString(16)).slice(-6), String(Math.round(w)), String(Math.round(d)));
      var tl = textSprite(A.nm, '#ffffff', '#' + ('00000' + A.col.toString(16)).slice(-6), pxSc(13)); tl.center.set(0.5, 0.5); tl.position.set(cx, ay + 10, A.z0 + d / 2);   /* 札は 名前だけ・エリアの 中心・半分。寸法は 選んだ ときだけ（v0.8.279） */ tl.renderOrder = 8; if (tl.material) tl.material.depthTest = false; tl.userData.key = A.key; group.add(tl); wakuTags.push(tl); });
    // 塔婆設置位置（v0.8.221）：緑の 破線。塔婆が 無い ときは 奥行 0 の 線
    if (MODE !== 'real' && r.waku && r.waku.tz && !(r.areas || []).some(function(a){ return a.key === '#areaT'; })) {   // 塔婆エリアが 出る ときは そちらに 1 つ（v0.8.270 案 B 段 3）
      var tz = r.waku.tz, ty = tz.y + 2, tw = tz.x1 - tz.x0, td = Math.max(0.5, tz.z1 - tz.z0);
      if (tz.D > 1) { var tp = new THREE.Mesh(new THREE.PlaneGeometry(tw, td), new THREE.MeshBasicMaterial({ color:0x86efac, transparent:true, opacity:0.22, depthWrite:false, depthTest:false, side:THREE.DoubleSide }));
        tp.rotation.x = -Math.PI / 2; tp.position.set((tz.x0 + tz.x1) / 2, ty, tz.z0 + td / 2); tp.renderOrder = 6; group.add(tp); }
      var tpts = [[tz.x0, tz.z0], [tz.x1, tz.z0], [tz.x1, tz.z1], [tz.x0, tz.z1], [tz.x0, tz.z0]].map(function(q){ return new THREE.Vector3(q[0], ty, q[1]); });
      var tl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(tpts), new THREE.LineDashedMaterial({ color:0x16a34a, dashSize:30, gapSize:20, depthTest:false })); tl.computeLineDistances(); tl.renderOrder = 7; group.add(tl);
      var tlb = textSprite(tz.on || tz.plan ? '塔婆エリア' : '塔婆エリア（なし）', '#f0fdf4', '#15803d', pxSc(13)); tlb.center.set(0.5, 0.5); tlb.position.set((tz.x0 + tz.x1) / 2, ty + 10, tz.z0 + td / 2); tlb.renderOrder = 8; if (tlb.material) tlb.material.depthTest = false; group.add(tlb); }
    // 合わない 所（拝石が 中仕切に かかる 長さ・開口部 など）：赤い 半透明の 箱と 文字（v0.8.23）
    (MODE === 'real' ? [] : r.zones || []).forEach(function(z){   // 写実は 合わない 所の 赤い 箱を 出さない（部材の 赤い 色も 付けない）
      var w = Math.max(2, z.x1 - z.x0), h = Math.max(2, z.y1 - z.y0), d = Math.max(2, z.z1 - z.z0), g = new THREE.BoxGeometry(w, h, d);
      var m = new THREE.Mesh(g, z.jm ? (z.jm === 2 ? jmWMat : jmMat) : badMat); m.position.set(z.x0 + w / 2, z.y0 + h / 2, z.z0 + d / 2); m.renderOrder = 5; group.add(m);   // 目地（z.jm）は 水色・違う 目地は 橙の 半透明（v0.8.148）
      var e = new THREE.LineSegments(new THREE.EdgesGeometry(g), z.jm ? (z.jm === 2 ? jmWLine : jmLine) : badLine); e.position.copy(m.position); group.add(e);
      if (z.label) { var sp = textSprite(z.label); sp.position.set(z.x0 + w / 2, z.y1 + 30, z.z0 + d / 2); group.add(sp); }
    });
    // 作り直した 部材の 位置を すぐ 当たり判定に 効かせる（次の 描画を 待たない）。ダブルクリックの 1 回目で 作り直すと、2 回目が 古い 位置（原点）で 当たって ちがう 部材に なって いた（2026-11-11）
    realBase();
    scene.updateMatrixWorld(true);
    if (!fitted || refit) { fit(); fitted = true; }
    dirty = true;
    if (ptL.length) setPoints(ptL);   // 石を かき直した あとも 指した 色を 残す
  }
  // 写実の 影の 範囲（v0.8.165 で 基礎の コンクリートは やめた）
  function realBase(){ while (baseG.children.length) { var o = baseG.children.pop(); o.geometry.dispose(); [].concat(o.material).forEach(function(mt){ if (mt.map) mt.map.dispose(); mt.dispose(); }); }
    if (MODE !== 'real') { if (dl.target.position.lengthSq()) { dl.target.position.set(0, 0, 0); dl.target.updateMatrixWorld(); placeLight(); } return; } var bb = new THREE.Box3(), all = new THREE.Box3();
    meshes.forEach(function(m){ var b = new THREE.Box3().setFromObject(m); all.union(b); if (b.min.y < 5) bb.union(b); });
    if (all.isEmpty()) return;   // 下の 基礎（コンクリート）は 出さない（v0.8.165 本人「関係ないので 削除」）
    var c = all.getCenter(new THREE.Vector3()), R = all.getSize(new THREE.Vector3()).length() * 0.6 + 200, sc = dl.shadow.camera;
    sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 10; sc.far = 8000; sc.updateProjectionMatrix(); dl.target.position.copy(c); dl.target.updateMatrixWorld(); placeLight(); }
  function bounds(){ var bb = new THREE.Box3(); meshes.forEach(function(m){ bb.expandByObject(m); }); if (bb.isEmpty()) bb.set(new THREE.Vector3(-800, 0, -800), new THREE.Vector3(800, 1000, 800)); return bb; }
  // 視点の 向き・遠さは その まま、点 p を 画面の 真ん中へ（v0.8.312）
  function look(p){ var d = new THREE.Vector3(p.x, p.y, p.z).sub(controls.target); controls.target.add(d); cam.position.add(d); controls.update(); clip(); dirty = true; scene.updateMatrixWorld(true); cam.updateMatrixWorld(true); }
  function fit(name, pad){   // pad＝まわりの 余白（mm・既定 250。基点の 窓は 部材 1 つを 大きく 出す ので 小さく）
    if (name) viewName = name;
    var bb = bounds(), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()), R = Math.max(s.x, s.y, s.z) * 0.7 + (pad != null ? pad : 250);
    var dist = R / Math.sin(cam.fov * Math.PI / 360) * 1.05;
    var dir = viewName === 'front' ? new THREE.Vector3(0, 0.02, 1) : viewName === 'top' ? new THREE.Vector3(0, 1, 0.0001) : new THREE.Vector3(0.55, 0.5, 0.95);
    if (cam.aspect < 1) dist /= Math.max(0.55, cam.aspect);
    controls.maxDistance = Math.max(40000, dist * 4); controls.minDistance = Math.max(pad != null ? 60 : 300, R * 0.35); controls.target.copy(c); cam.position.copy(c).add(dir.normalize().multiplyScalar(dist)); controls.update(); clip(); dirty = true;
  }
  // 押した 部材（動かした ときは 押した ことに しない）
  var down = null, ray = new THREE.Raycaster(), selRect = null;
  renderer.domElement.addEventListener('pointerdown', function(e){ down = e.button === 0 ? { x:e.clientX, y:e.clientY, mouse:e.pointerType === 'mouse' } : null; });   // 左で 押した ときだけ 選ぶ
  // 窓で 選ぶ（マウスの 左で 引く。v0.8.48）：左から 右＝囲んだ 部材（青の 実線）、右から 左＝かかった 部材（緑の 破線）。AutoCAD・Fusion と 同じ
  renderer.domElement.addEventListener('pointermove', function(e){
    if (!down || !down.mouse || !onBox || PT || PM || MS || SZ || szDrag || !(e.buttons & 1)) return;
    if (!selRect && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 6) return;
    if (!selRect) { selRect = document.createElement('div'); selRect.style.cssText = 'position:fixed;z-index:40;pointer-events:none'; document.body.appendChild(selRect); try { renderer.domElement.setPointerCapture(e.pointerId); } catch (er) {} }
    var cross = e.clientX < down.x;
    selRect.style.left = Math.min(e.clientX, down.x) + 'px'; selRect.style.top = Math.min(e.clientY, down.y) + 'px';
    selRect.style.width = Math.abs(e.clientX - down.x) + 'px'; selRect.style.height = Math.abs(e.clientY - down.y) + 'px';
    selRect.style.border = cross ? '1.5px dashed #1f9d55' : '1.5px solid #2563eb'; selRect.style.background = cross ? 'rgba(31,157,85,.10)' : 'rgba(37,99,235,.10)';
  });
  function boxPick(x0, y0, x1, y1, cross){
    var r = last && last.r; if (!r) return []; var rc = renderer.domElement.getBoundingClientRect(), L = Math.min(x0, x1) - rc.left, R = Math.max(x0, x1) - rc.left, T = Math.min(y0, y1) - rc.top, B = Math.max(y0, y1) - rc.top, out = [];
    Object.keys(r.boxes).forEach(function(k){ var b = r.boxes[k], mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9, behind = false;
      [b.x0, b.x1].forEach(function(x){ [b.y0, b.y1].forEach(function(y){ [b.z0, b.z1].forEach(function(z){ var v = new THREE.Vector3(x, y, z).project(cam); if (v.z > 1) behind = true; var q = { x:(v.x + 1) / 2 * rc.width, y:(1 - v.y) / 2 * rc.height }; mnx = Math.min(mnx, q.x); mxx = Math.max(mxx, q.x); mny = Math.min(mny, q.y); mxy = Math.max(mxy, q.y); }); }); });
      if (behind) return;
      if (cross ? (mxx >= L && mnx <= R && mxy >= T && mny <= B) : (mnx >= L && mxx <= R && mny >= T && mxy <= B)) out.push(k); });
    return out;
  }
  renderer.domElement.addEventListener('pointerup', function(e){
    if (selRect) { selRect.remove(); selRect = null; var d0 = down; down = null; if (d0) onBox(boxPick(d0.x, d0.y, e.clientX, e.clientY, e.clientX < d0.x), e); return; }
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    var rc = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), cam);
    if (PT) { var pth = ptHit(e); if (pth && PT.onClick) PT.onClick(pth); return; }   // 言葉で直す：石や R を 指す（v0.8.326）
    if (JM) { var jh = ray.intersectObjects(jMeshes.concat(meshes), false); if (jh.length && jh[0].object.userData.jari) JM(jh[0].object.userData.jari); return; }   // 砂利を 外す・戻す
    if (PM) { var inf = pmHit(e); if (inf && PM.onClick) PM.onClick(inf); return; }
    if (MS) { var mi = msHit(e); if (MS.onClick) MS.onClick(mi ? msOut(mi) : null); return; }
    var hits = wakuTags.length ? ray.intersectObjects(wakuTags, false) : []; if (!hits.length) hits = ray.intersectObjects(meshes, false); if (!hits.length && wakuMeshes.length) hits = ray.intersectObjects(wakuMeshes, false);   // 石が 無い 所で エリアの 面
    if (onPick) onPick(hits.length ? hits[0].object.userData.key : null, e);
  });
  // ダブルクリック＝onDbl（モデリングは v0.8.103 から 渡さない＝何も しない）
  if (onDbl) renderer.domElement.addEventListener('dblclick', function(e){ if (PT || PM || MS || e.button !== 0) return;
    var rc = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), cam);
    var hits = ray.intersectObjects(meshes, false); if (hits.length) onDbl(hits[0].object.userData.key); });
  // ── 石や その 一部（角の R など）を 指す（v0.8.326・「言葉で直す」）。opts = { onHover(info|null), onClick(info) }、info = { key, p:{x,y,z} }
  var PT = null, ptL = [], ptT = 0, ptG = new THREE.Group(); scene.add(ptG);
  function ptHit(e){ var rc = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), cam);
    var h = ray.intersectObjects(meshes, false)[0]; return h ? { key:h.object.userData.key, p:{ x:h.point.x, y:h.point.y, z:h.point.z }, x:e.clientX, y:e.clientY } : null; }
  renderer.domElement.addEventListener('pointermove', function(e){ if (!PT || e.buttons) return; var now = performance.now(); if (now - ptT < 30) return; ptT = now;
    var i = ptHit(e); renderer.domElement.style.cursor = i ? 'pointer' : 'crosshair'; if (PT.onHover) PT.onHover(i); });
  renderer.domElement.addEventListener('pointerleave', function(){ if (PT && PT.onHover) PT.onHover(null); });
  function pointMode(opts){ PT = opts || null; renderer.domElement.style.cursor = PT ? 'crosshair' : ''; }
  // 指した 所の 色：[{ key, color, box:{x0,x1,y0,y1,z0,z1}（あれば その 中の 面だけ） }]
  function setPoints(list){ ptL = list || []; clearDeep(ptG); ptL.forEach(function(q){ meshes.forEach(function(m){ if (m.userData.key !== q.key) return; var w = wtris(m), B = q.box, a = [];
        for (var i = 0; i < w.length; i += 9) { if (B) { var on = true; for (var j = 0; j < 9 && on; j += 3) on = w[i + j] > B.x0 - 0.6 && w[i + j] < B.x1 + 0.6 && w[i + j + 1] > B.y0 - 0.6 && w[i + j + 1] < B.y1 + 0.6 && w[i + j + 2] > B.z0 - 0.6 && w[i + j + 2] < B.z1 + 0.6; if (!on) continue; }
          var tn = triN(w, i / 9); if (!tn) continue; for (var n = 0; n < 9; n++) a.push(w[i + n] + tn.n.getComponent(n % 3) * 0.8); }   // 石の 面と 重なって まだらに ならない ように 0.8 mm 外
        if (!a.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
        var o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color:new THREE.Color(q.color), transparent:true, opacity:B ? 0.9 : 0.4, depthWrite:false, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-3 })); o.renderOrder = 995; ptG.add(o); }); }); dirty = true; }
  // ── 支点を 選ぶ（足した 部材の 置き方）。マウスを 当てた 部材の 面の 角・辺の 中点・面の 中心に 吸い付く。そこから 外れたら 面の 上の 点 ──
  // opts = { ok:function(鍵)→押せるか, onHover(info|null), onClick(info) }。info = { key, face, f:[fx,fy,fz], snap:'corner'|'edge'|'center'|'', p:{x,y,z} }
  var siteBands = [], PM = null, marks = new THREE.Group(), hoverG = new THREE.Group(); marks.renderOrder = 999; hoverG.renderOrder = 999; scene.add(marks); scene.add(hoverG);
  function dotTex(ring){ var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d');
    if (ring) { x.lineWidth = 9; x.strokeStyle = '#fff'; x.beginPath(); x.arc(32, 32, 24, 0, 7); x.stroke(); x.lineWidth = 5; x.strokeStyle = '#000'; x.beginPath(); x.arc(32, 32, 24, 0, 7); x.stroke(); x.fillStyle = '#000'; x.beginPath(); x.arc(32, 32, 7, 0, 7); x.fill(); }
    else { x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.fillStyle = '#000'; x.beginPath(); x.arc(32, 32, 19, 0, 7); x.fill(); }
    var t = new THREE.CanvasTexture(c); return t; }
  var TEX = { dot:dotTex(false), ring:dotTex(true) };
  function pts(list, color, size, ring){
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([].concat.apply([], list.map(function(p){ return [p.x, p.y, p.z]; })), 3));
    var m = new THREE.PointsMaterial({ color:new THREE.Color(color), size:size, sizeAttenuation:false, map:ring ? TEX.ring : TEX.dot, transparent:true, alphaTest:0.3, depthTest:false });
    var o = new THREE.Points(g, m); o.renderOrder = 999; return o;
  }
  function clearG(G){ while (G.children.length) { var o = G.children.pop(); o.geometry.dispose(); matBin(o.material); } }
  // 部材の 箱の 座標（回す 前）：底面の 中心が 原点
  function frame(k){ var r = last && last.r, b = r && r.boxes[k], p = r && r.parts[k]; if (!b) return null; var rot = +(p.rot || 0);
    return { c:new THREE.Vector3((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2), w:rot ? p.ow || p.w : b.x1 - b.x0, h:b.y1 - b.y0, d:rot ? p.od || p.d : b.z1 - b.z0, rot:rot * Math.PI / 180 }; }
  function toWorld(F, f){ var v = new THREE.Vector3((f[0] - 0.5) * F.w, f[1] * F.h, (f[2] - 0.5) * F.d); v.applyAxisAngle(new THREE.Vector3(0, 1, 0), F.rot); return v.add(F.c); }
  function scr(v, rc){ var q = v.clone().project(cam); return { x:(q.x + 1) / 2 * rc.width, y:(1 - q.y) / 2 * rc.height }; }
  // 敷地の 四隅・辺の 中心（v0.8.231）：key '#site'・f＝[左0〜右1, 0, 奥0〜前1]・地面（y=0）。置く 先を 選ぶ ときだけ（opts.siteSnap）
  function siteCands(){ var st = last && last.site; if (!PM || !PM.siteSnap || !st || !(st.W > 20 && st.D > 20)) return []; var o = [];
    [0, 0.5, 1].forEach(function(a){ [0, 0.5, 1].forEach(function(c){ if (a === 0.5 && c === 0.5) return;
      o.push({ key:'#site', face:'site', f:[a, 0, c], snap:a === 0.5 || c === 0.5 ? 'edge' : 'corner', p:new THREE.Vector3((a - 0.5) * st.W, 0, (c - 0.5) * st.D) }); }); });
    // エリア（石塔設置エリア・拝石エリア・塔婆エリア）の 四隅・辺の 中心・中心も（v0.8.307 本人「設置エリアも 移動などで 使う 点を 選択できる ように」）。
    //   置く 先は 設置寸法の 点として 覚える：f＝[x / 間口 ＋ 0.5, 高さ mm, z / 奥行 ＋ 0.5]（設置寸法の 枠は h＝1 なので f[1]＝高さ mm）
    areaRects.forEach(function(A){ if (PM.areaEx && PM.areaEx === A.key) return; if (!(A.x1 - A.x0 > 10 && A.z1 - A.z0 > 10)) return;
      [0, 0.5, 1].forEach(function(a){ [0, 0.5, 1].forEach(function(c){ var x = A.x0 + (A.x1 - A.x0) * a, z = A.z0 + (A.z1 - A.z0) * c, n = (a === 0.5) + (c === 0.5);
        o.push({ key:'#site', face:'site', area:A.key, col:A.col, f:[x / st.W + 0.5, A.y, z / st.D + 0.5], snap:n === 0 ? 'corner' : n === 1 ? 'edge' : 'center', p:new THREE.Vector3(x, A.y, z) }); }); }); });
    return o; }
  function siteNear(mx, my, rc, lim){ var best = null, bd = lim; siteCands().forEach(function(c){ var s2 = scr(c.p, rc), d = Math.hypot(s2.x - mx, s2.y - my); if (d < bd) { bd = d; best = c; } }); return best ? { c:best, d:bd } : null; }
  function pmHit(e){
    var r0 = pmHit0(e); if (!PM || !PM.siteSnap || (r0 && r0.band)) return r0;
    var rc = renderer.domElement.getBoundingClientRect(), mx = e.clientX - rc.left, my = e.clientY - rc.top;
    var sn = siteNear(mx, my, rc, 26); if (!sn) return r0;
    if (r0 && r0.snap) { var s0 = scr(new THREE.Vector3(r0.p.x, r0.p.y, r0.p.z), rc); if (Math.hypot(s0.x - mx, s0.y - my) <= sn.d) return r0; }   // 部材の 点の 方が 近ければ 部材
    var c = sn.c; return { key:'#site', face:'site', area:c.area || '', f:c.f.slice(), snap:c.snap, p:{ x:c.p.x, y:c.p.y, z:c.p.z }, cands:siteCands() };
  }
  function pmHit0(e){
    var rc = renderer.domElement.getBoundingClientRect(), mx = e.clientX - rc.left, my = e.clientY - rc.top;
    ray.setFromCamera(new THREE.Vector2(mx / rc.width * 2 - 1, -(my / rc.height) * 2 + 1), cam);
    var hs = ray.intersectObjects(meshes, false), k = null;
    for (var i = 0; i < hs.length; i++) { var kk = hs[i].object.userData.key; if (kk && (!PM.ok || PM.ok(kk))) { k = kk; break; } }   // 押せない 部材は 透かして 奥を 見る
    if (!k && PM.site && siteBands.length) { var sb = ray.intersectObjects(siteBands, false)[0]; if (sb) return { site:sb.object.userData.site, band:sb.object, p:{ x:sb.point.x, y:sb.point.y, z:sb.point.z }, cands:[] }; }   // 設置寸法の 帯（v0.8.212）
    if (!k) return pmLastHit(mx, my, rc);   // 部材から 外れても 前の 候補の 点に 近ければ 吸い付く（v0.8.176 下の 中央の 点が 部材の 外で 消えた）
    var F = frame(k); if (!F) return null;
    // 光線を 部材の 座標へ（回転を 戻す）
    var inv = new THREE.Vector3(0, 1, 0), o = ray.ray.origin.clone().sub(F.c).applyAxisAngle(inv, -F.rot), dv = ray.ray.direction.clone().applyAxisAngle(inv, -F.rot);
    var bx = new THREE.Box3(new THREE.Vector3(-F.w / 2, 0, -F.d / 2), new THREE.Vector3(F.w / 2, F.h, F.d / 2)), P = new THREE.Ray(o, dv).intersectBox(bx, new THREE.Vector3());
    if (!P) return null;
    var f = [P.x / F.w + 0.5, F.h ? P.y / F.h : 0, P.z / F.d + 0.5].map(function(v){ return Math.min(1, Math.max(0, v)); });
    var dd = [Math.abs(f[0]) * F.w, Math.abs(1 - f[0]) * F.w, Math.abs(f[1]) * F.h, Math.abs(1 - f[1]) * F.h, Math.abs(f[2]) * F.d, Math.abs(1 - f[2]) * F.d], fi = dd.indexOf(Math.min.apply(null, dd));
    var ax = fi >> 1, val = fi & 1, face = ['left', 'right', 'bottom', 'top', 'back', 'front'][fi], oth = [0, 1, 2].filter(function(a){ return a !== ax; });
    f[ax] = val;
    var cands = [];
    [0, 0.5, 1].forEach(function(u){ [0, 0.5, 1].forEach(function(v){ var g = [0, 0, 0]; g[ax] = val; g[oth[0]] = u; g[oth[1]] = v; var n = (u === 0.5) + (v === 0.5); cands.push({ f:g, snap:n === 0 ? 'corner' : n === 1 ? 'edge' : 'center' }); }); });
    [[0.5, 0, 0.5], [0.5, 1, 0.5], [0.5, 0.5, 0.5]].forEach(function(g){ if (!cands.some(function(c){ return c.f[0] === g[0] && c.f[1] === g[1] && c.f[2] === g[2]; })) cands.push({ f:g, snap:'center', face:g[1] === 0 ? 'bottom' : g[1] === 1 ? 'top' : face }); });   // 下・上の 中心と 真ん中も（円筒の 花立など・v0.8.180）
    var best = null, bd = 26;
    cands.forEach(function(c){ c.p = toWorld(F, c.f); var s2 = scr(c.p, rc), dist = Math.hypot(s2.x - mx, s2.y - my); if (dist < bd) { bd = dist; best = c; } });
    var info = best ? { key:k, face:best.face || face, f:best.f, snap:best.snap, p:best.p } : { key:k, face:face, f:f, snap:'', p:toWorld(F, f) };
    info.cands = cands; info.p = { x:info.p.x, y:info.p.y, z:info.p.z }; pmLast = { key:k, face:face, cands:cands }; return info;
  }
  var pmLast = null;   // 最後に 出した 面の 候補（部材の 外へ 出ても 出し続ける）
  // 部材の 外の 点（円筒の 花立の 箱の 角・下の 中心 など）：押せる 部材が 4 個 まで なら その 箱の 27 点（角・辺の 中点・面の 中心・真ん中）ぜんぶに 吸い付く（v0.8.180 本人「そこの 点を クリック できる ように」）
  var FN = ['left', 'right', 'bottom', 'top', 'back', 'front'];
  function boxCands(k){ var F = frame(k); if (!F) return []; var o = [];
    [0, 0.5, 1].forEach(function(a){ [0, 0.5, 1].forEach(function(b){ [0, 0.5, 1].forEach(function(c){ var g = [a, b, c], n = g.filter(function(v){ return v === 0.5; }).length;
      var fi = b === 0 ? 2 : b === 1 ? 3 : c === 1 ? 5 : c === 0 ? 4 : a === 0 ? 0 : a === 1 ? 1 : 2;   // 点の 面（下・上を 先に）
      o.push({ f:g, snap:n === 0 ? 'corner' : n === 1 ? 'edge' : 'center', face:FN[fi], key:k, p:toWorld(F, g) }); }); }); });
    return o; }
  function okKeys(){ var r = last && last.r; if (!r || !PM) return []; var ks = Object.keys(r.boxes).filter(function(k){ return !PM.ok || PM.ok(k); }); return ks.length <= 4 ? ks : []; }
  function pmLastHit(mx, my, rc){
    var best = null, bd = 26, all = [];
    okKeys().forEach(function(k){ all = all.concat(boxCands(k)); });
    (pmLast ? pmLast.cands.map(function(c){ return { f:c.f, snap:c.snap, p:c.p, face:pmLast.face, key:pmLast.key }; }) : []).concat(all).forEach(function(c){ var s2 = scr(c.p, rc), dist = Math.hypot(s2.x - mx, s2.y - my); if (dist < bd - 0.01) { bd = dist; best = c; } });
    if (!best) return null;
    return { key:best.key, face:best.face, f:best.f, snap:best.snap, p:{ x:best.p.x, y:best.p.y, z:best.p.z }, cands:all.length ? all : pmLast ? pmLast.cands : [best] };
  }
  var hovT = 0;
  renderer.domElement.addEventListener('pointermove', function(e){
    if (!PM || e.buttons) return; var now = performance.now(); if (now - hovT < 30) return; hovT = now;
    var inf = pmHit(e); clearG(hoverG);
    var scs = siteCands(); if (scs.length) { var sc0 = scs.filter(function(c){ return !c.area; }); if (sc0.length) hoverG.add(pts(sc0.map(function(c){ return c.p; }), '#a16207', 9, false));   // 設置寸法の 点は いつも 出す（茶色）
      var acs = {}; scs.forEach(function(c){ if (c.area) (acs[c.col] = acs[c.col] || []).push(c.p); }); Object.keys(acs).forEach(function(cl){ hoverG.add(pts(acs[cl], cl, 9, false)); }); }   // エリアの 点は エリアの 色（v0.8.307）
    if (!inf) { var ac = []; okKeys().forEach(function(k){ ac = ac.concat(boxCands(k)); }); if (!ac.length && pmLast) ac = pmLast.cands; if (ac.length) hoverG.add(pts(ac.map(function(c){ return c.p; }), '#475569', 9, false)); }   // 候補の 点は 消さない
    if (inf && inf.band) { var hm = new THREE.Mesh(inf.band.geometry, new THREE.MeshBasicMaterial({ color:PM.color || '#16a34a', transparent:true, opacity:0.55, depthWrite:false })); hm.rotation.copy(inf.band.rotation); hm.position.copy(inf.band.position); hm.position.y += 0.5; hm.renderOrder = 999; hoverG.add(hm); }
    else if (inf) { if (inf.key !== '#site') hoverG.add(pts(inf.cands.map(function(c){ return c.p; }), '#475569', 9, false)); hoverG.add(pts([inf.p], PM.color || '#e07a1f', 18, true)); }
    renderer.domElement.style.cursor = inf ? 'crosshair' : '';
    if (PM.onHover) PM.onHover(inf); dirty = true;
  });
  function pickMode(opts){ PM = opts || null; pmLast = null; clearG(hoverG); if (!PM) renderer.domElement.style.cursor = ''; dirty = true; }
  // 選んだ 支点の 印：[{p:{x,y,z}, color, ring}]
  function setMarks(list){ clearG(marks); (list || []).forEach(function(m){ marks.add(pts([m.p], m.color || '#e07a1f', m.ring ? 22 : 14, !!m.ring)); }); dirty = true; }

  // ── 測定（v0.8.49 本人「測定を 追加して、点 又は 面を クリックした 2 か所の 距離を 表示」）。Fusion の 測定と 同じ 吸い付き：
  // 当てた 面（同じ 平面の 三角 ぜんぶ）を 青く、その 面の 角（頂点）に 近づくと 点に 吸い付く。opts = { onClick(info|null), onHover(info|null) }
  // info = { t:'pt'|'face', p:{x,y,z}, n:[x,y,z]（面の 外向き）, key }
  var MS = null, wtMap = new WeakMap(), msHov = new THREE.Group(), msG = new THREE.Group(); msHov.renderOrder = 996; scene.add(msHov); scene.add(msG);
  function wtris(mesh){   // 三角の 頂点（世界の 座標）
    var w = wtMap.get(mesh); if (w) return w;
    var geo = mesh.geometry, pa = geo.attributes.position, idx = geo.index, n = Math.floor((idx ? idx.count : pa.count) / 3), v = new THREE.Vector3();
    w = new Float32Array(n * 9);
    for (var i = 0; i < n * 3; i++) { v.fromBufferAttribute(pa, idx ? idx.getX(i) : i).applyMatrix4(mesh.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
    wtMap.set(mesh, w); return w;
  }
  function triN(w, i){ var a = new THREE.Vector3(w[i * 9], w[i * 9 + 1], w[i * 9 + 2]), b = new THREE.Vector3(w[i * 9 + 3], w[i * 9 + 4], w[i * 9 + 5]), c = new THREE.Vector3(w[i * 9 + 6], w[i * 9 + 7], w[i * 9 + 8]);
    var n = b.clone().sub(a).cross(c.clone().sub(a)); return n.lengthSq() > 1e-12 ? { n:n.normalize(), a:a } : null; }
  // 当てた 三角と 同じ 平面（向き・高さが 同じ）の 三角を 集める
  function faceRegion(mesh, fi){
    var w = wtris(mesh), t0 = triN(w, fi); if (!t0) return null;
    var d0 = t0.n.dot(t0.a), tris = [], P = {}, E = {};
    var kk = function(x, y, z){ return Math.round(x * 10) + ',' + Math.round(y * 10) + ',' + Math.round(z * 10); };
    for (var i = 0, n = w.length / 9; i < n; i++) { var t = triN(w, i); if (!t || t.n.dot(t0.n) < 0.9995 || Math.abs(t.n.dot(t.a) - d0) > 0.5) continue; tris.push(i);
      var ks = [0, 1, 2].map(function(j){ var x = w[i * 9 + j * 3], y = w[i * 9 + j * 3 + 1], z = w[i * 9 + j * 3 + 2], k = kk(x, y, z); if (!P[k]) P[k] = new THREE.Vector3(x, y, z); return k; });
      [[0, 1], [1, 2], [2, 0]].forEach(function(e){ var a = ks[e[0]], b = ks[e[1]], k = a < b ? a + '|' + b : b + '|' + a; E[k] = (E[k] || 0) + 1; }); }
    // 吸い付く 点＝面の ふちの 角だけ（ふち＝1 つの 三角だけが 使う 辺。まっすぐ 続く ふちの 途中・面の 中の 点は 入れない）
    var nb = {}; Object.keys(E).forEach(function(k){ if (E[k] !== 1) return; var ab = k.split('|'); (nb[ab[0]] = nb[ab[0]] || []).push(ab[1]); (nb[ab[1]] = nb[ab[1]] || []).push(ab[0]); });
    var verts = [];
    Object.keys(nb).forEach(function(k){ var L = nb[k], v = P[k];
      if (L.length === 2) { var a = P[L[0]].clone().sub(v).normalize(), b = P[L[1]].clone().sub(v).normalize(); if (a.dot(b) < -0.9995) return; }
      verts.push(v); });
    return { n:t0.n, d:d0, tris:tris, verts:verts, w:w };
  }
  var msLast = null;
  function msHit(e){
    var rc = renderer.domElement.getBoundingClientRect(), mx = e.clientX - rc.left, my = e.clientY - rc.top;
    ray.setFromCamera(new THREE.Vector2(mx / rc.width * 2 - 1, -(my / rc.height) * 2 + 1), cam);
    // ボルト（金具の ネジ）を 押すと 穴の 中心（石の 面の 所。当たる 石が 無ければ ボルトの 根元）を 点に（v0.8.84 本人「測定モードで ネジを 選択すると 穴中心を 測定点に」）
    var ah = ancMeshes.length ? ray.intersectObjects(ancMeshes, false)[0] : null;
    if (ah) { var A = ah.object.userData.anc, c = A.E || A.p, hp = new THREE.Vector3(c[0], c[1], c[2]); return { t:'pt', p:hp, n:new THREE.Vector3(-A.dir[0], -A.dir[1], -A.dir[2]), key:A.key, hole:A.name || 'ボルト', reg:{ verts:[hp], tris:[], w:[] } }; }
    var hs = ray.intersectObjects(meshes, false), h = hs[0]; if (!h || h.faceIndex == null) return null;
    var ck = h.object.uuid + ':' + h.faceIndex, reg = msLast && msLast.ck === ck ? msLast.reg : faceRegion(h.object, h.faceIndex); if (!reg) return null;
    msLast = { ck:ck, reg:reg };
    var best = null, bd = 14;
    reg.verts.forEach(function(v){ var q = scr(v, rc), dd = Math.hypot(q.x - mx, q.y - my); if (dd < bd) { bd = dd; best = v; } });
    var n = reg.n.clone(); if (n.dot(ray.ray.direction) > 0) n.negate();   // 見て いる 側を 外向きに（裏の 面を 押した とき）
    return { t:best ? 'pt' : 'face', p:best ? best.clone() : h.point.clone(), n:n, key:h.object.userData.key, reg:reg };
  }
  function msOut(i){ var o = { t:i.t, p:{ x:i.p.x, y:i.p.y, z:i.p.z }, n:[i.n.x, i.n.y, i.n.z], key:i.key }; if (i.hole) o.hole = i.hole; return o; }
  function clearDeep(G){ while (G.children.length) { var o = G.children.pop(); o.traverse(function(c){ if (c.geometry) c.geometry.dispose(); if (c.material) { if (c.material.map) c.material.map.dispose(); matBin(c.material); } }); } }
  function faceMesh(reg, color, op){
    var a = []; reg.tris.forEach(function(i){ for (var j = 0; j < 9; j++) a.push(reg.w[i * 9 + j] + reg.n.getComponent(j % 3) * 0.6); });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color:new THREE.Color(color), transparent:true, opacity:op, depthWrite:false, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }));
    m.renderOrder = 996; return m;
  }
  var msHT = 0;
  renderer.domElement.addEventListener('pointermove', function(e){
    if (!MS || e.buttons) return; var now = performance.now(); if (now - msHT < 30) return; msHT = now;
    var inf = msHit(e); clearDeep(msHov);
    if (inf) {
      if (inf.t === 'face') msHov.add(faceMesh(inf.reg, '#3b82f6', 0.35));
      msHov.add(pts(inf.reg.verts.length < 400 ? inf.reg.verts : [], '#475569', 8, false));
      msHov.add(pts([inf.p], inf.t === 'pt' ? '#e07a1f' : '#2563eb', 18, true));
    }
    renderer.domElement.style.cursor = inf ? 'crosshair' : 'default';
    if (MS.onHover) MS.onHover(inf ? msOut(inf) : null); dirty = true;
  });
  function measureMode(opts){ MS = opts || null; msLast = null; clearDeep(msHov); renderer.domElement.style.cursor = MS ? 'default' : ''; dirty = true; }
  // 部材 key の 面で、点 p を 通り 向き n の 平面に ある 面（部材を 動かした あとの 面を 探す）
  function regionAt(key, p, n){
    var N = new THREE.Vector3(n[0], n[1], n[2]), d = N.x * p.x + N.y * p.y + N.z * p.z, best = null;
    meshes.forEach(function(m){ if (best || m.userData.key !== key) return; var w = wtris(m);
      for (var i = 0, c = w.length / 9; i < c; i++) { var t = triN(w, i); if (!t || Math.abs(t.n.dot(N)) < 0.9995 || Math.abs(t.n.dot(t.a) * Math.sign(t.n.dot(N)) - d) > 0.6) continue; best = faceRegion(m, i); return; } });
    return best;
  }
  // エリアを 選んだ ときの 寸法線（測定と 同じ 絵：補助線＋両端の 矢印＋数字・v0.8.279 本人「方向が 分からないので 測定の ように 絵で」）
  // 床の 長方形 x0..x1 × z0..z1（高さ y）の 前の 辺に 間口、左の 辺に 奥行。辺から off mm 外に 出す
  function areaDims(g, x0, x1, z0, z1, y, col, wTxt, dTxt, off0){ var c = new THREE.Color(col), lm = new THREE.LineBasicMaterial({ color:c, depthTest:false }), cm = new THREE.MeshBasicMaterial({ color:c, depthTest:false }), off = off0 || 70, AL = 26;
    var line = function(P){ var l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), lm); l.renderOrder = 1000; g.add(l); };
    var cone = function(tip, dir){ var gg = new THREE.ConeGeometry(7, AL, 12); gg.translate(0, -AL / 2, 0); var o = new THREE.Mesh(gg, cm); o.position.copy(tip); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); o.renderOrder = 1001; g.add(o); };
    var dim = function(A, B, e1, e2, txt){ line([e1, A]); line([e2, B]); line([A, B]); var u = B.clone().sub(A).normalize(); cone(A, u.clone().negate()); cone(B, u.clone());
      var sp = textSprite(txt, '#ffffff', col, pxSc(12)); sp.center.set(0.5, 0.5); sp.position.copy(A).add(B).multiplyScalar(0.5); sp.renderOrder = 1002; g.add(sp); };
    var zf = z1 + off, xl = x0 - off;
    dim(new THREE.Vector3(x0, y, zf), new THREE.Vector3(x1, y, zf), new THREE.Vector3(x0, y, z1), new THREE.Vector3(x1, y, z1), wTxt);   // 間口（前）
    dim(new THREE.Vector3(xl, y, z0), new THREE.Vector3(xl, y, z1), new THREE.Vector3(x0, y, z0), new THREE.Vector3(x0, y, z1), dTxt); }   // 奥行（左）
  function tagSprite(txt, bg){ var sp = textSprite(txt, bg); sp.center.set(0.5, 0.5); sp.scale.multiplyScalar(0.8); return sp; }
  // 測った 結果：list = [{ a:{x,y,z}, b:{x,y,z}, text, color, faces:[{key,p,n,color}]（色を ぬる 面）, tags:[{p,text,color}]（A・B の 札） }]、one＝1 つ目を 押した ところ（info）
  function setMeasures(list, one){
    clearDeep(msG);
    (list || []).forEach(function(m){
      var A = new THREE.Vector3(m.a.x, m.a.y, m.a.z), B = new THREE.Vector3(m.b.x, m.b.y, m.b.z), col = new THREE.Color(m.color || '#e07a1f');
      var ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([A, B]), new THREE.LineBasicMaterial({ color:col, depthTest:false })); ln.renderOrder = 1000; msG.add(ln);
      if (m.leg) { var dl = new THREE.LineDashedMaterial({ color:0x64748b, dashSize:20, gapSize:14, depthTest:false }), P = [A, new THREE.Vector3(B.x, A.y, A.z), new THREE.Vector3(B.x, A.y, B.z), B];   // X・Z・Y の 足（点線）
        var lg = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), dl); lg.computeLineDistances(); lg.renderOrder = 999; msG.add(lg); }
      if (m.arrows) {   // 寸法線の 矢印（v0.8.217）：短い ときは 外から 内へ 向ける
        var dv = B.clone().sub(A), ln0 = dv.length(), u = ln0 > 0.01 ? dv.clone().divideScalar(ln0) : new THREE.Vector3(1, 0, 0), AL = 22, out = ln0 < AL * 2.2, cm = new THREE.MeshBasicMaterial({ color:col, depthTest:false });
        var cone = function(tip, dir){ var g = new THREE.ConeGeometry(6, AL, 12); g.translate(0, -AL / 2, 0); var o = new THREE.Mesh(g, cm); o.position.copy(tip); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); o.renderOrder = 1001; msG.add(o); };
        if (out) { cone(A, u.clone()); cone(B, u.clone().negate()); var ex = new THREE.Line(new THREE.BufferGeometry().setFromPoints([A.clone().addScaledVector(u, -AL * 2), B.clone().addScaledVector(u, AL * 2)]), new THREE.LineBasicMaterial({ color:col, depthTest:false })); ex.renderOrder = 1000; msG.add(ex); }
        else { cone(A, u.clone().negate()); cone(B, u.clone()); } }
      (m.ext || []).forEach(function(e){ var el = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e[0].x, e[0].y, e[0].z), new THREE.Vector3(e[1].x, e[1].y, e[1].z)]), new THREE.LineBasicMaterial({ color:new THREE.Color(e[2] || m.color || '#e07a1f'), depthTest:false })); el.renderOrder = 1000; msG.add(el); });
      if (!m.noPts) msG.add(pts([A, B], m.color || '#e07a1f', 12, false));
      (m.rects || []).forEach(function(r){ var lm = new THREE.LineDashedMaterial({ color:new THREE.Color(r.color), dashSize:16, gapSize:10, depthTest:false }), rl = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(r.p.map(function(q){ return new THREE.Vector3(q.x, q.y, q.z); })), lm); rl.computeLineDistances(); rl.renderOrder = 998; msG.add(rl); });   // 面の 枠（隠れて いても 見える 破線・v0.8.217）
      if (m.text) { var sp = textSprite(m.text, m.color || '#e07a1f'); sp.center.set(0.5, m.lift || -0.15); sp.position.copy(A).add(B).multiplyScalar(0.5); msG.add(sp); }
      (m.faces || []).forEach(function(f){ var rg = regionAt(f.key, f.p, f.n); if (rg) { var fm = faceMesh(rg, f.color, 0.45); msG.add(fm);
      } });
      (m.tags || []).forEach(function(t){ var sp = tagSprite(t.text, t.color); sp.position.set(t.p.x, t.p.y, t.p.z); msG.add(sp); msG.add(pts([t.p], t.color, 14, false)); });
    });
    if (one) msG.add(pts([new THREE.Vector3(one.p.x, one.p.y, one.p.z)], '#e07a1f', 20, true));
    dirty = true;
  }
  // 描くのは 変わった ときだけ（止まって いる 間は 描かない。回す・ズーム・慣性の 間と 部材・地面・大きさが 変わった とき）
  var dirty = true;
  controls.addEventListener('change', function(){ dirty = true; });
  (function loop(){ if (!alive) return; requestAnimationFrame(loop); if (controls.update()) dirty = true; if (dirty) { if (LT.follow || MODE === 'real') placeLight(); dirty = false; renderer.render(scene, cam); matFlush(); if (tags.length) tagsPlace(); } })();
  // 3D の 中の 文字（赤い 札）。画面の 大きさで 一定
  // 敷地の 帯の しま（黒と 黄・斜め）
  var STRIPE = null;
  function stripeTex(){ if (STRIPE) return STRIPE; var c = document.createElement('canvas'); c.width = 64; c.height = 32; var x = c.getContext('2d');
    x.fillStyle = '#fde047'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#1f1f1f';
    [-32, 0, 32, 64].forEach(function(o){ x.beginPath(); x.moveTo(o, 32); x.lineTo(o + 16, 32); x.lineTo(o + 32, 0); x.lineTo(o + 16, 0); x.closePath(); x.fill(); });
    STRIPE = new THREE.CanvasTexture(c); STRIPE.wrapS = STRIPE.wrapT = THREE.RepeatWrapping; STRIPE.colorSpace = THREE.SRGBColorSpace; STRIPE.center.set(0.5, 0.5); return STRIPE; }
  // 画面の 文字の 大きさ（px）に なる textSprite の 倍率（v0.8.307 本人「エリアの 寸法が 小さすぎて 読めない。他と 合わせて」→ 部材の 寸法の 札 12px と 同じ）
  //   sizeAttenuation なしの 札の 高さ（px）＝ scale × P[1][1] × 画面の 高さ / 2。字は 30px で 描き 札の 高さ単位は 1/3600
  function pxSc(px){ var H = renderer.domElement.clientHeight || 600, P = cam.projectionMatrix.elements[5] || 1 / Math.tan(cam.fov * Math.PI / 360); return px / (30 / 3600 * P * H / 2); }
  function textSprite(txt, bg, fg, sc){   // sc＝大きさの 倍率（字は 同じ 解像度で 描き、見た目だけ 小さく）
    var c = document.createElement('canvas'), x = c.getContext('2d'), fs = 30, LS = String(txt).split('\n'), lh = fs + 10; x.font = 'bold ' + fs + 'px sans-serif';   // 改行で 2 行（v0.8.217）
    var tw = Math.ceil(Math.max.apply(null, LS.map(function(t){ return x.measureText(t).width; }))) + 28; c.width = tw; c.height = fs + 22 + lh * (LS.length - 1); x = c.getContext('2d'); x.font = 'bold ' + fs + 'px sans-serif';
    x.fillStyle = bg || '#b42020'; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, c.width, c.height, 10); else x.rect(0, 0, c.width, c.height); x.fill();
    x.fillStyle = fg || '#fff'; x.textBaseline = 'middle';
    var al = LS.length > 1 && LS.every(function(t){ return t.indexOf('：') > 0; }), cw = al ? Math.max.apply(null, LS.map(function(t){ return x.measureText(t.slice(0, t.indexOf('：'))).width; })) : 0;   // 「：」の 位置を そろえる（v0.8.217）
    if (al) { var w2 = Math.max.apply(null, LS.map(function(t){ return x.measureText(t.slice(t.indexOf('：'))).width; })); c.width = Math.ceil(cw + w2) + 28; x = c.getContext('2d'); x.font = 'bold ' + fs + 'px sans-serif'; x.fillStyle = bg || '#b42020'; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, c.width, c.height, 10); else x.rect(0, 0, c.width, c.height); x.fill(); x.fillStyle = fg || '#fff'; x.textBaseline = 'middle'; }
    LS.forEach(function(t, i){ var y = fs / 2 + 11 + lh * i + 1; if (!al) { x.fillText(t, 14, y); return; } var k = t.indexOf('：'), hd = t.slice(0, k); x.fillText(hd, 14 + cw - x.measureText(hd).width, y); x.fillText(t.slice(k), 14 + cw, y); });
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; var m = new THREE.SpriteMaterial({ map:t, depthTest:false, sizeAttenuation:false }), s = new THREE.Sprite(m);
    sc = sc || 1; s.scale.set(c.width / 3600 * sc, c.height / 3600 * sc, 1); s.center.set(0.5, 0); s.renderOrder = 1000; return s;
  }
  // ── 右クリック：押した 部材と 画面の 位置を 返す（メニューは kumitate.html）──
  renderer.domElement.addEventListener('contextmenu', function(e){
    e.preventDefault(); if (!onCtx || PM || MS) return;
    var rc = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), cam);
    var hs = wakuTags.length ? ray.intersectObjects(wakuTags, false) : []; if (!hs.length) hs = ray.intersectObjects(meshes, false); if (!hs.length && wakuMeshes.length) hs = ray.intersectObjects(wakuMeshes, false); onCtx(hs.length ? hs[0].object.userData.key : null, e.clientX, e.clientY);
  });
  // ── 大きさを 変更：広げられる 面に 矢印。矢印を 引くと onDrag(面, mm, 終わり)。押すだけ（引かない）は onDrag(面, 0, true, 'click') ──
  // faces = [{ id, p:{x,y,z}（面の 中心）, n:[x,y,z]（外向き）, ok（false＝灰色で 動かせない）}]
  var SZ = null, szG = new THREE.Group(), szDrag = null; szG.renderOrder = 998; scene.add(szG);
  function sizeMode(opts){
    while (szG.children.length) { var o = szG.children.pop(); o.traverse(function(c){ if (c.geometry) c.geometry.dispose(); if (c.material) matBin(c.material); }); }
    SZ = opts || null; dirty = true; if (!SZ) { renderer.domElement.style.cursor = ''; return; }
    var dist = cam.position.distanceTo(controls.target), L = Math.max(90, dist * 0.05), R = L * 0.12;
    SZ.faces.forEach(function(f){
      var col = f.ok === false ? 0x9aa0a8 : f.id === (szDrag && szDrag.id) ? 0xe07a1f : f.touch ? 0x8fd1a8 : 0x1f9d55, mat = new THREE.MeshBasicMaterial({ color:col, depthTest:false, transparent:true, opacity:0.95 });
      var a = new THREE.Group(), sh = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.35, R * 0.35, L * 0.7, 12), mat), hd = new THREE.Mesh(new THREE.ConeGeometry(R, L * 0.35, 16), mat.clone());
      var dot = new THREE.Mesh(new THREE.SphereGeometry(R * 0.55, 12, 8), mat.clone());
      sh.position.y = L * 0.35; hd.position.y = L * 0.7 + L * 0.175; a.add(sh); a.add(hd); a.add(dot);
      var gp = f.gap ? L * f.gap : 0; a.position.set(f.p.x + f.n[0] * gp, f.p.y + f.n[1] * gp, f.p.z + f.n[2] * gp); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(f.n[0], f.n[1], f.n[2]).normalize());
      a.traverse(function(c){ c.renderOrder = 998; c.userData.face = f.id; c.userData.ok = f.ok !== false; }); szG.add(a);
    });
    // 部材の 寸法（幅・奥行・高さ）：寸法線と 札。変えて いる 寸法は 橙（v0.8.24 本人「寸法を 変更する とき 部材の 寸法を 表示させて」）
    (SZ.dims || []).forEach(function(d){
      // 矢印の 先の 札（移動した 距離。v0.8.95）：面の 中心 から 外向きに 矢印の 長さ 少し 先
      if (d.tip) { var st = textSprite(d.text, d.hot ? '#e07a1f' : '#1f3a5f'); st.center.set(0.5, 0.5); st.userData.tipAx = d.ax || null;   // 札を 押すと 数を 打てる（v0.8.109）
        st.position.set(d.a.x + d.tip[0] * L * 1.3, d.a.y + d.tip[1] * L * 1.3, d.a.z + d.tip[2] * L * 1.3); szG.add(st); return; }
      var col = d.hot ? 0xe07a1f : 0x1f3a5f, lm = new THREE.LineBasicMaterial({ color:col, depthTest:false }), A = new THREE.Vector3(d.a.x, d.a.y, d.a.z), B = new THREE.Vector3(d.b.x, d.b.y, d.b.z);
      var pts = [A, B], t = d.t ? new THREE.Vector3(d.t[0], d.t[1], d.t[2]).multiplyScalar(L * 0.18) : null;
      if (d.arrow) { var AL = Math.min(26, A.distanceTo(B) / 4), u = B.clone().sub(A).normalize(), cm = new THREE.MeshBasicMaterial({ color:col, depthTest:false });   // 両端の 矢印（測定・エリアと 同じ 絵・v0.8.279）
        [[A, u.clone().negate()], [B, u]].forEach(function(q){ var gg = new THREE.ConeGeometry(AL * 0.27, AL, 12); gg.translate(0, -AL / 2, 0); var o = new THREE.Mesh(gg, cm); o.position.copy(q[0]); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q[1]); o.renderOrder = 998; szG.add(o); }); }
      else if (t) pts.push(A.clone().sub(t), A.clone().add(t), B.clone().sub(t), B.clone().add(t));
      var ln = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lm); ln.renderOrder = 997; szG.add(ln);
      if (d.e) d.e.forEach(function(e){ var el = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e[0].x, e[0].y, e[0].z), new THREE.Vector3(e[1].x, e[1].y, e[1].z)]), lm.clone()); el.renderOrder = 997; szG.add(el); });
      if (d.text) { var sp = textSprite(d.text, d.hot ? '#e07a1f' : '#1f3a5f'); sp.center.set(0.5, 0.5); sp.position.copy(A).add(B).multiplyScalar(0.5); szG.add(sp); }   // 札が 無い ときは 線だけ（札は HTML。v0.8.42）
    });
  }
  function szHit(e){
    if (!SZ) return null; var rc = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), cam);
    var hs = ray.intersectObjects(szG.children, true).filter(function(h){ return h.object.userData.ok; }); return hs.length ? hs[0].object.userData.face : null;
  }
  // 移動した 距離の 札（矢印の 先）に 当たったか：軸（'x'｜'y'｜'z'）を 返す
  function tipHit(e){
    if (!SZ || !SZ.onTip) return null; var rc = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), cam);
    var sp = szG.children.filter(function(o){ return o.isSprite && o.userData.tipAx; }), hs = ray.intersectObjects(sp, false); return hs.length ? hs[0].object.userData.tipAx : null;
  }
  renderer.domElement.addEventListener('pointerdown', function(e){
    if (!SZ || e.button !== 0) return;
    var ta = tipHit(e); if (ta) { SZ.onTip(ta, e.clientX, e.clientY); e.stopImmediatePropagation(); e.preventDefault(); return; }
    var id = szHit(e); if (!id) return;
    var f = SZ.faces.filter(function(x){ return x.id === id; })[0], rc = renderer.domElement.getBoundingClientRect();
    var a = scr(new THREE.Vector3(f.p.x, f.p.y, f.p.z), rc), b = scr(new THREE.Vector3(f.p.x + f.n[0] * 100, f.p.y + f.n[1] * 100, f.p.z + f.n[2] * 100), rc);
    var dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    szDrag = { id:id, x:e.clientX, y:e.clientY, lx:e.clientX, ly:e.clientY, mm:0, ux:dx / l, uy:dy / l, per:l / 100, moved:false };   // per＝1 mm の 画面の 長さ。mm＝引いた 量の 足し算（Shift を 押して いる 間は 1/10。v0.8.111 本人「シフトで マウスの 感度を 下げる」）
    renderer.domElement.setPointerCapture(e.pointerId); e.stopImmediatePropagation(); e.preventDefault();
  }, true);
  // 前の 位置からの 動きを 足す。Shift＝感度 1/10（途中で 押しても 離しても その 時から 効く）
  function szAcc(d, e){ var mx = e.clientX - d.lx, my = e.clientY - d.ly; d.lx = e.clientX; d.ly = e.clientY; d.mm += (mx * d.ux + my * d.uy) / d.per * (e.shiftKey ? 0.1 : 1); }
  renderer.domElement.addEventListener('pointermove', function(e){
    if (!SZ) return;
    if (!szDrag) { if (!e.buttons) renderer.domElement.style.cursor = szHit(e) ? 'grab' : tipHit(e) ? 'text' : ''; return; }
    var mx = e.clientX - szDrag.x, my = e.clientY - szDrag.y; if (!szDrag.moved && Math.hypot(mx, my) < 4) return;
    szDrag.moved = true; renderer.domElement.style.cursor = 'grabbing'; szAcc(szDrag, e);
    SZ.onDrag(szDrag.id, szDrag.mm, false);
  });
  renderer.domElement.addEventListener('pointerup', function(e){
    if (!szDrag) return; var d = szDrag; szDrag = null; renderer.domElement.style.cursor = '';
    if (d.moved) szAcc(d, e);
    if (SZ) SZ.onDrag(d.id, d.moved ? d.mm : 0, true, d.moved ? '' : 'click');
    e.stopImmediatePropagation(); down = null;
  }, true);
  // 地面の 見え方：''＝ふつう｜'half'＝半透明（GL の 下も 見える）｜'off'＝出さない（格子は のこす）
  function setGround(mode){
    var gm = ground.material;
    ground.visible = mode !== 'off' && MODE !== 'real';
    gm.transparent = mode === 'half'; gm.opacity = mode === 'half' ? 0.35 : 1; gm.depthWrite = mode !== 'half'; gm.needsUpdate = true; dirty = true;
  }
  return { update:update, setMode:setMode, setGloss:setGloss, setRealEdge:setRealEdge, mode:function(){ return MODE; }, fit:fit, look:look, setGround:setGround, setTexture:setTexture, setTexScale:setTexScale, setLight:setLight, jariMode:function(cb){ JM = cb || null; renderer.domElement.style.cursor = JM ? 'pointer' : ''; }, pickMode:pickMode, pointMode:pointMode, setPoints:setPoints, setMarks:setMarks, measureMode:measureMode, setMeasures:setMeasures, sizeMode:sizeMode, dragging:function(){ return !!szDrag; }, project:function(p){ var rc = renderer.domElement.getBoundingClientRect(), q = scr(new THREE.Vector3(p.x, p.y, p.z), rc); return { x:rc.left + q.x, y:rc.top + q.y }; }, png:function(){ var off = MODE === 'real' ? reflRender() : null; renderer.render(scene, cam); var u = renderer.domElement.toDataURL('image/png'); if (off) { off(); renderer.render(scene, cam); } return u; }, dispose:function(){ alive = false; clear(); cache.forEach(function(pg){ pg.traverse(function(o){ if (o.geometry) o.geometry.dispose(); }); }); cache.clear(); renderer.dispose(); } };
}
