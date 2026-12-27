/* 枠アプリが 業務アプリの 各ページに はじめに 入れる 小さな しくみ。
   ここに 書いた ページの［印刷］だけ 枠が 受け取る。ほかの ページは 今までどおり（Windows の 印刷の 窓）。 */
(function () {
  if (window.top !== window || !window.chrome || !chrome.webview) return;
  var KIND = { 'envelope.html': 'futo' };
  var kind = KIND[location.pathname.split('/').pop()];
  if (!kind) return;
  window.print = function () { chrome.webview.postMessage({ t: 'print', kind: kind }); };
})();
