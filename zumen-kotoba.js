// 石の 図面（zumen.html）：部材の 形を 言葉で 直す（AI・v0.9.237）
// 本人（2026-12-26）「部材の 編集も AIを 使えるように して」→ モデリングの「言葉で直す」と 同じ 欄を 加工図面の［3D］［並べる］に
//   辺・面・手順・図の 穴／削り の 一覧は アプリが 数えて id（e1・f1・s1・g1）で 渡す。Claude は id と 数字を 選ぶだけ。形は アプリ（CAD）が 作る
//   T＝試しの 間だけ：{ base:始める 前（K.snapU）, rows:[[どこ, 何, 前, 後]], say, sig:前の 面, box:前の 外形 }。v0.9.238 から 直せたら すぐ 決める（本人「自動実行していい。ダメなら元に戻せるように」）。やりとりは kotoba-log.js に 残し、［元に戻す］で 戻す
//   送るのは 言葉・部材の 名前・寸法・形だけ（件名・お客様名は 送らない）。鍵は 業務アプリの 設定「☁️ Claude（撤去・設計だけで使う）」
// K（zumen-3dedit.js が 渡す）：{ ctx, st, dom, over, view, ops, info, build, panel, tryBuild, snapU, restU, pickFace, pickEdge, edges, faceHi, lineOf, faceIt, faceName, plFrame, ev, label, delFace, skSync, drawSel }
import './kotoba-log.js?v=0.9.240';
import { create2 } from './zumen-kotoba2.js?v=0.9.240';
var MODEL = 'claude-opus-5-6', SUN = 30;   // 1寸＝30（モデリングの 言葉で直す・登録セットと 同じ）
var COL = ['#f08a24', '#a23be0', '#e0379b', '#e8c51c', '#19b5c9', '#8a5a2b'], CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
var AXD = { right:[0, 1], left:[0, -1], back:[1, 1], front:[1, -1], up:[2, 1], down:[2, -1] };
var CSS = '#kb{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);width:min(700px,calc(100% - 20px));box-sizing:border-box;z-index:7;background:#fff;color:#1d2a3e;border:2px solid #1f3a5f;border-radius:12px;box-shadow:0 6px 22px rgba(0,0,0,.25);padding:9px 11px;font-size:14px;line-height:1.45}' +
  '#kb button{font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}#kb button:disabled{opacity:.6}#kb .r{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#kb .r b{white-space:nowrap;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}' +
  '#kbIn{display:block;width:100%;box-sizing:border-box;margin:7px 0;min-height:66px;resize:none;font:inherit;font-size:18px;line-height:1.5;border:2px solid #2c5a91;border-radius:8px;padding:7px 10px}#kbGo{background:#d96f12;color:#fff;border:0;border-radius:8px;padding:9px 26px;margin-left:auto}#kbLog,#kbWin{border:0;background:none;color:#1f5fd0;padding:4px}#kbLog{margin-left:auto}#kb .k button:hover,#kb .k button.on{background:#fff3e2;box-shadow:0 0 0 3px #f08a24}#kbPt{background:#fff;color:#1f5fd0;border:2px solid #1f5fd0;border-radius:8px;padding:7px 10px}#kbPt.on{background:#1f5fd0;color:#fff}#kbFold{border:0;background:none;color:#667;padding:4px}' +
  '#kbOpen{display:none}#kb.fold{width:auto;padding:0;border:0;background:none;box-shadow:none;left:auto!important;right:10px;top:auto!important;bottom:10px!important;transform:none}#kb.fold>*{display:none}#kb.fold #kbOpen{display:block;background:#fff;color:#1f3a5f;border:2px solid #1f3a5f;border-radius:10px;padding:7px 11px}' +
  '#kbMv{height:18px;margin:-9px -11px 1px;cursor:move;touch-action:none;display:flex;align-items:center;justify-content:center}#kbMv::before{content:"";width:46px;height:5px;border-radius:3px;background:#b9c3d3}#kbMv:hover::before{background:#1f3a5f}' +
  '#kbOut:not(:empty){margin-top:6px;max-height:50vh;overflow:auto}#kb .c{display:flex;gap:14px;align-items:center}#kb table{flex:1;min-width:0;border-collapse:collapse}#kb td{padding:3px 6px;vertical-align:baseline;border:0}#kb .n{font-weight:700}#kb .a{text-align:right;color:#667}#kb .z{text-align:right;font-weight:700;color:#b4500a}' +
  '#kb .b{width:130px;display:flex;flex-direction:column;gap:7px}#kbYes{background:#1f7a45;color:#fff;border:0;border-radius:8px;padding:11px 6px}#kbNo{background:#fff;color:#1d2a3e;border:1px solid #aab4c8;border-radius:8px;padding:8px 6px}#kb .m{color:#556;font-size:13px;margin-top:5px}#kb .m.e{color:#b42020;font-weight:700}' +
  '#kb .q{display:flex;flex-direction:column;gap:5px;margin-bottom:8px}#kb .q .u{text-align:right}#kb .q span{display:inline-block;border-radius:10px;padding:5px 10px;max-width:85%;text-align:left;background:#f1f2f5}#kb .q .u span{background:#dfeafb}#kb .k{display:flex;flex-wrap:wrap;gap:7px}#kb .k button{background:#fff;color:#1d2a3e;border:2px solid #aab4c8;border-radius:9px;padding:7px 11px}#kb .k i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}#kb .k .x{border:0;color:#667;font-weight:400}' +
  '#kb .n,#kb td{word-break:keep-all;overflow-wrap:break-word}#kb td.z,#kb td.a,#kb td.a+td{white-space:nowrap}#kb td.z[colspan]{white-space:normal}#kb.nar .c{flex-direction:column;align-items:stretch}#kb.nar .c .b{width:auto;flex-direction:row}#kb.nar .c .b button{flex:1}#kb.nar .c{gap:8px}' +
  '#kbTip{display:none;position:fixed;z-index:60;pointer-events:none;background:#1f5fd0;color:#fff;font-size:13px;font-weight:700;padding:4px 9px;border-radius:7px;white-space:nowrap}';

function r1(x){ return Math.round(x * 10) / 10; }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function dist(a, b){ return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function boxOf(P){ var b = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]; P.forEach(function(q){ for (var i = 0; i < 3; i++) { b[0][i] = Math.min(b[0][i], q[i]); b[1][i] = Math.max(b[1][i], q[i]); } }); return b; }
// 同じ 名前が 2 つ 以上 なら ①②（上から・前から・左から）
function number(L){ var M = {}; L.forEach(function(x){ (M[x.nm] = M[x.nm] || []).push(x); }); Object.keys(M).forEach(function(n){ var G = M[n]; if (G.length < 2) return;
  G.sort(function(a, b){ return Math.round(b.at[2] - a.at[2]) || Math.round(a.at[1] - b.at[1]) || a.at[0] - b.at[0]; }).forEach(function(x, i){ x.nm += CIRC[i] || '（' + (i + 1) + '）'; }); }); return L; }

// 大きさが S0 → S1 に なった とき 近い 端からの mm の まま 動く 点（x は まん中 0、y・z は 0〜奥行・高さ）
export function endMove(p, S0, S1){ return p.map(function(q, i){ var d = S1[i] - S0[i]; return i === 0 ? q + (Math.abs(q) < 1 ? 0 : Math.sign(q) * d / 2) : Math.abs(q - S0[i] / 2) < 1 ? q + d / 2 : q > S0[i] / 2 ? q + d : q; }); }
export function create(K){
  var ctx = K.ctx, st = K.st, T = null, Q = [], O = null, A = null, PT = null, PS = [], GEO = null, busy = false, LG = window.KotobaLog.create('zumen'), HL = null, HT = 0;
  var css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  var el = document.createElement('div'); el.id = 'kb'; el.innerHTML = '<div id="kbMv" title="つかんで 動かす（ダブルクリックで 元の 場所）"></div><div class="r"><b>🤖 言葉で直す</b><button id="kbLog" title="この 部材で 頼んだ ことを ぜんぶ 出す（この 端末に 残る）"></button><button id="kbWin"></button><button id="kbFold" title="小さくする">－</button></div><div id="kbOut"></div><textarea id="kbIn" rows="2" autocomplete="off" title="Enter で 直す・Shift＋Enter で 改行・Ctrl+V で 画像を 貼る"></textarea><div class="r"><button id="kbPt" title="3D の 面や 辺、2D の 寸法・文字・線を 押して 名前を 入れる（Esc で やめる）">◎ 指す</button><button id="kbGo">直す</button></div><button id="kbOpen">🤖 言葉で直す</button>';
  ctx.box.appendChild(el); var tip = document.createElement('div'); tip.id = 'kbTip'; document.body.appendChild(tip);
  var $ = function(id){ return el.querySelector('#' + id); }, KW = null, IM = null, PH = -1, fit = window.KotobaLog.grow($('kbIn')), inSet = function(v){ $('kbIn').value = v; fit(); };
  var Z = create2(K, { geo:function(){ return geo(); }, stale:function(){ GEO = null; }, stepOf:stepOf, number:number, byId:byId, figSet:figSet, stepSet:stepSet, step:step, rebase:rebase, refit:refit, size:sizeTo, push:pushTo });   // 2D の 図を 指して 直す

  // ── いまの 形の 一覧 ──
  function xyz(q){ var a = [q.x, q.y, q.z]; try { q.delete && q.delete(); } catch (e) {} return a; }
  function mids(sh){ return sh.edges.map(function(e){ var m = xyz(e.pointAt(0.5)); m.a = xyz(e.pointAt(0)); m.b = xyz(e.pointAt(1)); return m; }); }
  function figs(){   // 図から できた 穴・削り（伸び縮みした 後の 大きさ）
    var m = ctx.getM(), v = m.comps[0].views, W = m.W, D = m.D, H = m.H, L = [], n = 0;
    [['top', 'cuts'], ['top', 'holes'], ['front', 'holes'], ['side', 'holes'], ['side', 'cuts']].forEach(function(a){ ((v[a[0]] && v[a[0]][a[1]]) || []).forEach(function(h, j){ if (!h || !h.pts) return;
      var us = h.pts.map(function(q){ return q[0]; }), vs = h.pts.map(function(q){ return q[1]; }), u0 = Math.min.apply(null, us), u1 = Math.max.apply(null, us), v0 = Math.min.apply(null, vs), v1 = Math.max.apply(null, vs), g = { id:'g' + (++n), f:a[0], a:a[1], j:j, dp:h.depth != null ? h.depth : null }, dp = h.depth || 0;
      var U = a[0] === 'side' ? [0, D] : [-W / 2, W / 2], VV = a[0] === 'top' ? [0, D] : [0, H];
      g.box = a[0] === 'top' ? a[1] === 'cuts' ? [[u0, v0, h.y0], [u1, v1, h.y1]] : [[u0, v0, H - dp], [u1, v1, H]] : a[0] === 'front' ? h.from === 'back' ? [[u0, D - dp, v0], [u1, D, v1]] : [[u0, 0, v0], [u1, dp, v1]] :
        a[1] === 'cuts' ? [[h.x0, u0, v0], [h.x1, u1, v1]] : h.from === 'left' ? [[-W / 2, u0, v0], [-W / 2 + dp, u1, v1]] : [[W / 2 - dp, u0, v0], [W / 2, u1, v1]];
      g.box = [[-W / 2, 0, 0], [W / 2, D, H]].map(function(lim, s){ return g.box[s].map(function(x, i){ return r1(s ? Math.min(x, lim[i]) : Math.max(x, lim[i])); }); });
      var cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, rr = h.pts.map(function(q){ return Math.hypot(q[0] - cu, q[1] - cv); }), rx = Math.min(u1, U[1]) - Math.max(u0, U[0]), ry = Math.min(v1, VV[1]) - Math.max(v0, VV[0]);
      if (h.pts.length > 7 && Math.max.apply(null, rr) - Math.min.apply(null, rr) < 0.3) { g.dia = r1((u1 - u0)); g.sz = 'φ' + g.dia; g.c = [cu, cv]; }
      else { var lu = u0 <= U[0] + 0.05, hu = u1 >= U[1] - 0.05, lv = v0 <= VV[0] + 0.05, hv = v1 >= VV[1] - 0.05;
        if (lu !== hu && lv !== hv) { g.c = [lu ? U[0] : U[1], lv ? VV[0] : VV[1]]; g.cor = 1; if (Math.abs(rx - ry) < 0.6 && h.pts.length > 6) g.R = r1(rx); }
        g.sz = g.R ? 'R' + g.R : r1(rx) + '×' + r1(ry); if (!g.c) g.c = [cu, cv]; }
      if (a[0] === 'top' && a[1] === 'cuts') { g.y0 = Math.max(0, h.y0); g.y1 = Math.min(H, h.y1); }
      var b = g.box, bk = h.from === 'back', sd = (b[0][1] <= 0.5 && b[1][1] < D - 0.5 ? '前の' : b[1][1] >= D - 0.5 && b[0][1] > 0.5 ? '後ろの' : '') + (b[1][0] >= W / 2 - 0.5 && b[0][0] > -W / 2 + 0.5 ? '右の' : b[0][0] <= -W / 2 + 0.5 && b[1][0] < W / 2 - 0.5 ? '左の' : '');
      g.nm = g.cor ? sd + '角の ' + (g.R ? 'R' + g.R : '欠き ' + g.sz) : (a[1] === 'cuts' ? sd + '欠き ' : (a[0] === 'top' ? '上の面' : a[0] === 'front' ? bk ? '背面' : '正面' : h.from === 'left' ? '左の面' : '右の面') + 'の ' + (g.dia ? '' : '四角い 形 ')) + g.sz + (a[1] === 'holes' ? 'の 穴' : ''); g.nm = g.nm.replace(/ /g, '');
      g.at = [0, 1, 2].map(function(i){ return (b[0][i] + b[1][i]) / 2; }); g.free = !h.ogami && !h.nige; L.push(g); }); });
    return number(L); }
  function geo(){
    if (GEO) return GEO; var I = K.info(); if (!I) return null; var sh = I.shape, pts = [], E = [], F = [], G = figs(), S = [], m = ctx.getM(), near = function(a, b){ return Math.abs(a - b) < 0.3; };
    sh.edges.forEach(function(e, i){ var P = [0, 0.25, 0.5, 0.75, 1].map(function(t){ return xyz(e.pointAt(t)); }), len = 0; try { len = e.length; } catch (er) { for (var k = 0; k < 4; k++) len += dist(P[k], P[k + 1]); } pts = pts.concat(P); E.push({ i:i, P:P, len:len, at:P[2] }); });
    var B = boxOf(pts), side = function(P){ var t = function(ax, w){ return P.every(function(q){ return near(q[ax], B[w][ax]); }); }; return { up:t(2, 1), dn:t(2, 0), fr:t(1, 0), bk:t(1, 1), rt:t(0, 1), lf:t(0, 0) }; };
    var inFig = function(b){ var hit = null; G.forEach(function(g){ if (!hit && [0, 1, 2].every(function(i){ return b[0][i] >= g.box[0][i] - 1 && b[1][i] <= g.box[1][i] + 1; })) hit = g; }); return hit; };
    E.forEach(function(e){ var P = e.P, s = side(P), d = [0, 1, 2].map(function(i){ return P[4][i] - P[0][i]; }), L = Math.hypot(d[0], d[1], d[2]), ln = L > 0.01 && Math.abs(dist(P[0], P[2]) + dist(P[2], P[4]) - L) < 0.02, ax = ln ? [0, 1, 2].filter(function(i){ return Math.abs(d[i]) > L * 0.999; })[0] : null, g = inFig(boxOf(P)); e.g = g;
      var z = s.up ? '上の' : s.dn ? '下の' : '', y = s.fr ? '前の' : s.bk ? '後ろの' : '', x = s.rt ? '右の' : s.lf ? '左の' : ''; e.line = ln; e.dir = !ln ? '曲線' : ax === 0 ? '左右' : ax === 1 ? '前後' : ax === 2 ? '縦' : '斜め';
      e.nm = ax === 2 && y && x ? y + x + '縦の辺' : ax === 0 && z && y ? z + y + '辺' : ax === 1 && z && x ? z + x + '辺' : (g ? g.nm + 'の' : (z || y || x || '途中の')) + (ln ? { '縦':'縦の', '左右':'横の', '前後':'前後の', '斜め':'斜めの' }[e.dir] : '曲がった') + '辺'; });
    var EH = {}; E.forEach(function(e){ if (e.g && e.g.dia) EH[e.i] = e.g; });   // 丸い 穴の ふち・底は 穴（g）で 言う（辺・面の 一覧に 入れない）
    E = E.filter(function(e){ return e.len > 1 && !EH[e.i]; }).sort(function(a, b){ return b.len - a.len; }).slice(0, 90); E.forEach(function(e, i){ e.id = 'e' + (i + 1); }); number(E);
    sh.faces.forEach(function(f, k){ var c = xyz(f.center), n = [0, 0, 0], b = f.boundingBox.bounds; try { n = xyz(f.normalAt(f.center)); } catch (er) {} var fl = f.geomType === 'PLANE', g = inFig(b), s = fl ? n.map(function(v){ return Math.abs(v) > 0.999 ? Math.sign(v) : 0; }) : [0, 0, 0], ax = [0, 1, 2].filter(function(i){ return s[i]; })[0];
      var out = ax != null && near(c[ax], B[s[ax] > 0 ? 1 : 0][ax]), nm = g && !out ? g.nm + (fl && ax != null ? 'の' + ['横', '前後', '底'][ax] + 'の面' : 'の曲面') : ax != null ? K.faceName(s).replace(/ /g, '') : fl ? '斜めの面' : '曲面'; if (!g && ax != null && !out) nm = '途中の' + nm;
      F.push({ k:k, n:n, s:s, ax:ax, flat:fl, at:c, b:b, nm:nm, g:g && !out ? g : null, cyl:!fl }); });
    var srt = F.filter(function(f){ return !(f.g && f.g.dia); }).sort(function(a, b){ var ar = function(f){ var d = [0, 1, 2].map(function(i){ return f.b[1][i] - f.b[0][i]; }).sort(function(p, q){ return q - p; }); return d[0] * d[1]; }; return ar(b) - ar(a); }).slice(0, 60); srt.forEach(function(f, i){ f.id = 'f' + (i + 1); }); number(srt);
    K.ops().forEach(function(op, i){ var l = K.label(op), s = { id:'s' + (i + 1), i:i, op:op, nm:'手順' + (i + 2) + '（' + l[0].replace(/ /g, '') + '）', tx:l.join(' '), at:[0, 0, 0] }; S.push(s);
      if (op.off || op.bad) return;
      if (op.t === 'cut' || op.t === 'ext') { var k0 = op.sk && op.sk[0]; if (!k0 || !k0.c || op.sk.length > 1) return; var F0 = K.plFrame(op.pl), a = K.ev(k0.c[0]), c = K.ev(k0.c[1]), w = k0.k === 'circ' ? K.ev(k0.r) : K.ev(k0.w) / 2, h = k0.k === 'circ' ? w : K.ev(k0.h) / 2, sg = op.t === 'cut' || op.rev ? -1 : 1, dd = op.d === 'thru' ? 1e5 : K.ev(op.d), P = [];
        [-1, 1].forEach(function(p){ [-1, 1].forEach(function(q){ [0, 1].forEach(function(t){ P.push([0, 1, 2].map(function(j){ return F0.o[j] + F0.x[j] * (a + p * w) + F0.y[j] * (c + q * h) + F0.n[j] * sg * dd * t; })); }); }); }); s.box = boxOf(P); } });
    return GEO = { EH:EH, sh:sh, B:B, E:E, F:srt, FA:F, G:G, S:S, m:m }; }
  function byId(id){ var g = geo(); if (!g) return null; if (/^[dtl]\d/.test(id)) return Z.byId(id); return g.E.concat(g.F, g.G, g.S).filter(function(x){ return x.id === id; })[0] || null; }

  // ── 重ねて 出す（青＝指した 所・色＝候補・橙＝変わった 面）──
  function hiFace(k, col){ var I = K.info(), g = I && I.fg && I.fg[k]; if (g) K.faceHi({ fg:g, tri:{ normal:{ dot:function(){ return 0; } } }, pt:null }, col); }
  function hi(x, col){ if (!x || /^[dtl]\d/.test(x.id)) return; var g = geo(), c = parseInt(col.slice(1), 16);
    if (x.id[0] === 'e') { var L = K.edges()[x.i]; if (L) K.fat(L.P, c); return; } if (x.id[0] === 'f') { hiFace(x.k, c); return; }
    if (x.id[0] === 'g') { g.FA.forEach(function(f){ if (f.g && f.g.id === x.id) hiFace(f.k, c); }); return; }
    g.FA.forEach(function(f){ if (stepOf(f) === x) hiFace(f.k, c); }); }
  function over(c){ if (el.classList.contains('fold') || !Z.has()) return; var M = []; pks().forEach(function(p){ p.ids.forEach(function(id){ if (/^[dtl]\d/.test(id)) M.push({ id:id, col:p.col }); }); }); ptIn($('kbIn').value).concat(PT && PT.hov || []).forEach(function(o){ if (/^[dtl]\d/.test(o.id)) M.push({ id:o.id, col:'#1f5fd0' }); }); Z.over(c, M, T); }
  // 候補：PH＝マウスを 当てて いる もの（v0.9.239）。その 所だけ 濃い 橙・ほかは 出さない
  function pks(){ if (!O || !O.pick) return []; var H = O.pick[PH]; if (H && H.ids.length) return [{ ids:H.ids, col:'#ff6a00', big:1 }]; return O.pick.filter(function(p){ return p.col; }); }
  function hov1(i){ if (i === PH) return; PH = i; [].forEach.call($('kbOut').querySelectorAll('[data-k]'), function(b){ b.classList.toggle('on', +b.dataset.k === i); }); if (O && O.pick && !A) K.drawSel(); }
  function draw(){ if (Z.has()) redraw(); if (el.classList.contains('fold') || st.cmd) return; if (T && T.ch || HL) (T ? T.ch : HL).forEach(function(k){ hiFace(k, 0xf08a24); });
    pks().forEach(function(p){ p.ids.forEach(function(id){ hi(byId(id), p.col); }); }); ptIn($('kbIn').value).forEach(function(o){ hi(byId(o.id), '#1f5fd0'); }); if (PT && PT.hov) hi(byId(PT.hov.id), '#2f8cff'); }

  // ── ◎ 指す ──
  function stepOf(f){ var g = geo(), r = null; g.S.forEach(function(s){ var op = s.op; if (r || op.off || op.bad) return;
      if (s.box && op.t === 'cut' && [0, 1, 2].every(function(i){ return f.b[0][i] >= s.box[0][i] - 1 && f.b[1][i] <= s.box[1][i] + 1; })) r = s;
      if (op.t === 'fil' || op.t === 'cha') { var rr = K.ev(op.r); (op.e || []).forEach(function(e){ var p = e.p.map(K.ev); if (f.at && dist(f.at, p) < rr * 1.6 + 2 && [0, 1, 2].filter(function(i){ return f.b[1][i] - f.b[0][i] <= rr * 1.05 + 0.5; }).length >= 2) r = s; }); } }); return r; }
  function ptOf(e){ var g = geo(); if (!g) return null; var i = K.pickEdge(e); if (i != null && g.EH[i]) return { nm:g.EH[i].nm, id:g.EH[i].id, p:null }; var E = i == null ? null : g.E.filter(function(x){ return x.i === i; })[0], f = K.pickFace(e), p = f && f.p; if (E && !(f && stepOf(g.FA[f.fk] || {}) ) ) return { nm:E.nm, id:E.id, p:null };
    var F = f && g.FA[f.fk]; if (!F) return null; var x = F.g || stepOf(F) || F; return x.id ? { nm:x.nm, id:x.id, p:x === F ? p.map(r1) : null } : null; }
  function ptIn(t){ return PS.slice().sort(function(a, b){ return b.nm.length - a.nm.length; }).filter(function(o){ if (t.indexOf(o.nm) < 0) return false; t = t.split(o.nm).join('\n'); return true; }); }
  function ptAdd(o){ if (!o) return; PS = PS.filter(function(x){ return x.nm !== o.nm; }).concat(o).slice(-30); var i = $('kbIn'), v = i.value, a = i.selectionStart == null ? v.length : i.selectionStart, z = i.selectionEnd == null ? a : i.selectionEnd, pre = v.slice(0, a), ed = PS.filter(function(x){ return pre.slice(-x.nm.length) === x.nm; })[0];
    if (!(ed && ed.nm === o.nm)) { var ins = (ed ? 'と' : '') + o.nm; i.value = pre + ins + v.slice(z); a += ins.length; } i.focus(); i.setSelectionRange(a, a); fit(); K.drawSel(); }
  function ptSet(on){ if (!!on === !!PT) return; if (on) { if (st.cmd) ctx.prompt('先に いまの コマンドを Esc で やめて ください'); if (st.cmd) return; st.pick = null; } PT = on ? { hov:null } : null; tip.style.display = 'none'; $('kbPt').classList.toggle('on', !!on); K.drawSel(); show(); if (on) $('kbIn').focus(); }
  var hov = function(e, of){ if (!PT || e.buttons) return; var o = of(e), h = PT.hov; if ((o && o.id) !== (h && h.id)) { PT.hov = o; K.drawSel(); } tip.style.display = o ? 'block' : 'none'; if (o) { tip.textContent = o.nm; tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 6) + 'px'; tip.style.top = e.clientY + 16 + 'px'; } }, hovOff = function(){ tip.style.display = 'none'; if (PT && PT.hov) { PT.hov = null; K.drawSel(); } };
  K.dom.addEventListener('pointermove', function(e){ hov(e, ptOf); }); K.dom.addEventListener('pointerleave', hovOff);
  // 並べる の 左の 2D：寸法・文字・線を 押す（2D の 道具に 渡さない）
  var c2 = document.getElementById('cv'), eat = 0; c2.addEventListener('pointermove', function(e){ hov(e, Z.hit); }); c2.addEventListener('pointerleave', hovOff);
  window.addEventListener('pointerdown', function(e){ if (!PT || e.target !== c2 || e.button || !Z.has()) return; e.stopImmediatePropagation(); e.preventDefault(); eat = 1; ptAdd(Z.hit(e)); }, true);
  ['pointerup', 'mousedown', 'mouseup', 'click'].forEach(function(k){ window.addEventListener(k, function(e){ if (!eat || e.target !== c2) return; e.stopImmediatePropagation(); e.preventDefault(); if (k === 'click') eat = 0; }, true); });

  // ── 形を 変える ──
  function occ(v){ var m = ctx.getM(), s = m.BZ.scaleViews(v, m.W, m.D, m.H); return ctx.mod.occBuild(s, m.W, m.D, m.H); }
  function setSize(ax, val){ var d = ctx.getDef(), k = 'WDH'[ax]; if (!d.params || !d.params[k]) throw new Error('この 部材は 大きさを 変えられません');
    rebase(); var m0 = ctx.getM(), S0 = [m0.W, m0.D, m0.H], F0 = figs(), P0 = F0.map(function(g){ return JSON.parse(JSON.stringify(K.view()[g.f][g.a][g.j].pts)); }); ctx.getM().BZ.setValue(d, k, val); if (d.lock && d.lock[k] != null) d.lock[k] = val; ctx.refreshM();
    // 図の 穴・削りも 近い 端からの mm の まま（2D の 図の 伸ばし方 skStretch と 同じ）。端を 決めて ある 穴（fit）・石の 半分より 大きい 形は 前からの 伸び縮み
    var m1 = ctx.getM(), S1 = [m1.W, m1.D, m1.H]; rebase(); F0.forEach(function(g, n){ var h = K.view()[g.f][g.a][g.j], AX = { top:[0, 1], front:[0, 2], side:[1, 2] }[g.f], c1 = endMove(g.at, S0, S1); if (!g.free || h.fit) return;
      AX.forEach(function(i, q){ if (Math.abs(S1[i] - S0[i]) < 1e-9 || g.box[1][i] - g.box[0][i] > S0[i] * 0.5) return; h.pts.forEach(function(x, w){ if (P0[n][w]) x[q] = Math.round((P0[n][w][q] + c1[i] - g.at[i]) * 1000) / 1000; }); }); }); ctx.refreshM(); }
  // 前の 辺（R・面取りの 手順）が 形の 変わった あとも 同じ 辺を 指す ように：手順の 直前の 形どうしで くらべる。
  //   辺の 数が 同じ＝同じ 番号の 辺。違う（円弧の 分け方が 変わる など）＝両端を 近い 端からの mm で 動かした 所に いちばん 近い、同じ 向きの 辺
  function refit(u0){ var v = K.view(), L = v.ops || [], ov = u0.v, oL = ov.ops || [], P = u0.p, m1 = ctx.getM(), S0 = ['W', 'D', 'H'].map(function(k){ return +(P[k].value != null ? P[k].value : P[k]['default']); }), S1 = [m1.W, m1.D, m1.H]; if (L.length !== oL.length) return;
    var sh = function(q){ return q.map(function(x, i){ var d = S1[i] - S0[i]; return i === 0 ? x + (Math.abs(x) < 1 ? 0 : Math.sign(x) * d / 2) : Math.abs(x - S0[i] / 2) < 1 ? x + d / 2 : x > S0[i] / 2 ? x + d : x; }); };
    var dir = function(e){ var l = dist(e.a, e.b); return l < 0.01 ? null : [0, 1, 2].map(function(i){ return (e.b[i] - e.a[i]) / l; }); };
    L.forEach(function(op, i){ if (!op || op.off || op.t !== 'fil' && op.t !== 'cha' || !op.e) return; try {
      var a = mids(ctx.mod.occBuild(m1.BZ.scaleViews(Object.assign({}, ov, { ops:oL.slice(0, i) }), S0[0], S0[1], S0[2]), S0[0], S0[1], S0[2])), b = mids(occ(Object.assign({}, v, { ops:L.slice(0, i) })));
      op.e = op.e.map(function(x){ var p = x.p.map(function(q){ return ctx.mod.evalNum(q, S0[0], S0[1], S0[2]); }), j = -1, t = null; a.forEach(function(q, k){ if (dist(q, p) < 0.5) j = k; }); if (j < 0) return x;
        if (a.length === b.length) t = b[j]; else { var A0 = sh(a[j].a), B0 = sh(a[j].b), c = dir(a[j]), w = c ? [0, 1, 2].map(function(k){ return (A0[k] + B0[k]) / 2; }) : sh(a[j]), bd = Infinity; b.forEach(function(q){ var g = dir(q), d = dist(q, w); if (!!c !== !!g || c && Math.abs(c[0] * g[0] + c[1] * g[1] + c[2] * g[2]) < 0.99) return; if (d < bd) { bd = d; t = q; } }); if (bd > 60) t = null; }
        return !t || dist(p, t) < 0.01 ? x : { p:[0, 1, 2].map(function(k){ return Math.round(t[k] * 1e6) / 1e6; }) }; }); } catch (e) { console.warn('refit', e); } }); }
  // 大きさが 変わった とき、面に 掘った 円・四角と 押し引きの 点は 近い 端からの mm の まま（図の 穴と 同じ 考え）
  function keepEnds(u0){ var m = ctx.getM(), P = u0.p, S0 = ['W', 'D', 'H'].map(function(k){ return +(P[k].value != null ? P[k].value : P[k]['default']); }), S1 = [m.W, m.D, m.H], ev0 = function(x){ return ctx.mod.evalNum(x, S0[0], S0[1], S0[2]); };
    var mv = function(pl, c){ if (!pl || !c || c.some(function(q){ return typeof q !== 'number'; })) return c; var o0 = pl.o.map(ev0), o1 = pl.o.map(K.ev), n = pl.n, x = pl.x, y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
      var q = [0, 1, 2].map(function(i){ var p = o0[i] + x[i] * c[0] + y[i] * c[1], d = S1[i] - S0[i]; if (Math.abs(n[i]) > 0.5) return p; return i === 0 ? p + (Math.abs(p) < 1 ? 0 : Math.sign(p) * d / 2) : Math.abs(p - S0[i] / 2) < 1 ? p + d / 2 : p > S0[i] / 2 ? p + d : p; }), r = q.map(function(v, i){ return Math.abs(n[i]) > 0.5 ? 0 : v - o1[i]; });
      return [r[0] * x[0] + r[1] * x[1] + r[2] * x[2], r[0] * y[0] + r[1] * y[1] + r[2] * y[2]].map(function(v){ return Math.round(v * 1000) / 1000; }); };
    (K.view().ops || []).forEach(function(op){ if ((op.t === 'ext' || op.t === 'cut') && !op.skRef && !op.rg) (op.sk || []).forEach(function(k){ if (k.c) k.c = mv(op.pl, k.c); }); if (op.t === 'pp') { op.c = mv(op.pl, op.c); (op.fs || []).forEach(function(f){ f.c = mv(f.pl, f.c); }); } }); }
  // 図の 穴・削りの 直しは 今の 大きさの 数で：もとの 大きさ（base）が 違えば 先に 今の 大きさに そろえる
  function rebase(){ var v = K.view(), m = ctx.getM(), b = v.base; if (b && Math.abs(b.W - m.W) + Math.abs(b.D - m.D) + Math.abs(b.H - m.H) < 1e-6) return; var s = m.BZ.scaleViews(v, m.W, m.D, m.H); Object.keys(s).forEach(function(k){ if (k !== 'ops') v[k] = s[k]; }); v.base = { W:m.W, D:m.D, H:m.H }; }
  function build1(own){ K.tryBuild(K.view(), own); }
  // 1 つの 直し（だめなら 戻して 理由を 投げる）
  function step(fn){ var u = K.snapU(), n0 = (K.view().ops || []).length; try { var own = fn(u), bad0 = (u.v.ops || []).filter(function(o){ return o.bad; }).length, nb; GEO = null; nb = K.tryBuild(K.view(), own); if (nb > bad0) throw new Error('あとの 手順が 作れなく なります'); } catch (e) { K.restU(u, 1); GEO = null; throw e; } }
  function put(op){ var v = K.view(); v.ops = (v.ops || []).concat([op]); return v.ops.length - 1; }
  // 辺：頼まれた ときの まん中 → 今の 形の 同じ 辺（前の 直しで 少し 動いて いれば 向きの 同じ 近い 辺）
  function edgeNow(e){ var M = K.info().shape.edges, best = null, bd = 60; M.forEach(function(x){ var p = xyz(x.pointAt(0.5)), d = dist(p, e.at); if (d >= bd) return; if (d > 0.5) { var a = xyz(x.pointAt(0)), b = xyz(x.pointAt(1)), c = [0, 1, 2].map(function(i){ return b[i] - a[i]; }), g = [0, 1, 2].map(function(i){ return e.P[4][i] - e.P[0][i]; }), l = Math.hypot(c[0], c[1], c[2]) * Math.hypot(g[0], g[1], g[2]); if (!(l > 0) || Math.abs(c[0] * g[0] + c[1] * g[1] + c[2] * g[2]) / l < 0.99) return; } bd = d; best = p; }); return best; }
  function faceNow(f){ var I = K.info(), best = -1, bd = Infinity; I.shape.faces.forEach(function(x, k){ if (x.geomType !== 'PLANE') return; var n = xyz(x.normalAt(x.center)); if (n[0] * f.n[0] + n[1] * f.n[1] + n[2] * f.n[2] < 0.999) return; var d = dist(xyz(x.center), f.at); if (d < bd) { bd = d; best = k; } });
    if (best < 0) return null; var c = xyz(I.shape.faces[best].center); return K.faceIt({ n:f.n.map(function(v){ return Math.abs(v) > 0.9986 ? Math.sign(v) : Math.abs(v) < 0.001 ? 0 : v; }), p:c, fk:best, flat:true }); }
  var short = function(L){ var n = L.map(function(x){ return x.nm; }); return n.slice(0, 2).join('・') + (n.length > 2 ? ' ほか ' + (n.length - 2) : ''); };

  function sizeTo(ax, z){ if (!(z > 0)) throw new Error('大きさの 数が 0 以下に なります'); step(function(u){ setSize(ax, Math.round(z * 100) / 100); keepEnds(u); refit(u); }); }
  function pushTo(F, v, thru){ var it = F.map(faceNow); if (it.some(function(f){ return !f; })) throw new Error('面が 見つからない'); var pp = { t:'pp', pl:it[0].ref.pl, c:it[0].c, d:thru ? 'thru' : v, nm:it[0].nm }; if (it.length > 1) pp.fs = it.slice(1).map(function(f){ return { pl:f.ref.pl, c:f.c, nm:f.nm }; }); step(function(){ return put(pp); }); }
  function run(list){   // → [できなかった 文]。GEO（id）は 頼まれた ときの 形の もの
    var g0 = geo(), ids = {}, ng = [], rows = [], mm = function(x, o){ return Math.round((+x || 0) * (o.unit === 'sun' ? SUN : 1) * 100) / 100; }; g0.E.concat(g0.F, g0.G, g0.S).forEach(function(x){ ids[x.id] = x; }); list.forEach(function(o){ (o.ids || []).forEach(function(id){ if (/^[dtl]\d/.test(id) && !ids[id]) ids[id] = Z.byId(id); }); });
    var ORD = ['step', 'fig', 'dim', 'r', 'cha', 'push', 'hole', 'del', 'size', 'text', 'spread', 'redraw'], L = list.slice().sort(function(a, b){ return ORD.indexOf(a.op) - ORD.indexOf(b.op); });
    // 消す：番号の 後ろから
    var dels = []; L.filter(function(o){ return o.op === 'del'; }).forEach(function(o){ dels = dels.concat(o.ids.map(function(id){ return ids[id]; })); if (!o.ids.length || o.ids.some(function(id){ return !ids[id]; })) ng.push('消す 所が 見つからない'); });
    L.forEach(function(o){ if (o.op === 'del') return; var X = (o.ids || []).map(function(id){ return ids[id]; }).filter(Boolean), kd = function(c){ return X.filter(function(x){ return x.id[0] === c; }); }, v = mm(o.value, o);
      try { if (/^(dim|text|spread|redraw)$/.test(o.op) && !Z.has()) throw new Error('2D の 直しは［並べる］で');
        if (o.op === 'redraw') { T.re = 1; rows.push(['2D の図', '線をかき直す', '', '3D の形から']); return; }
        if (o.op !== 'size' && X.length !== (o.ids || []).length || o.op !== 'size' && !X.length) throw new Error('直す 所が 見つからない');
        if (o.op === 'size') { var ax = { w:0, d:1, h:2 }[o.dir], m = ctx.getM(), a = [m.W, m.D, m.H][ax], z = o.mode === 'by' ? a + v : v; if (ax == null || !(z > 0)) throw new Error('大きさの 数が 0 以下に なります'); if (Math.abs(z - a) < 0.01) return;
          sizeTo(ax, z); rows.push(['部材', ['幅', '奥行', '高さ'][ax], r1(a), r1(z)]); return; }
        if (o.op === 'r' || o.op === 'cha') { var E = kd('e'); if (!E.length || E.length !== X.length) throw new Error('R・面取りは 辺に 付けます'); if (!(v > 0)) throw new Error('大きさの 数が ありません'); var v2 = mm(o.value2, o), ps = E.map(edgeNow); if (ps.some(function(p){ return !p; })) throw new Error('辺が 見つからない');
          var op = { t:o.op === 'r' ? 'fil' : 'cha', e:ps.map(function(p){ return { p:p.map(function(x){ return Math.round(x * 1e6) / 1e6; }) }; }), r:v }; if (o.op === 'cha' && v2 > 0 && v2 !== v) { op.k = 'two'; op.r2 = v2; } step(function(){ return put(op); }); rows.push([short(E), o.op === 'r' ? 'R' : '面取り', '', v + (op.r2 ? '×' + op.r2 : '')]); return; }
        if (o.op === 'push') { var F = kd('f'); if (!F.length || F.length !== X.length || F.some(function(f){ return !f.flat; })) throw new Error('押し引きは 平らな 面だけ'); if (!v && !o.thru) throw new Error('距離の 数が ありません'); pushTo(F, v, o.thru); rows.push([short(F), o.thru ? '抜く' : v > 0 ? '出す' : '引っ込める', '', o.thru ? '貫通' : Math.abs(v)]); return; }
        if (o.op === 'hole') { X.forEach(function(f){ hole(o, f, v, mm, rows); }); return; }
        if (o.op === 'step') { X.forEach(function(s){ stepSet(o, s, v, rows); }); return; }
        if (o.op === 'fig') { X.forEach(function(g){ figSet(o, g, v, rows); }); return; }
        if (o.op === 'dim') { X.forEach(function(x){ Z.dim(o, x, v, rows); }); return; }
        if (o.op === 'text') { X.forEach(function(x){ Z.text(T, x, o.text, rows); }); return; }
        if (o.op === 'spread') { X.forEach(function(x){ Z.spread(T, o, x, +o.value || 0, rows); }); return; }
        throw new Error('できない 直し');
      } catch (e) { ng.push((X.length ? short(X) + '：' : '') + String(e && e.message || e).replace(/^手順 \d+ が 作れない：/, '')); } });
    dels.forEach(function(x){ if (x && /[dtl]/.test(x.id[0])) try { Z.del(T, x, rows); } catch (e) { ng.push(x.nm + '：' + e.message); } });
    var fd = dels.filter(function(x){ return x && /[ef]/.test(x.id[0]); }), sd = dels.filter(function(x){ return x && x.id[0] === 's'; }).sort(function(a, b){ return b.i - a.i; }), gd = dels.filter(function(x){ return x && x.id[0] === 'g'; }).sort(function(a, b){ return b.j - a.j; });
    sd.forEach(function(s){ try { step(function(){ var L = K.view().ops; L.splice(s.i, L[s.i + 1] && L[s.i + 1].t === 'mir' && L[s.i].t !== 'sk' ? 2 : 1); }); rows.push([s.nm, '消す', '', '']); } catch (e) { ng.push(s.nm + '：' + e.message); } });
    gd.forEach(function(x){ try { step(function(){ rebase(); var V = K.view(); V[x.f][x.a].splice(x.j, 1); V.rev = (V.rev || 0) + 1; }); rows.push([x.nm, '消す', '', '']); } catch (e) { ng.push(x.nm + '：' + e.message); } });
    // 面を 消す（その 面を 作った 手順・穴を 探す）は 時間が かかる ので 順に
    return fd.reduce(function(p, f){ return p.then(function(){ if (f.id[0] === 'e') { ng.push(f.nm + '：消すのは 面・穴・手順だけ'); return; } return new Promise(function(ok){
      var I = K.info(), k = -1, bd = 2; I.shape.faces.forEach(function(x, j){ var d = dist(xyz(x.center), f.at); if (d < bd) { bd = d; k = j; } }); if (k < 0) { ng.push(f.nm + '：見つからない'); ok(); return; } st.pick = { fg:I.fg[k], n:f.n, tri:null, pt:null };
      K.delFace(function(done, msg){ GEO = null; if (done) rows.push([f.nm, '消す', '', '']); else ng.push(f.nm + '：' + (msg || '消せません')); ok(); }); }); }); }, Promise.resolve()).then(function(){ st.pick = null; return { ng:ng, rows:rows, tx:rows.some(function(r){ return r[1] === '消す' && !/図の(寸法|文字|点線|中心線|横線|縦線|円|斜め|折れ線)/.test(r[0]); }) && ctx.getDef().kakou ? '「加工」の 書き込みは 消して いません' : '' }; }); }
  function hole(o, f, v, mm, rows){
    if (f.id[0] !== 'f' || !f.flat) throw new Error('穴は 平らな 面だけ'); var it = faceNow(f), pl = it && it.ref.pl; if (!it) throw new Error('面が 見つからない'); var b = f.b, n = pl.n, sz2 = mm(o.value2, o), dep = mm(o.depth, o), circ = o.shape !== 'rect', c = [0, 1, 2].map(function(i){ return Math.abs(n[i]) > 0.5 ? f.at[i] : (b[0][i] + b[1][i]) / 2; }), P = K.plFrame(pl); if (!(v > 0) || !circ && !(sz2 > 0)) throw new Error('穴の 大きさの 数が ありません'); if (!o.thru && !(dep > 0)) throw new Error('深さの 数が ありません');
    var tx = [], pt = o.from1 === 'point' && PS.filter(function(x){ return x.id === f.id && x.p; }).pop(); if (o.from1 === 'point' && !pt) throw new Error('押した 点が ありません'); if (pt) { c = pt.p.slice(); tx.push('指した 所'); } [[o.from1, o.pos1], [o.from2, o.pos2]].forEach(function(a){ var k = a[0], q = mm(a[1], o); if (!k || k === 'center' || k === 'point') return; var A2 = AXD[k]; if (!A2 || Math.abs(n[A2[0]]) > 0.5) throw new Error('位置の 向きが 面と 合いません'); c[A2[0]] = A2[1] > 0 ? b[1][A2[0]] - q : b[0][A2[0]] + q; tx.push({ right:'右', left:'左', front:'前', back:'後ろ', up:'上', down:'下' }[k] + 'から' + r1(q)); });
    var r = [0, 1, 2].map(function(i){ return c[i] - P.o[i]; }), cu = Math.round((r[0] * P.x[0] + r[1] * P.x[1] + r[2] * P.x[2]) * 1000) / 1000, cv = Math.round((r[0] * P.y[0] + r[1] * P.y[1] + r[2] * P.y[2]) * 1000) / 1000;
    // 四角の 幅・高さ：面の 横＝幅（右・左の 面は 前後）、もう 片方＝高さ（上・下の 面は 前後）
    var wx = Math.abs(P.x[2]) < 0.5, k0 = circ ? { k:'circ', c:[cu, cv], r:v / 2 } : { k:'rect', c:[cu, cv], w:wx ? v : sz2, h:wx ? sz2 : v }, op = { t:o.add ? 'ext' : 'cut', pl:pl, sk:[k0], d:o.thru ? 'thru' : dep };
    var u = [0, 1, 2].map(function(i){ return Math.abs(P.x[i]) * (circ ? v : k0.w) / 2 + Math.abs(P.y[i]) * (circ ? v : k0.h) / 2; }); if (!o.add && [0, 1, 2].some(function(i){ return Math.abs(n[i]) < 0.5 && (c[i] + u[i] <= b[0][i] || c[i] - u[i] >= b[1][i]); })) throw new Error('穴の 場所が 面の 外です');
    step(function(){ return put(op); }); rows.push([f.nm, o.add ? '足す' : '穴', '', (circ ? 'φ' + r1(v) : r1(v) + '×' + r1(sz2)) + (o.thru ? '・貫通' : (o.add ? '・高さ' : '・深さ') + r1(dep)) + (tx.length ? '（' + tx.join('・') + '）' : '（まん中）')]); }
  function stepSet(o, s, v, rows){ if (s.id[0] !== 's') throw new Error('手順では ありません'); var L0 = K.view().ops[s.i], k0 = L0 && L0.sk && L0.sk[0], b0 = K.label(L0).join(' ');
    step(function(u){ var op = K.view().ops[s.i], k = op.sk && op.sk[0], cur, one = op.sk && op.sk.length === 1 && !op.skRef && !op.rg, z = function(a){ var r = o.mode === 'by' ? a + v : v; if (!(r > 0)) throw new Error('数が 0 以下に なります'); return r; };
      if (o.field === 'off' || o.field === 'on') { if (o.field === 'off') op.off = true; else delete op.off; }
      else if (o.field === 'r' && (op.t === 'fil' || op.t === 'cha')) op.r = z(K.ev(op.r)); else if (o.field === 'r2' && op.t === 'cha') { op.r2 = z(op.k === 'two' ? K.ev(op.r2) : K.ev(op.r)); op.k = 'two'; delete op.a; }
      else if (o.field === 'dia' && one && k.k === 'circ') k.r = z(K.ev(k.r) * 2) / 2;
      else if (o.field === 'depth' && (op.t === 'cut' || op.t === 'ext')) op.d = o.thru ? 'thru' : z(op.d === 'thru' ? 0 : K.ev(op.d));
      else if (o.field === 'depth' && op.t === 'pp') { cur = op.d === 'thru' ? 0 : K.ev(op.d); op.d = o.thru ? 'thru' : o.mode === 'by' ? cur + v : v < 0 ? v : (cur < 0 ? -1 : 1) * v; if (!op.d) throw new Error('距離が 0 に なります'); }
      else if (o.field === 'move' && one && k.c) { var a = AXD[o.dir], F = K.plFrame(op.pl); if (!a || Math.abs(F.n[a[0]]) > 0.5) throw new Error('その 向きには 動かせません'); k.c = [K.ev(k.c[0]) + F.x[a[0]] * a[1] * v, K.ev(k.c[1]) + F.y[a[0]] * a[1] * v].map(function(x){ return Math.round(x * 1000) / 1000; }); }
      else if ((o.field === 'w' || o.field === 'h') && one && k.k === 'rect') k[o.field] = z(K.ev(k[o.field])); else throw new Error('この 手順では 直せない 所');
      if (op.t === 'sk') K.skSync(K.view().ops, s.i); delete op.bad; refit(u); return s.i; });
    var n1 = K.label(K.view().ops[s.i]).join(' '); rows.push([s.nm, o.field === 'move' ? { right:'右へ', left:'左へ', front:'前へ', back:'後ろへ', up:'上へ', down:'下へ' }[o.dir] : o.field === 'off' ? '止める' : o.field === 'on' ? '使う' : '', o.field === 'move' || o.field === 'off' || o.field === 'on' ? '' : b0, o.field === 'move' ? v : o.field === 'off' || o.field === 'on' ? '' : n1]); }
  function figSet(o, g, v, rows){ if (g.id[0] !== 'g') throw new Error('図の 穴・削りでは ありません'); if (!g.free) throw new Error('この 形は 言葉では 直せません（2D の 図で 直して ください）'); var row = null, H = ctx.getM().H;
    step(function(u){ rebase(); var V = K.view(), h = V[g.f][g.a][g.j], scl = function(k){ h.pts = h.pts.map(function(q){ return [0, 1].map(function(i){ return Math.round((g.c[i] + (q[i] - g.c[i]) * k) * 1000) / 1000; }); }); }, z;
      if (o.field === 'start') { if (g.y0 == null) throw new Error('始まりの 高さが 無い 形'); var top = g.y1 >= H - 0.5, y = top ? g.y0 : g.y1, fromTop = o.from1 === 'up', a = fromTop ? H - y : y; if (!top && g.y0 > 0.5) throw new Error('途中だけの 削りは 言葉では 直せません'); z = o.mode === 'by' ? a + v : v; if (!(z >= 0 && z <= H) || fromTop && !z) throw new Error('始まりが 石の 外に なります');
        y = fromTop ? H - z : z; if (top) { if (y >= H) throw new Error('削りが 無く なります'); h.y0 = y <= 0 ? -1 : y; h.y1 = Math.max(h.y1, H + 1); } else { if (y <= 0) throw new Error('削りが 無く なります'); h.y1 = y; } row = [g.nm, (top ? '始まり' : '終わり') + (fromTop ? '（上から）' : '（下から）'), r1(a), r1(z)]; }
      else if (o.field === 'r' && g.R || o.field === 'dia' && g.dia) { z = o.mode === 'by' ? (g.R || g.dia) + v : v; if (!(z > 0)) throw new Error('数が 0 以下に なります'); scl(z / (g.R || g.dia)); row = [g.nm, g.R ? 'R' : '直径', g.R || g.dia, r1(z)]; }
      else if (o.field === 'depth' && g.dp != null) { z = o.thru ? 1e4 : o.mode === 'by' ? g.dp + v : v; if (!(z > 0)) throw new Error('深さが 0 以下に なります'); h.depth = z; row = [g.nm, '深さ', r1(g.dp), o.thru ? '貫通' : r1(z)]; }
      else if (o.field === 'move' && !g.cor) { var a2 = AXD[o.dir], ax = { top:[0, 1], front:[0, 2], side:[1, 2] }[g.f], i = a2 ? ax.indexOf(a2[0]) : -1; if (i < 0) throw new Error('その 向きには 動かせません'); h.pts = h.pts.map(function(q){ q = q.slice(); q[i] = Math.round((q[i] + a2[1] * v) * 1000) / 1000; return q; }); row = [g.nm, { right:'右へ', left:'左へ', front:'前へ', back:'後ろへ', up:'上へ', down:'下へ' }[o.dir], '', r1(v)]; }
      else throw new Error('この 形では 直せない 所');
      V.rev = (V.rev || 0) + 1; refit(u); });
    rows.push(row); }

  // 書き込みの「R30（上から 150）」の 数：削りの 前と 後を くらべて 出す（加工の 文・図の 文字）
  function marks(){ var m = ctx.getM(), H = m.H, L = figs().map(function(g){ return { S:[m.W, m.D, H], box:g.box, dia:g.dia, dp:g.dp, f:g.f, k:g.f + g.a + g.j, R:g.R, t:g.y0 != null && g.y1 >= H - 0.5 && g.y0 > 0.5 ? r1(H - g.y0) : null }; }); L.pf = { v:JSON.parse(JSON.stringify(Object.assign({}, K.view(), { ops:[] }))), S:[m.W, m.D, H] }; return L; }
  //   ＋穴・削りの 場所（mv）：2D の 寸法・引出線を ついて 行かせる ため。大きさが 変わった 分（近い 端からの mm の まま）は 図を 伸ばす 所で 動くので 引く
  //   ＋外形の 段・角（pf）：前の 外形を 今の 大きさに 伸ばした 点と くらべ、動いた 点を 出す
  function dist2(a, b){ return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function pairs(a, b){ var o = [], S = b.pf.S, BZ = ctx.getM().BZ, A = BZ.scaleViews(a.pf.v, S[0], S[1], S[2]), N = BZ.scaleViews(b.pf.v, S[0], S[1], S[2]), pf = {}, n = 0;
    ['front', 'side', 'top'].forEach(function(f){ var p = A[f] && A[f].out, q = N[f] && N[f].out; if (p && q && p.length === q.length) { pf[f] = p.map(function(x, i){ if (dist2(x, q[i]) > 0.02) n++; return [x, q[i]]; }); } }); if (n) o.push({ R0:null, R1:null, t0:null, t1:null, mv:{ prof:pf, S:S } });
    if (a.length !== b.length) return o;
    a.forEach(function(x, i){ var y = b[i], q = { R0:x.R, R1:y.R, t0:x.t, t1:y.t }, tx = x.R && y.R && x.R !== y.R || x.t != null && y.t != null && x.t !== y.t, B0 = x.box.map(function(c){ return endMove(c, x.S, y.S); });
      if (!tx) { q.t0 = q.t1 = null; } if (B0.some(function(c, w){ return dist(c, y.box[w]) > 0.15; }) || x.dp !== y.dp) q.mv = { S:y.S, f:x.f, b0:B0, b1:y.box, dia0:x.dia, dia1:y.dia, dp0:x.dp, dp1:y.dp,
        all:a.every(function(z, k){ return z.dia !== x.dia || z.dp !== x.dp || b[k].dia === y.dia && b[k].dp === y.dp; }), rest:b.filter(function(z, k){ return k !== i && a[k].box.every(function(c, w){ return dist(endMove(c, a[k].S, y.S), z.box[w]) < 0.15; }); }).map(function(z){ return z.box; }) };
      if (tx || q.mv) o.push(q); }); return o; }

  // ── Claude へ ──
  function prompt(text){ var g = geo(), m = ctx.getM(), p3 = function(q){ return q.map(r1).join(','); }, d = ctx.getDef();
    var pts = ptIn([text].concat(Q.map(function(x){ return x.q; })).join(' ')).filter(function(o){ return byId(o.id); });
    return '石材の部材を作る 3D の CAD です。設計者の言葉を、アプリが行う直しの列（ops）に変えてください。形の計算はアプリがします。\n\n# いまの部材（単位 mm）\n' + (d.name || '') + '　幅 ' + r1(m.W) + ' × 奥行 ' + r1(m.D) + ' × 高さ ' + r1(m.H) + ([0, 1, 2].some(function(i){ return Math.abs(g.B[1][i] - g.B[0][i] - [m.W, m.D, m.H][i]) > 0.3; }) ? '（手順で出した面などを入れた外の大きさは ' + [0, 1, 2].map(function(i){ return r1(g.B[1][i] - g.B[0][i]); }).join('×') + '。言われた大きさが外の大きさのことなら、その差を引いて size に書く）' : '') + '\n座標：x は左右（まん中 0・右が＋）、y は前後（正面 0・奥が＋）、z は上下（底 0・上が＋）。\n' + (d.kakou ? '加工の書き込み：' + d.kakou + '\n' : '') +
      '\n面（id | 名前 | 平らか | まん中 x,y,z | 範囲 最小〜最大）\n' + g.F.map(function(f){ return [f.id, f.nm, f.flat ? '平ら' : '曲面', p3(f.at), p3(f.b[0]) + '〜' + p3(f.b[1])].join(' | '); }).join('\n') +
      '\n\n辺（id | 名前 | 向き | 長さ | 端〜端）\n' + g.E.map(function(e){ return [e.id, e.nm, e.dir, r1(e.len), p3(e.P[0]) + '〜' + p3(e.P[4])].join(' | '); }).join('\n') +
      '\n\n図からできた穴・削り（id | 名前 | 範囲 最小〜最大 | 深さ | 始まりの高さ）\n' + (g.G.map(function(x){ return [x.id, x.nm, p3(x.box[0]) + '〜' + p3(x.box[1]), x.dp != null ? r1(x.dp) : '', x.y0 != null ? '下から ' + r1(x.y0) + '・上から ' + r1(m.H - x.y0) + (x.y1 < m.H - 0.5 ? '（終わり 下から ' + r1(x.y1) + '）' : '') : ''].join(' | '); }).join('\n') || 'なし') +
      '\n\n3D の手順（id | 中身 | 状態）\n' + (g.S.map(function(s){ return [s.id, '手順 ' + (s.i + 2) + ' ' + s.tx, s.op.off ? '止めている' : s.op.bad ? '作れない' : ''].join(' | '); }).join('\n') || 'なし') +
      Z.prompt(pts) +
      (pts.length ? '\n\n設計者が画面で指した所（言葉の中のこの名前は、この id のこと。片方だけ指していれば、その 1 か所だけを直す）\n' + pts.map(function(o){ return '「' + o.nm + '」＝' + o.id + (o.p ? '（押した点 ' + p3(o.p) + '）' : ''); }).join('\n') : '') +
      '\n\n# ops の書き方（使わない欄は空文字・空の列・0・false）\n' +
      '- size：部材の大きさ。dir＝w（幅）/d（奥行）/h（高さ）、mode＝to（その寸法に）/by（いまから増やす。減らすときは負の数）、value。「長くして」は長い方の寸法。\n' +
      '- r：角に R を付ける。ids＝辺の id（いくつでも）、value＝R。\n- cha：面取り。ids＝辺の id、value＝大きさ（C5 なら 5）。縦横が違う面取りだけ value2 にもう 1 つの大きさ。\n' +
      '- push：平らな面を押し引きする（面のその所だけ形が変わる）。ids＝面の id、value＝外へ出すなら＋・中へ引っ込めるなら−。部材全体の大きさを変えたい言葉なら push でなく size。\n' +
      '- hole：平らな面に穴・四角を掘る。ids＝面の id、shape＝circ/rect、value＝直径か幅、value2＝四角のもう 1 つの寸法、depth＝深さ（貫通なら thru を true）。add を true にすると、掘る代わりにその形を depth の高さだけ足す。位置は from1・pos1 と from2・pos2：その面の left/right/front/back/up/down の端から穴の中心までの寸法。言われていない向きは center。「画面で指した所」にその面の押した点があって、場所の言葉がなければ、from1 を point にする（アプリがその点に掘る）。同じ穴を何個も掘るときは op を穴の数だけ書く。四角の value は横（左右、右と左の面では前後）、value2 はもう片方。\n' +
      '- fig：図からできた穴・削りを直す。ids＝g の id、field＝start（削りが始まる高さ。from1 を up にすると上から、down にすると下からの数）/r（R の大きさ）/dia（穴の直径）/depth（深さ）/move（dir へ value だけ動かす）、mode＝to/by。\n' +
      '- step：3D の手順を直す。ids＝s の id、field＝r（R・面取り）/r2（面取りのもう 1 つの大きさ）/dia（円の直径）/w・h（四角）/depth（深さ・押し引きの距離）/move（dir へ value）/off（止める）/on（また使う）、mode＝to/by。\n' +
      '- del：消す。ids＝g か s か f の id。穴や R を消すときは、g か s にあればそれを、なければその面（f）を書く。\n' +
      (Z.has() ? Z.RULE : '') +
      '- すでにある R・穴の大きさを変える頼みは、新しく付けずに fig か step で直す。\n- unit は、言葉が寸・分なら sun（3寸＝3、5分＝0.5）、それ以外は mm。言葉の数字をそのまま入れ、自分で換算しない。\n- 「前」は正面側（y＝0）、「奥・後ろ」は背面側。頼まれた直しだけを書く。\n' +
      '- どこか・数字のどれかがはっきりしないときは、推測で直さず ops を空にして、say に短い日本語 1 文で聞く。候補があれば pick に並べる（6 個まで。1 か所ずつ、全部まとめては最後）。label はそのまま答えになる短い言葉、ids はその候補の id、num は選んだあと数字もまだ要るなら true。候補を並べられない質問は pick を空にする。画面で指した所や、ここまでのやりとりから決まるなら聞かない。id は設計者に見えないので、say と label には名前だけ書く。\n' +
      '- この書き方でできないこと（文字を彫る・自由な曲線など）は say にできないと書き、画面の［✎ スケッチ］や 2D の図で直すよう伝える。貼った画像（カタログ・図面・写真）から部材や金具を一から作る頼みは、ここではできない。ops を空にして、say に「部材マスターの［＋ 新しい 部材の 登録］→［📎 資料から 作る（AI）］で作れます」と書く。聞くこともできないこともなければ say は空。\n' +
      (LG.past().length ? '\n# この前に頼まれて、もう直してあること（「もっと」「さっきの」などはこれのこと）\n' + LG.past().map(function(s){ return '- ' + s; }).join('\n') + '\n' : '') + (Q.length ? '\n# ここまでのやりとり（まだ直していない。次の言葉はこの続き）\n' + Q.map(function(x){ return '設計者：' + x.q + '\nあなた：' + x.a; }).join('\n') + '\n' : '') + '\n# 設計者の言葉\n' + text; }
  function schema(){ var s = { type:'string' }, n = { type:'number' }, b = { type:'boolean' }, a = { type:'array', items:s }, e = function(L){ return { type:'string', 'enum':L }; }, D = ['left', 'right', 'front', 'back', 'up', 'down'];
    var op = { op:e(['size', 'r', 'cha', 'push', 'hole', 'fig', 'step', 'del', 'dim', 'spread', 'text', 'redraw']), ids:a, field:e(['start', 'r', 'r2', 'dia', 'w', 'h', 'depth', 'move', 'off', 'on', 'a', 'b', '']), text:s, dir:e(['w', 'd', 'h'].concat(D, '')), mode:e(['to', 'by']), value:n, value2:n, shape:e(['circ', 'rect', '']), depth:n, thru:b, add:b, from1:e(D.concat('center', 'point', '')), pos1:n, from2:e(D.concat('center', '')), pos2:n, unit:e(['mm', 'sun']) };
    var ob = function(p){ return { type:'object', additionalProperties:false, required:Object.keys(p), properties:p }; }; return ob({ ops:{ type:'array', items:ob(op) }, pick:{ type:'array', items:ob({ label:s, ids:a, num:b }) }, say:s }); }
  function ask(text, sig){ var key = ''; try { key = String(localStorage.getItem('ai_apikey_claude') || '').trim(); } catch (e) {}
    if (!key) return Promise.reject(new Error('この 端末に Claude の API キーが ありません。業務アプリの 設定 →「☁️ Claude（撤去・設計だけで使う）」で 入れて ください'));
    return fetch('https://api.anthropic.com/v1/messages', { method:'POST', signal:sig, headers:{ 'Content-Type':'application/json', 'x-api-key':key, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true' },
      body:JSON.stringify({ model:MODEL, max_tokens:16000, output_config:{ effort:IM.n() ? 'medium' : 'low', format:{ type:'json_schema', schema:schema() } }, messages:[{ role:'user', content:IM.content(prompt(text)) }] }) })
    .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){
      if (!r.ok) throw new Error(r.status === 401 ? 'Claude の API キーが 正しく ありません' : r.status === 429 || r.status === 529 ? 'Claude が 混んで います。少し 待って もう 一度 押して ください' : 'Claude に つながりません（' + r.status + (j && j.error ? '：' + String(j.error.message).slice(0, 120) : '') + '）');
      var t = j && (j.content || []).filter(function(c){ return c.type === 'text'; }).map(function(c){ return c.text; }).join('');
      if (!j || j.stop_reason !== 'end_turn' || !t) throw new Error(j && j.stop_reason === 'refusal' ? 'Claude が この 言葉には 答えませんでした' : 'Claude の 答えが 最後まで 届きませんでした。もう 一度 押して ください'); return JSON.parse(t); }); }); }

  // ── 試す・決める・やめる ──
  // 変わった 面（橙）：前に 同じ 平面・同じ 曲面が 無かった 面だけ（隣の 面は ふちが 削れても 塗らない）
  function sigs(){ var g = geo(); return g ? g.FA.map(function(f){ return { t:f.flat, c:f.at, n:f.n, d:f.at[0] * f.n[0] + f.at[1] * f.n[1] + f.at[2] * f.n[2] }; }) : []; }
  function same(a, b){ return a.t === b.t && (a.t ? a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] > 0.9999 && Math.abs(a.d - b.d) < 0.1 : dist(a.c, b.c) < 0.3); }
  function tryOps(list){ var fresh = !T, g = geo(); if (fresh) T = { def:ctx.getDef(), base:K.snapU(), rows:[], sig:sigs(), box:g.B, mk:marks() }; if (fresh) Z.hold(1); busy = true; var mk = marks();
    return run(list).then(function(r){ var ps = pairs(mk, marks()), d = ctx.getDef(); if (ps.length && d.kakou) d.kakou = K.swap(d.kakou, ps); GEO = null; st.at = null; PS = []; busy = false;
      if (r.rows.length) { T.rows = T.rows.concat(r.rows); } if (!T.rows.length) { K.restU(T.base, 1); T = null; Z.hold(0); } else { var S = sigs(), ch = []; S.forEach(function(s, k){ if (!T.sig.some(function(o){ return same(s, o); })) ch.push(k); }); T.ch = T.rows.some(function(x){ return x[0] === '部材'; }) ? [] : ch; }
      ctx.refreshM(); K.build(); K.panel(); r.ng.tx = r.tx; return r.ng; }, function(e){ busy = false; Z.patch(T.pt, -1); K.restU(T.base, 1); T = null; Z.hold(0); GEO = null; K.build(); K.panel(); throw e; }); }
  function yes(quiet){ if (!T) return; var t = T; HL = t.ch; clearTimeout(HT); HT = setTimeout(function(){ HL = null; K.drawSel(); }, 8000); T = null; Q = []; O = null; Z.hold(0);
    if (t.re) { (t.pt = t.pt || []).push({ k:'hide', a:JSON.stringify(D.info && D.info.hideLn || []), b:'[]' }); if (D.info) delete D.info.hideLn; if (ctx.redraw3) ctx.redraw3(); } if (t.pt && t.pt.length) { t.base.pt = t.pt; changed(); } st.undo.push(t.base); st.redo = []; GEO = null; K.texts(pairs(t.mk, marks())); ctx.onChange(); K.drawSel(); K.panel(); show(); if (!quiet) ctx.prompt('✓ 直しました（［元に戻す］か Ctrl+Z で 戻す）。保存は［💾 マスター部材に 保存］'); }
  function no(){ if (!T) return; var t = T; T = null; Z.hold(0); if (typeof D !== 'undefined') Z.patch(t.pt, -1); Q = []; O = null; GEO = null; if (t.def === ctx.getDef()) K.restU(t.base, 1); K.build(); K.panel(); show(); }
  function talkEnd(){ Q = []; O = null; K.drawSel(); show(); }
  // やりとりの 記録（kotoba-log.js）：直しは 戻す 分（st.undo の u.kid）と つなぐ。Ctrl+Z で 戻しても 印が 変わる
  function sizeOf(b){ return [0, 1, 2].map(function(i){ return r1(b[1][i] - b[0][i]); }).join('×'); }
  function above(x){ var n = -1; st.undo.forEach(function(u, i){ if (u.kid === x.id) n = st.undo.length - 1 - i; }); return n; }
  function sync(){ var d = ctx.getDef() || {}; if (LG.open(d.id || d.name || '') && IM) IM.clear(); st.undo.forEach(function(u){ if (u.kid) LG.mark(LG.get(u.kid), 'ok'); }); st.redo.forEach(function(u){ if (u.kid) LG.mark(LG.get(u.kid), 'back'); }); }
  function btn(x){ if (A || busy) return ''; var n = above(x), t = st.redo[st.redo.length - 1]; if (x.s === 'ok' && n >= 0) return '<button data-klb="' + x.id + '">↶ 元に戻す' + (n ? '（あとの 直し ' + n + ' 回も）' : '') + '</button>'; return x.s === 'back' && t && t.kid === x.id ? '<button data-klr="' + x.id + '">↷ もう一度 直す</button>' : ''; }
  function show(){ sync(); var o = $('kbOut'), h = LG.html(btn), tp = o.scrollTop;
    if (A || busy) h += '<div class="klg"' + (h ? ' style="margin-top:6px"' : '') + '><div class="klu"><span>' + esc(A && A.q || '') + '</span></div></div>';
    if (Q.length && !A) h += '<div class="k" style="margin-top:8px">' + (O && O.pick || []).map(function(p, i){ return '<button data-k="' + i + '"' + (p.col ? ' style="border-color:' + p.col + '"' : '') + '>' + (p.col ? '<i style="background:' + p.col + '"></i>' : '') + esc(p.label) + '</button>'; }).join('') + '<button data-x="1" class="x">やめる</button></div>';
    if (O && O.m) h += '<div class="m' + (O.e ? ' e' : '') + '">' + esc(O.m) + '</div>';
    if (o.__h !== h) { o.__h = h; PH = -1; o.innerHTML = h; o.scrollTop = tp; if (KW && KW.on()) LG.end(o); } $('kbLog').textContent = LG.label(); $('kbLog').style.display = LG.list().length ? '' : 'none'; $('kbIn').placeholder = PT ? (Z.has() ? '3D の 面や 辺・2D の 寸法や 線を 押す' : '3D の 面や 辺を 押す → 名前が 入る') : Q.length ? '答える（例：前だけ）' : '例：上の前の辺に R10 を付けて'; }
  function say(m, e){ O = m ? { m:m, e:e } : null; K.drawSel(); show(); }
  function go(){ if (A) { A.abort(); return; } var i = $('kbIn'), t = i.value.trim() || (IM.n() ? 'この 画像の とおりに 直して' : ''); if (!t) { i.focus(); return; } if (busy) return; ptSet(false); if (st.cmd) K.end();
    if (!geo()) { say('3D の 形が できて から 試して ください', 1); return; }
    var c = A = new AbortController(), b = $('kbGo'), s0 = Date.now(), late = 0, def = ctx.getDef(), tick = function(){ b.textContent = '止める ' + Math.round((Date.now() - s0) / 1000); }, iv = setInterval(tick, 1000), to = setTimeout(function(){ late = 1; c.abort(); }, IM.n() ? 180000 : 90000); c.q = t; var wt = IM.n() ? 180 : 90; LG.all(false); tick(); i.disabled = true; var o0 = O && O.pick ? O : null, p0 = JSON.stringify(K.view()); say('考えて います…');
    IM.ready().then(function(){ return ask(t, c.signal); }).then(function(a){ if (ctx.getDef() !== def || JSON.stringify(K.view()) !== p0) { Q = []; say('途中で 形が 変わった ので やめました', 1); return; }
      var s = String(a.say || '').trim();
      if (a.ops && a.ops.length) { Q = []; return new Promise(function(ok){ say('形を 作って います…'); setTimeout(ok, 30); }).then(function(){ return tryOps(a.ops); }).then(function(ng){
        // 直せた 所が あれば すぐ 決める（ダメなら［元に戻す］）
        var m = ng.map(function(x){ return '✕ ' + x; }).concat(s ? [s] : [], ng.tx ? [ng.tx] : []).join('　'), t0 = T, g1 = geo(), rows = t0 ? t0.rows.slice() : []; if (t0 && sizeOf(g1.B) !== sizeOf(t0.box)) rows.push(['外の 大きさ', '', sizeOf(t0.box), sizeOf(g1.B)]);
        var e = LG.add(IM.ent({ q:t, a:m, r:rows, s:t0 ? 'ok' : '', e:t0 ? 0 : 1 })); O = null; if (t0) { IM.clear(); t0.base.kid = e.id; inSet(''); yes(); } }); }
      if (s) { Q.push({ q:t, a:s }); LG.add(IM.ent({ q:t, a:s })); inSet(''); var n = 0; var pk = (a.pick || []).map(function(p){ var ids = (p.ids || []).filter(byId); return { label:String(p.label || '').trim(), ids:ids, num:!!p.num, col:ids.length && n < COL.length ? COL[n++] : '' }; }).filter(function(p){ return p.label; }).slice(0, 7); O = pk.length ? { pick:pk } : null; K.drawSel(); show(); }
      else say('直す 所が 分かりませんでした。どこを 何 mm か 書いて ください', 1);
    }).catch(function(e){ if (o0) O = o0; if (e && e.name === 'AbortError') { say(late ? wt + ' 秒 待ちましたが 答えが ありません' : ''); if (o0) { O = o0; K.drawSel(); } } else { say(String(e && e.message || e), 1); if (o0) O = Object.assign({}, o0, O); } })
    .then(function(){ clearInterval(iv); clearTimeout(to); A = null; i.disabled = false; b.textContent = '直す'; show(); LG.end($('kbOut')); i.focus(); }); }
  function goBack(id){ var n = above(LG.get(id) || {}); if (n < 0 || busy || A) return; talkEnd(); K.undo(n + 1); }

  el.addEventListener('click', function(e){ var b = e.target.closest('button'); if (!b) return; if (b.id === 'kbGo') go(); else if (b.dataset.klb) goBack(b.dataset.klb); else if (b.dataset.klr) { if (!A && !busy) K.redo(); } else if (b.id === 'kbLog') { LG.all(!LG.all()); show(); LG.end($('kbOut')); } else if (b.id === 'kbPt') ptSet(!PT);
    else if (b.id === 'kbFold' || b.id === 'kbOpen') { var f = b.id === 'kbFold'; if (f && A) { ctx.prompt('いま 直して います。少し 待って ください'); return; } ptSet(false); el.classList.toggle('fold', f); try { localStorage.setItem('zumen.kb.fold', f ? '1' : ''); } catch (er) {} place(); K.drawSel(); }
    else if (b.dataset.x) talkEnd(); else if (b.dataset.k && !A) { var p = O.pick[+b.dataset.k], i = $('kbIn'); inSet(p.label + (p.num ? ' ' : '')); p.ids.length === 1 && (PS = PS.filter(function(x){ return x.nm !== p.label; }).concat({ nm:p.label, id:p.ids[0], p:null })); if (p.num) i.focus(); else go(); } });
  el.addEventListener('click', function(e){ var q = e.target.closest('[data-klq]'), x = q && LG.get(q.dataset.klq); if (x && !A) { inSet(x.q); $('kbIn').focus(); } });
  $('kbIn').addEventListener('keydown', function(e){ e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!A) go(); } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && /^z$/i.test(e.key) && !e.target.value) { e.preventDefault(); if (!A && !busy) K.undo(); } }); $('kbIn').addEventListener('input', function(){ if (PS.length) K.drawSel(); });
  window.addEventListener('keydown', function(e){ if (e.key === 'Escape' && PT) { e.stopImmediatePropagation(); e.preventDefault(); ptSet(false); } }, true);
  // 試しの 間は 保存・2D などの ボタンを 止める（決めて いない 形を 保存しない）
  document.addEventListener('click', function(e){ if (!T && !busy || !document.body.classList.contains('d3') || !e.target.closest) return; var b = e.target.closest('button,#d3sw span,.tool:not(.t3)'); if (!b || b.closest('#kb') || b.closest('#pn3d') || b.classList.contains('e3eye')) return; e.preventDefault(); e.stopImmediatePropagation(); ctx.prompt('🤖 いま 直して います。少し 待って ください'); }, true);
  // つまみで 動かす（場所は この 端末に 覚える・ダブルクリックで 元へ）
  var pos = null; try { pos = JSON.parse(localStorage.getItem('zumen.kb.pos') || 'null'); el.classList.toggle('fold', localStorage.getItem('zumen.kb.fold') === '1'); } catch (e) {}
  function place(){ if (KW && KW.on()) return; el.classList.toggle('nar', ctx.box.clientWidth > 0 && ctx.box.clientWidth < 500); if (!pos || el.classList.contains('fold')) { el.style.left = el.style.bottom = el.style.transform = ''; return; } var B = ctx.box.getBoundingClientRect(); el.style.transform = 'none'; el.style.left = Math.max(4, Math.min(pos[0] * B.width, B.width - el.offsetWidth - 4)) + 'px'; el.style.bottom = Math.max(4, Math.min(pos[1] * B.height, B.height - el.offsetHeight - 4)) + 'px'; }
  [$('kbMv'), el.querySelector('.r b')].forEach(function(h){ h.addEventListener('pointerdown', function(e){ if (KW && KW.on()) return; var B = ctx.box.getBoundingClientRect(), r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = r.bottom - e.clientY; h.setPointerCapture(e.pointerId); e.preventDefault();
      var mv = function(q){ pos = [(q.clientX - dx - B.left) / B.width, (B.bottom - q.clientY - dy) / B.height]; place(); }, up = function(){ h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); try { localStorage.setItem('zumen.kb.pos', JSON.stringify(pos)); } catch (er) {} }; h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); });
    h.addEventListener('dblclick', function(){ pos = null; place(); try { localStorage.removeItem('zumen.kb.pos'); } catch (er) {} }); });
  if (window.ResizeObserver) new ResizeObserver(function(){ place(); }).observe(ctx.box);
  if (window.ResizeObserver) new ResizeObserver(function(){ if (pos) place(); }).observe(el);
  [['pointerover', 1], ['pointerleave', 0], ['focusin', 1], ['focusout', 0]].forEach(function(v){ $('kbOut').addEventListener(v[0], function(e){ var b = v[1] && e.target.closest('[data-k]'); hov1(b ? +b.dataset.k : -1); }); });
  show(); place();
  IM = window.KotobaLog.pics({ el:el, input:$('kbIn'), off:function(){ return !!A; }, change:function(){ place(); }, fail:function(t){ ctx.prompt(t); } });
  KW = window.KotobaLog.dock({ el:el, key:'#kb', btn:$('kbWin'), name:function(){ return '加工図面　' + ((ctx.getDef() || {}).name || ''); }, shown:function(){ return document.body.classList.contains('d3') && ctx.box.offsetWidth > 0; }, esc:function(){ if (PT) ptSet(false); }, fail:function(t){ ctx.prompt(t); },
    moved:function(on){ IM.dock(); LG.wide(on); if (on) el.classList.remove('fold', 'nar'); $('kbOut').__h = null; show(); fit(); place(); LG.end($('kbOut')); } });
  return { draw:draw, show:show, stale:function(){ GEO = null; HL = null; if (!busy) PS = []; }, busy:function(){ return busy; }, on:function(){ return !!T; }, marks:marks, pairs:pairs, no:no, over:over, patch:Z.patch, open:function(){ el.classList.remove('fold'); try { localStorage.setItem('zumen.kb.fold', ''); } catch (e) {} place(); show(); $('kbIn').focus(); },
    // 手で 直し始めた：試しは 決めた ことに する（Ctrl+Z で 1 回で 戻る）
    settle:function(){ if (T && !busy) yes(1); if (Q.length && !busy) talkEnd(); }, drop:function(){ if (A) A.abort(); ptSet(false); if (T) no(); Q = []; O = null; PS = []; GEO = null; HL = null; show(); },
    click:function(e){ if (!PT) return false; ptAdd(ptOf(e)); return true; }, dbg:{ geo:geo, prompt:prompt, tryOps:tryOps, Z:Z } };
}
