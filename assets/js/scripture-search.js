"use strict";

const { BOOKS } = require("./bible-books.js");
const { VERSE_COUNTS, OMITTED_VERSE_MARKERS } = require("./bible-reading-plan-versification.js");

// Accept familiar lectionary abbreviations as well as full names and SBL forms.
// Numbered books reuse these aliases without losing the number.
const aliases = {
  Gen: ["Gn"], Exod: ["Ex"], Lev: ["Lv"], Num: ["Nm"], Deut: ["Dt"],
  Josh: ["Jos"], Judg: ["Jgs"], Ruth: ["Ru"], Sam: ["Sm"], Kgs: ["Ki"],
  Chr: ["Chron"], Tob: ["Tb"], Esth: ["Est"], Macc: ["Mc", "Mac"],
  Ps: ["Psalm"], Prov: ["Prv"], Eccl: ["Qoh", "Qoheleth"],
  Song: ["Sg", "Canticles", "Song of Solomon"], Wis: ["Wisdom"], Sir: ["Ecclus", "Ecclesiasticus"],
  Isa: ["Is"], Ezek: ["Ez"], Dan: ["Dn"], Joel: ["Jl"], Amos: ["Am"],
  Obad: ["Ob"], Jonah: ["Jon"], Mic: ["Mi"], Nah: ["Na"], Zeph: ["Zep"],
  Hag: ["Hg"], Zech: ["Zec"], Matt: ["Mt"], Mark: ["Mk"], Luke: ["Lk"],
  John: ["Jn", "Jhn"], Acts: ["Acts of Apostles"], Cor: ["Co"],
  Phil: ["Php"], Thess: ["Thes", "Th"], Tim: ["Tm"],
  Titus: ["Ti"], Phlm: ["Phm", "Philem"], Heb: ["Hebr"], Jas: ["Jm"],
  Pet: ["Pt"], Rev: ["Rv", "Apocalypse"],
};

const books = new Map();
const bookKey = (name) => name.toLowerCase().replace(/[.\s]/g, "");
BOOKS.forEach((book, index) => {
  const number = book.abbr.match(/^\d /)?.[0] || "";
  const short = aliases[book.abbr.slice(number.length)] || [];
  for (const name of [book.name, book.abbr, book.rangeAbbr, ...short.map((s) => number + s)]) {
    if (name) books.set(bookKey(name), index);
  }
});

// Endpoints sort by chapter, verse, then verse part. Leave room for three
// digits per verse and let an unsuffixed verse span all of its parts.
function position(chapter, verse, part, end = false) {
  const offset = part ? " abcde".indexOf(part) : end ? 9 : 0;
  return (chapter * 1000 + verse) * 10 + offset;
}

// At the end of a verse, skip empty NABRE verse markers and chapter breaks.
function nextPosition(end, index) {
  if (end % 10 !== 9) return end + 1;
  let chapter = Math.floor(end / 10000);
  let verse = Math.floor(end / 10) % 1000 + 1;
  if (verse > VERSE_COUNTS[index][chapter - 1]) {
    chapter++;
    verse = 1;
  }
  if (OMITTED_VERSE_MARKERS[`${index}:${chapter}`]?.includes(verse)) verse++;
  // Both a complete verse and a segment beginning with part a are adjacent.
  return position(chapter, verse, "a");
}

// Merge adjacent and overlapping segments, preserving gaps and verse parts.
// For example, Ps 145:17–18, 19–20, 21 covers exactly Ps 145:17–21.
function coverage(ranges, index) {
  const merged = [];
  for (const [start, end] of ranges.sort(([a], [b]) => a - b)) {
    const last = merged.at(-1);
    if (last && start <= nextPosition(last[1], index)) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

// Esther interleaves lettered additions with its numbered chapters. Match the
// chapter labels used in the reading plan, in that same order.
function chapterNumber(book, label) {
  if (!book.units) return Number(label);
  return book.units.indexOf(Number(label) || label.toUpperCase()) + 1;
}

function parsePassage(text, index) {
  const book = BOOKS[index];
  const counts = VERSE_COUNTS[index];
  const ranges = [];
  for (const group of text.split(";")) {
    const explicitChapter = group.match(/^([1-9]\d{0,2}|[a-f]):(.+)$/);
    if (!explicitChapter && book.chapters !== 1) {
      const span = group.match(/^([1-9]\d{0,2}|[a-f])(?:-([1-9]\d{0,2}|[a-f]))?$/);
      if (!span) return null;
      const first = chapterNumber(book, span[1]);
      const last = span[2] ? chapterNumber(book, span[2]) : first;
      if (!first || !last || last < first || last > counts.length) return null;
      ranges.push([position(first, 1), position(last, 999, "", true)]);
      continue;
    }

    let chapter = explicitChapter ? chapterNumber(book, explicitChapter[1]) : 1;
    const verses = explicitChapter?.[2] || group;
    for (const segment of verses.split(",")) {
      const span = segment.match(
        /^([1-9]\d{0,2})([a-e]*)(?:-(?:([1-9]\d{0,2}|[a-f]):)?([1-9]\d{0,2})([a-e]*))?$/,
      );
      if (!span) return null;
      const [, verse, parts, nextChapter, lastVerse = verse, lastParts = parts] = span;
      const endChapter = nextChapter ? chapterNumber(book, nextChapter) : chapter;
      if (!"abcde".includes(parts) || !"abcde".includes(lastParts)) return null;
      if (verse > (counts[chapter - 1] || 0) || lastVerse > (counts[endChapter - 1] || 0)) {
        return null;
      }
      let start = position(chapter, Number(verse), parts[0]);
      let end = position(endChapter, Number(lastVerse), lastParts.at(-1), true);
      if (start > end) return null;
      // An empty NABRE verse number cannot be the sole point of overlap.
      if (OMITTED_VERSE_MARKERS[`${index}:${chapter}`]?.includes(Number(verse))) {
        start = position(chapter, Number(verse) + 1);
      }
      if (OMITTED_VERSE_MARKERS[`${index}:${endChapter}`]?.includes(Number(lastVerse))) {
        end = position(endChapter, Number(lastVerse) - 1, "", true);
      }
      if (start <= end) ranges.push([start, end]);
      // In Matt 9:35–10:1, 5a, 6–8 the later parts belong to chapter 10.
      chapter = endChapter;
    }
  }
  return coverage(ranges, index);
}

function parseReference(text) {
  if (typeof text !== "string" || text.length > 256) return null;
  const normalized = text.trim().toLowerCase()
    .replace(/^(?:first|1st|i)\s+/, "1 ")
    .replace(/^(?:second|2nd|ii)\s+/, "2 ")
    .replace(/^(?:third|3rd|iii)\s+/, "3 ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/(\d)\.(?=\d)/g, "$1:")
    .replace(/\s*([:;,()-])\s*/g, "$1");
  const match = normalized.match(/^([1-3]?\s*[a-z][a-z.\s]*?)(\d.*|[a-f](?:[:(].*)?)$/);
  if (!match) return null;
  const index = books.get(bookKey(match[1]));
  if (index === undefined) return null;
  const book = BOOKS[index];
  let passage = match[2];

  // In "Esth C:5–8 (13:12–15)" the parenthesis repeats the same passage
  // in Vulgate numbering. Use the primary NABRE locator.
  if (book.abbr === "Esth" && /^[a-f]/.test(passage)) {
    passage = passage.replace(/\(\d+:\d+[a-e]*(?:-(?:\d+:)?\d+[a-e]*)?\)$/, "");
  }

  const ranges = parsePassage(passage, index);
  return ranges ? { book: book.abbr, ranges } : null;
}

// Exact matches sort before readings that contain or overlap the requested passage.
function matchReference(query, citation) {
  if (!query?.ranges.length) return 0;
  const reading = parseReference(citation);
  if (!reading || reading.book !== query.book) return 0;
  const { ranges } = reading;
  const exact = query.ranges.length === ranges.length && ranges.every(
    ([start, end], i) => start === query.ranges[i][0] && end === query.ranges[i][1],
  );
  if (exact) return 2;
  const overlap = ranges.some(([start, end]) =>
    query.ranges.some(([from, to]) => from <= end && to >= start),
  );
  return overlap ? 1 : 0;
}

module.exports = { parseReference, matchReference };
