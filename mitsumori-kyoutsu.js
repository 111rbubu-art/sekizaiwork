/* 見積の 共通の 単価・設定（v1 2026-12-15。業務アプリ v1.9.722・墓新規 shinki v1.4・撤去 tekkyo v4.6）
   本人「見積もりが、撤去や新規、彫刻変更と多々あり、単価計算の設定などもまとめて調整できるようにしたい」。
   墓新規・撤去・彫刻変更で 同じ 値を 1 か所に：軽油・燃費・ダンプ容量・積み込み係数・彫刻の 原価（白／黒）。
   人件費（据え付け 35,000／撤去 25,000）・利益・端数は 種類ごとの まま（本人 決定）。
   ダンプは 本当の 容量 1.7 m3 ÷ 積み込み係数（残土 1.5＝膨らむ・石とコンクリ 1.4＝すき間。1.7÷1.4≒1.2）（本人 決定）。
   置き場所は SP /業務アプリ/mitsumori_kyoutsu.json（中身 {v, savedAt, common}）。
   SP に つなぐ 関数（downloadJsonFromFolderPassFromTekkyo ほか）は 業務アプリの もの：
   業務アプリの 中では window、別窓では opener、設定画面の 中（iframe）では parent。 */
var MK = (function () {
  var DIR = '/業務アプリ', FILE = 'mitsumori_kyoutsu.json', LS = 'mitsumori_kyoutsu';
  /* [キー, 名前, 単位, 初期値] */
  var BASIC = [
    ['keiyu',  '軽油',                         '円/ℓ', 158],
    ['nenpi',  'トラックの 燃費',              'km/ℓ', 5],
    ['dump',   '3tダンプ 容量（本当の 容量）', 'm3',   1.7],
    ['kZando', '積み込み係数 残土（膨らむ）',  '倍',   1.5],
    ['kIshi',  '積み込み係数 石・コンクリ（すき間）', '倍', 1.4]
  ];
  /* 彫刻の 原価 [キー, 名前, 単位, 白, 黒, 区切り, 墓新規の 行（原価計算 D/E の 行。無ければ 彫刻変更だけ）] */
  var CHO = [
    ['komoji',    '小文字',                 '字',  210,   250,  '文字', 68],
    ['kaimyo',    '戒名',                   '行', 12500, 12500, '文字', 0],
    ['sesyu',     '施主名・建立日',         '面',  4200,  4200, '文字', 0],
    ['shomen',    '正面文字',               '式', 29000, 56300, '文字', 69],
    ['sarai',     '正面 サライ処理',        '式', 12500, 30500, '文字', 70],
    ['boshiGaku', '墓誌 額',                '式',  8200, 11500, '文字', 80],
    ['koro',      '香炉（笠なし）',         '式',  2200,  2200, '文字', 71],
    ['koroKasa',  '香炉（笠有・経机など）', '式',  4000,  4000, '文字', 72],
    ['kamei1',    '上台 家名（通常彫り） 1名分', '式', 17800, 25500, '家名', 76],
    ['kamei2',    '上台 家名（通常彫り） 2名分', '式', 35600, 51000, '家名', 0],
    ['kamei3',    '上台 家名（通常彫り） 3名分', '式', 53400, 76500, '家名', 0],
    ['kameiU1',   '上台 家名（浮彫） 1名分',     '式', 13600, 17500, '家名', 78],
    ['kameiU2',   '上台 家名（浮彫） 2名分',     '式', 27200, 35000, '家名', 0],
    ['kameiU3',   '上台 家名（浮彫） 3名分',     '式', 40800, 52500, '家名', 0],
    ['saraiU',    '上台 サライ処理',             '式',  8300, 12000, '家名', 77],
    ['kameiH1',   '花立 家名（通常彫り）',       '式', 14000, 16000, '家名', 74],
    ['kameiUH1',  '花立 家名（浮彫）',           '式', 13600, 17500, '家名', 0],
    ['kamon1',    '上台 家紋 1個分',             '式', 10500, 13500, '家紋', 79],
    ['kamon2',    '上台 家紋 2個分',             '式', 21000, 27000, '家紋', 0],
    ['kamon3',    '上台 家紋 3個分',             '式', 31500, 40500, '家紋', 0],
    ['kamonM1',   '水鉢・切出水鉢 家紋 1個分',   '式',  8000, 11500, '家紋', 75],
    ['kamonM2',   '水鉢・切出水鉢 家紋 2個分',   '式', 16000, 23000, '家紋', 0],
    ['kamonM3',   '水鉢・切出水鉢 家紋 3個分',   '式', 24000, 34500, '家紋', 0],
    ['kamonH1',   '花立 家紋',                   '式', 13200, 19200, '家紋', 73]
  ];
  function def() {
    var c = { v: 1, cho: {} };
    BASIC.forEach(function (r) { c[r[0]] = r[3]; });
    CHO.forEach(function (r) { c.cho[r[0]] = [r[3], r[4]]; });
    return c;
  }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function norm(m) {
    var c = def(); if (!m || typeof m !== 'object') return c;
    BASIC.forEach(function (r) { if (m[r[0]] != null && m[r[0]] !== '' && num(m[r[0]]) > 0) c[r[0]] = num(m[r[0]]); });
    if (m.cho) CHO.forEach(function (r) { var a = m.cho[r[0]]; if (Array.isArray(a)) c.cho[r[0]] = [num(a[0]), num(a[1])]; });
    return c;
  }
  var C = def(), at = '', state = '', loaded = false, dirty = false;
  try { var loc = JSON.parse(localStorage.getItem(LS) || 'null'); if (loc) C = norm(loc); } catch (e) {}

  function host() {
    var ws = [];
    try { if (window.opener && !window.opener.closed) ws.push(window.opener); } catch (e) {}
    try { if (window.parent && window.parent !== window) ws.push(window.parent); } catch (e) {}
    ws.push(window);
    for (var i = 0; i < ws.length; i++) {
      try { if (ws[i].downloadJsonFromFolderPassFromTekkyo && ws[i].uploadJsonToFolderPassFromTekkyo) return ws[i]; } catch (e) {}
    }
    return null;
  }
  function errText(e) { return String((e && e.message) || e || '').slice(0, 120); }
  function read(h, file) {
    return h.downloadJsonFromFolderPassFromTekkyo(DIR, file).then(function (t) { return JSON.parse(t); }, function (e) {
      if (/itemNotFound|could not be found|not found|404/i.test(errText(e))) return null;
      throw e;
    });
  }
  /* 共通が まだ 無い ときは 今の 墓新規・彫刻変更の 共有の 値から 作る（金額が 変わらない ように） */
  function seed(h) {
    var c = def();
    return Promise.all([read(h, 'shinki_master.json').catch(function () { return null; }),
                        read(h, 'chokoku_henkou_tanka.json').catch(function () { return null; })]).then(function (a) {
      var sm = a[0] && a[0].master, cm = a[1] && a[1].master;
      if (cm && Array.isArray(cm.chokoku)) CHO.forEach(function (r) {
        var o = cm.chokoku.filter(function (x) { return x && (x[0] === r[0] || x[0] + '1' === r[0]); })[0];
        if (o) c.cho[r[0]] = [num(o[3]), num(o[4])];
      });
      if (sm) {
        CHO.forEach(function (r) { if (r[6] && sm['D' + r[6]] != null) c.cho[r[0]] = [num(sm['D' + r[6]]), num(sm['E' + r[6]])]; });
        if (num(sm.C5) > 0) c.keiyu = num(sm.C5);
        if (num(sm.C6) > 0) c.nenpi = num(sm.C6);
        if (num(sm.C17) > 0) c.kZando = num(sm.C17);
      }
      return c;
    });
  }
  function fmt(iso) { return String(iso || '').substring(0, 16).replace('T', ' '); }
  function load(force) {
    if (loaded && !force) return Promise.resolve(C);
    var h = host();
    if (!h) { state = '💻 SharePoint に つながって いません（この 端末の 値）'; return Promise.resolve(C); }
    return read(h, FILE).then(function (d) {
      if (d && d.common) {
        if (!dirty) C = norm(d.common);
        at = d.savedAt || ''; loaded = true;
        state = '☁ SharePoint の 共有の 値（' + fmt(at) + ' 保存）';
        try { localStorage.setItem(LS, JSON.stringify(C)); } catch (e) {}
        return C;
      }
      return seed(h).then(function (c) {
        if (!dirty) C = c; loaded = true; at = '';
        state = '⚠ 共通の 値は まだ 保存されて いません（今の 墓新規・彫刻変更の 値から 作りました）。［💾 SP に 保存］で 全員の 共有に なります';
        return C;
      });
    }).catch(function (e) {
      state = '⚠ SharePoint から 読めません（' + errText(e) + '）。この 端末の 値で 計算します';
      return C;
    });
  }
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(C)); } catch (e) {}
    var h = host();
    if (!h) return Promise.reject(new Error('SharePoint に つながって いません'));
    return read(h, FILE).catch(function () { return null; }).then(function (cur) {
      if (cur && (cur.savedAt || '') !== at &&
        !confirm('この 画面を 開いた あとに ほかの 人が 共通の 値を 保存しています（' + fmt(cur.savedAt) + '）。この 画面の 値で 上書きしますか？')) return 'skip';
      var t = new Date().toISOString();
      return h.uploadJsonToFolderPassFromTekkyo(JSON.stringify({ v: 1, savedAt: t, common: C }, null, 1), FILE, DIR).then(function () {
        at = t; dirty = false; state = '☁ SharePoint の 共有の 値（' + fmt(at) + ' 保存）'; return 'ok';
      });
    });
  }
  return {
    BASIC: BASIC, CHO: CHO,
    load: load, save: save, host: host,
    get: function () { return C; },
    set: function (path, v) {   // 'keiyu' ／ 'cho.kamei1.0'
      var p = String(path).split('.');
      if (p[0] === 'cho') { if (C.cho[p[1]]) C.cho[p[1]][+p[2]] = num(v); }
      else C[p[0]] = num(v);
      dirty = true;
    },
    reset: function () { C = def(); dirty = true; },
    dirty: function () { return dirty; },
    state: function () { return state; },
    savedAt: function () { return at; },
    cho: function (key) { return C.cho[key] || [0, 0]; },
    /* 1 台に 実際に 積める 量（m3）。kind＝'zando'（残土）／それ以外＝石・コンクリ */
    dumpCap: function (kind) { var k = kind === 'zando' ? C.kZando : C.kIshi; return (C.dump || 1.7) / (k > 0 ? k : 1); }
  };
})();
