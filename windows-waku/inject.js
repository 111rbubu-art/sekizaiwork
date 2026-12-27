/* 枠アプリが 業務アプリの 各ページに はじめに 入れる 小さな しくみ。
   window.open で 開いた 窓の 1 回目は「はじめに 入れる」が 効かない ので、枠が 読み終わりにも もう 一度 入れる（2 回 入っても よい 作り）。
   ここに 書いた ページの［印刷］だけ 枠が 受け取る。ほかの ページは 今までどおり（Windows の 印刷の 窓）。 */
(function () {
  if (window.top !== window || !window.chrome || !chrome.webview) return;
  /* 枠への 知らせ。別ウィンドウの 1 回目の ページでは chrome.webview の 知らせが 枠に 届かない ので、枠が 作った 口（__wakuSend）を 先に 使う */
  var send = function (m) { if (window.__wakuSend) window.__wakuSend(JSON.stringify(m)); else chrome.webview.postMessage(m); };
  var page = location.pathname.split('/').pop();
  /* PDF：Windows から 渡された ファイルを、アプリとして 入れた ときと 同じ 口（launchQueue）で ページに 渡す */
  if (page === 'pdfview.html') {
    if (window.__wakuPdf) return; window.__wakuPdf = true;
    var use = null, got = null;
    var give = function () { if (use && got) { var g = got; got = null; use({ files: [g] }); } };
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: function (f) { use = f; give(); } } });
    chrome.webview.addEventListener('message', function (e) {
      if (!e.data || e.data.t !== 'pdf' || !e.additionalObjects || !e.additionalObjects[0]) return;
      got = e.additionalObjects[0]; give();
    });
    return;
  }
  if (page === 'chokoku-genko.html') { if (!window.__wakuPlot) plotter(); return; }
  var KIND = { 'envelope.html': 'futo' };
  var kind = KIND[page];
  if (!kind || window.__wakuPrint) return;
  window.__wakuPrint = true;
  window.print = function () { send({ t: 'print', kind: kind }); };

  /* 彫刻原稿の ① 赤・② 黒・試し切り：画面の SVG を 線の まま（mm の 数字に して）枠へ 渡す。
     読めない 線が 1 本でも あれば、欠けた まま 送らず 今までの 印刷の 窓に する */
  function plotter() {
    var org = window.print.bind(window);
    window.print = function () {
      var m;
      try { m = window.__wakuPlot(); }
      catch (e) { console.warn('枠へ 渡せない ので ふつうの 印刷に します: ' + e.message); org(); return; }
      send(m);
    };
    window.__wakuPlot = function () {
      var sv = document.querySelector('#stage svg'), mode = window.printMode;
      if (!sv) throw new Error('絵が 無い');
      /* printMode なしは 試し切り（黒＝カッターで 出す）。画面用の 絵（行間の 印つき）は 送らない */
      if (!mode && sv.querySelector('.pitdim')) throw new Error('画面用の 絵');
      if (mode && mode !== 'red' && mode !== 'blk') throw new Error('知らない 出し方 ' + mode);
      var vb = sv.viewBox.baseVal, inv = sv.getScreenCTM().inverse(), out = [];
      [].forEach.call(sv.querySelectorAll('*'), function (el) {
        var n = el.tagName.toLowerCase();
        if (n === 'g') return;
        var a = function (k) { return +el.getAttribute(k) || 0; }, d;
        if (n === 'path') d = el.getAttribute('d') || '';
        else if (n === 'line') d = 'M' + a('x1') + ' ' + a('y1') + 'L' + a('x2') + ' ' + a('y2');
        else if (n === 'polyline' || n === 'polygon') d = 'M' + el.getAttribute('points') + (n === 'polygon' ? 'Z' : '');
        else throw new Error('知らない 形 ' + n);
        if (!d.trim()) return;
        var st = getComputedStyle(el);
        if (st.fill !== 'none' && n !== 'line') throw new Error('塗りの ある 形');
        if (st.stroke === 'none') return;
        var x = inv.multiply(el.getScreenCTM());
        out.push(flat(d, function (px, py) {
          return ' ' + (x.a * px + x.c * py + x.e - vb.x).toFixed(4) + ' ' + (x.b * px + x.d * py + x.f - vb.y).toFixed(4);
        }));
      });
      if (!out.length) throw new Error('線が 無い');
      return { t: 'plot', kind: mode || 'test', w: vb.width, h: vb.height, d: out.join(' ') };
    };
    /* path の d を M・L・C・Z だけ（紙の 上の mm）に そろえる */
    function flat(d, pt) {
      var t = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
      if (d.replace(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g, '').replace(/[\s,]/g, '')) throw new Error('読めない 線');
      var i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, qx, qy, kx, ky, o = [];
      var N = function () { var v = i < t.length && !/^[A-Za-z]/.test(t[i]) ? +t[i++] : NaN; if (isNaN(v)) throw new Error('線の 数字が 足りない'); return v; };
      var cub = function (a, b, e, f, g, h) { o.push('C' + pt(a, b) + pt(e, f) + pt(g, h)); x = g; y = h; };
      while (i < t.length) {
        if (/^[A-Za-z]/.test(t[i])) c = t[i++];
        else if (!c || /[zZ]/.test(c)) throw new Error('読めない 線');
        var r = c === c.toLowerCase(), X = r ? x : 0, Y = r ? y : 0, C = c.toUpperCase(), a, b, e, f, g, h, p = C;
        if (C === 'M') { x = X + N(); y = Y + N(); sx = x; sy = y; o.push('M' + pt(x, y)); c = r ? 'l' : 'L'; }
        else if (C === 'L') { x = X + N(); y = Y + N(); o.push('L' + pt(x, y)); }
        else if (C === 'H') { x = X + N(); o.push('L' + pt(x, y)); }
        else if (C === 'V') { y = Y + N(); o.push('L' + pt(x, y)); }
        else if (C === 'Z') { o.push('Z'); x = sx; y = sy; }
        else if (C === 'C' || C === 'S') {
          if (C === 'C') { a = X + N(); b = Y + N(); } else { a = last === 'C' ? 2 * x - kx : x; b = last === 'C' ? 2 * y - ky : y; }
          e = X + N(); f = Y + N(); g = X + N(); h = Y + N(); kx = e; ky = f; cub(a, b, e, f, g, h); p = 'C';
        }
        else if (C === 'Q' || C === 'T') {
          if (C === 'Q') { a = X + N(); b = Y + N(); } else { a = last === 'Q' ? 2 * x - qx : x; b = last === 'Q' ? 2 * y - qy : y; }
          g = X + N(); h = Y + N(); qx = a; qy = b;
          cub(x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, g + (a - g) * 2 / 3, h + (b - h) * 2 / 3, g, h); p = 'Q';
        }
        else throw new Error('知らない 線 ' + c);
        var last = p;
      }
      return o.join(' ');
    }
  }
})();
