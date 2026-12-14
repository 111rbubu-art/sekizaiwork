/* ───── 検索の 異体字・旧字体の 同一視（itaiji.js）─────
   本人「山崎と検索した場合、山﨑なども結果を表示するようなことはできるのですか。他にもあるのです」
   検索する 語と 探される 文字の 両方を itaijiFold() で そろえてから 比べる。
   業務アプリ（index.html / index_b.html）と 墓地マップ（map.html / map_b.html）が 読む。

   ■ 文字を 足すときは 下の ITAIJI_GROUPS に 1 行 足すだけ。
     1 行＝同じと 見なす 文字の 組。いちばん 左の 文字に そろえる（どれを 左に しても 検索の 結果は 同じ）。
   ■ ほかに そろえる もの：全角・半角（ＡＢ１２ｱｲ→AB12アイ）、大文字・小文字、カタカナ→ひらがな、
     異体字セレクタ（同じ 字の 細かい 形の 印）は 外す。
*/
var ITAIJI_GROUPS = [
  // ── 名字に 多い もの ──
  '崎﨑嵜碕',        // 山崎・山﨑・山嵜
  '高髙',            // 高橋・髙橋
  '辺邊邉',          // 渡辺・渡邊・渡邉
  '斉斎齊齋',        // 斉藤・斎藤・齊藤・齋藤
  '沢澤',            // 沢田・澤田
  '浜濱濵',          // 浜田・濱田
  '桜櫻',
  '広廣',
  '国國圀',
  '関關',
  '島嶋嶌㠀',        // 島田・嶋田
  '吉𠮷',            // 吉田・𠮷田（つちよし）
  '徳德',
  '恵惠',
  '栄榮',
  '滝瀧',
  '竜龍',
  '富冨',
  '槙槇',
  '薮藪籔',
  '野埜',
  '来來',
  '黒黑',
  '円圓',
  '実實',
  '寿壽',
  '条條',
  '真眞',
  '万萬',
  '礼禮',
  '瀬瀨',
  '鉄鐵',
  '豊豐',
  '戸戶户',
  '峰峯',
  '弥彌',
  '亀龜',
  '舘館',
  '鴎鷗',
  '曽曾',
  '渕淵渊',
  '熙煕',
  '増增',
  '横橫',
  '桧檜',
  '沖冲',
  '渉涉',
  '蔵藏',
  '渋澁澀',
  '縄繩',
  '継繼',
  '総總',
  '聡聰',
  '剣劍劔剱',
  '巌巖',
  '穂穗',
  '稲稻',
  '研硏',
  '晋晉',
  '経經',
  '郷鄕',
  '塚塚',            // 右は 互換の 塚（全角・半角そろえで そろうが 念のため）
  '隆隆',
  '桑桒',
  '梅楳',
  // ── 読みが 同じ 書き分け ──
  'けゖゕ',          // 竹ヶ原・竹ケ原・竹け原（ヶ・ヵ・ケ は カタカナ→ひらがなで ゖ・ゕ・け に なる）
  'の之',            // 竹之内・竹ノ内・竹の内（ノ は カタカナ→ひらがなで の に なる）
];

/* 1 字 → そろえた 字 の 表（はじめに 1 回 作る） */
var _ITAIJI_MAP = (function () {
  var m = {};
  ITAIJI_GROUPS.forEach(function (g) {
    var cs = Array.from(String(g));
    var head = cs[0];
    try { head = head.normalize('NFKC'); } catch (e) {}
    cs.forEach(function (c) {
      m[c] = head;
      try { var n = c.normalize('NFKC'); if (n !== c) m[n] = head; } catch (e) {}
    });
  });
  return m;
})();

/* 異体字の 表だけで そろえる（全角半角・かな は そのまま） */
function itaijiOnly(s) {
  s = String(s == null ? '' : s);
  if (!s) return s;
  var out = '';
  for (var ch of s) out += (_ITAIJI_MAP[ch] || ch);
  return out;
}

/* 検索用に ぜんぶ そろえる */
function itaijiFold(s) {
  s = String(s == null ? '' : s);
  if (!s) return s;
  try { s = s.normalize('NFKC'); } catch (e) {}
  s = s.replace(/[︀-️]|\uDB40[\uDD00-\uDDEF]/g, '');               // 異体字セレクタ
  s = s.replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });   // カタカナ→ひらがな
  s = s.toLowerCase();
  return itaijiOnly(s);
}

/* text の 中で q に 当たる 所（そろえて 比べる・空白は 飛ばす）を [はじめ, おわり) の 組で 返す。
   位置は 元の text の 文字の 位置（JS の 文字列の 位置）。ハイライト用 */
function itaijiFindRanges(text, q) {
  text = String(text == null ? '' : text);
  var fq = itaijiFold(q).replace(/\s/g, '');
  if (!text || !fq) return [];
  var folded = '', starts = [], ends = [], pos = 0;
  for (var ch of text) {
    var f = /\s/.test(ch) ? '' : itaijiFold(ch);
    for (var k = 0; k < f.length; k++) { starts.push(pos); ends.push(pos + ch.length); }
    folded += f;
    pos += ch.length;
  }
  var res = [], from = 0, i;
  while ((i = folded.indexOf(fq, from)) >= 0) {
    res.push([starts[i], ends[i + fq.length - 1]]);
    from = i + fq.length;
  }
  return res;
}

if (typeof window !== 'undefined') {
  window.ITAIJI_GROUPS = ITAIJI_GROUPS;
  window.itaijiFold = itaijiFold;
  window.itaijiOnly = itaijiOnly;
  window.itaijiFindRanges = itaijiFindRanges;
}
