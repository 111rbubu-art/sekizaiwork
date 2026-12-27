/* 枠アプリが 業務アプリの 各ページに はじめに 入れる 小さな しくみ。
   ここに 書いた ページの［印刷］だけ 枠が 受け取る。ほかの ページは 今までどおり（Windows の 印刷の 窓）。 */
(function () {
  if (window.top !== window || !window.chrome || !chrome.webview) return;
  var page = location.pathname.split('/').pop();
  /* PDF：Windows から 渡された ファイルを、アプリとして 入れた ときと 同じ 口（launchQueue）で ページに 渡す */
  if (page === 'pdfview.html') {
    var use = null, got = null;
    var give = function () { if (use && got) { var g = got; got = null; use({ files: [g] }); } };
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: function (f) { use = f; give(); } } });
    chrome.webview.addEventListener('message', function (e) {
      if (!e.data || e.data.t !== 'pdf' || !e.additionalObjects || !e.additionalObjects[0]) return;
      got = e.additionalObjects[0]; give();
    });
    return;
  }
  var KIND = { 'envelope.html': 'futo' };
  var kind = KIND[page];
  if (!kind) return;
  window.print = function () { chrome.webview.postMessage({ t: 'print', kind: kind }); };
})();
