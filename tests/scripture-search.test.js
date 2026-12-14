"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { BOOKS } = require("../assets/js/bible-books.js");
const { parseReference, matchReference } = require("../assets/js/scripture-search.js");
const { VALID_SCRIPTURE_READING_FIXTURES } = require("./fixtures/scripture-readings.js");

function check(query, citation, expected) {
  const reference = parseReference(query);
  assert.ok(reference, query);
  assert.equal(matchReference(reference, citation), expected, query + " vs " + citation);
}

test("every site citation and supported SBL fixture is an exact match", () => {
  const sources = VALID_SCRIPTURE_READING_FIXTURES.map(({ metadata }) => metadata);
  for (const section of ["homilies", "reflections"]) {
    const root = join(__dirname, "..", "content", section);
    for (const path of readdirSync(root, { recursive: true })) {
      if (!path.endsWith(".md")) continue;
      sources.push(readFileSync(join(root, path), "utf8").split("+++", 2)[1]);
    }
  }
  const citations = new Set();
  for (const source of sources) {
    const citationsInFile = [...source.matchAll(/^citation[ \t]*=[ \t]*["']([^"']+)["']/gm)];
    assert.equal(citationsInFile.length, (source.match(/^[ \t]*\[\[readings\]\]/gm) || []).length);
    for (const [, citation] of citationsInFile) citations.add(citation);
  }
  assert.ok(citations.size > VALID_SCRIPTURE_READING_FIXTURES.length);
  for (const citation of citations) check(citation, citation, 2);
});

test("book names, SBL forms and familiar abbreviations identify the correct book", () => {
  for (const { name, abbr } of BOOKS) check(name + " 1:1", abbr + " 1:1", 2);
  check("   Jn. 9 : 1 - 41 ", "John 9:1–41", 2);
  check("mt5.1—12", "Matt 5:1–12", 2);
  check("Luke 15:1-3,11-32", "Luke 15:1–3, 11–32", 2);
  check("1JN 3:16", "1 John 3:16", 2);
  check("I Corinthians 13", "1 Cor 13:1–13", 1);
  check("First Corinthians 13:1-13", "1 Cor 13:1–13", 2);
  check("John 3:16", "1 John 3:16", 0);
  check("2 Jn 4", "3 John 4–9", 0);
  check("Psalm 43:4", "Pss 42:3, 5; 43:3, 4", 1);
  check("Wisdom 1:13", "Wis 1:13–15; 2:23–24", 1);
});

test("complete verses, partial verses and discontinuous readings preserve gaps", () => {
  const reading = "Luke 15:1–3, 11–32";
  for (const query of ["Lk 15", "Luke 15:3", "Luke 15:9-12", "Luke 15:32"]) {
    check(query, reading, 1);
  }
  check("Lk 15:4-10", reading, 0);
  check("Luke 1:1", reading, 0);
  check("Psalm 98:3b", "Ps 98:1, 2–3ab", 1);
  check("Psalm 98:3c", "Ps 98:1, 2–3ab", 0);
  check("Psalm 98:3", "Ps 98:3cd–4", 1);
  check("Psalm 98:3ab", "Ps 98:3cd–4", 0);
  check("Psalm 98:3bc", "Ps 98:3cd–4", 1);
});

test("exact coverage is independent of grouping, chapter breaks and empty markers", () => {
  check("Ps 145:17–21", "Ps 145:17–18, 19–20, 21", 2);
  check("Ps 98:1–6", "Ps 98:1, 2–3ab, 3cd–4, 5–6", 2);
  check("Ps 98:1–6", "Ps 98:1, 2–3, 3–4, 5–6", 2);
  check("Ps 98:1–6", "Ps 98:1, 2–3ab, 3d–4, 5–6", 1);
  check("Ps 145:17–21", "Ps 145:17–18, 20–21", 1);
  check("Isa 38:10–12abcd, 16", "Isa 38:10, 11, 12abcd, 16", 2);
  check("Isa 38:10–12abcd, 16", "Isa 38:10, 11, 12bcd, 16", 1);
  check("Gen 1–3", "Gen 1; 2; 3", 2);
  check("John 9", "John 9:1–41", 1);
  check("Mark 1:45–2:2", "Mark 1:45; 2:1–2", 2);
  check("Mark 1:45", "Mark 2:1", 0);
  check("Luke 17:35–37", "Luke 17:35, 37", 2);
  check("Wisdom 11:26–12:3", "Wis 11:26; 12:2–3", 2);
  check("Wisdom 11:26", "Wis 12:1–2", 0);
});

test("empty NABRE verse markers cannot produce a reading match", () => {
  check("Luke 17:36", "Luke 17:26–37", 0);
  check("Luke 23:17", "Luke 22:14–23:56", 0);
  check("Luke 17:35–36", "Luke 17:36–37", 0);
  check("Luke 17:36–37", "Luke 17:26–37", 1);
  check("Mark 9:44, 46", "Mark 9:43–48", 0);
  check("Mark 9:44, 45", "Mark 9:43–48", 1);
});

test("cross-chapter spans and semicolon groups use the correct chapters", () => {
  const reading = "Matt 9:35–10:1, 5a, 6–8";
  for (const query of ["Mt 9:38", "Matthew 10:1", "Matt 10:5a", "Mt 10:8"]) {
    check(query, reading, 1);
  }
  for (const query of ["Mt 9:5", "Mt 10:2", "Mt 10:5b", "Mt 10:9"]) {
    check(query, reading, 0);
  }
  check("Isaiah 53", "Isa 52:13–53:12", 1);
  check("Luke 2", "Luke 1:1–4; 4:14–21", 0);
  check("Gen 2:3", "Gen 1–3", 1);
  check("Isa 52:13-53:12", "Isa 53:12–54:2", 1);
});

test("single-chapter books and lettered Esther additions accept canonical locators", () => {
  check("Philemon 10", "Phlm 9–10, 12–17", 1);
  check("Phlm 1:11", "Phlm 9–10, 12–17", 0);
  check("2 John 1:4-9", "2 John 4–9", 2);
  check("Esther A:11", "Esth A (11:2–12:6)", 1);
  check("Esther C:5-8", "Esth C:5–8 (13:12–15)", 2);
  check("Esther 3:8", "Esth 3:5–7", 0);
});

test("ordinary text, incomplete locators, invalid verses and backwards ranges are not references", () => {
  for (const query of [
    null, undefined, 9, {}, "", "Mary", "John", "1 John", "John the Baptist",
    "love in John 3:16", "John 3:16 today", "John 3:", "John 3::16", "John 3:1,",
    "John 0:1", "John 22:1", "John 9:42", "Luke 15:0", "1 John 1:1aa",
    "1 John 1:1ac", "1 John 1:1b-1a", "Jn 4:1-3:16", "Genesis 3-1",
    "Matt 5:12–1", "Jude 25-2", "Luke 17:37-36", "John 9:" + "1".repeat(5000),
  ]) {
    assert.equal(parseReference(query), null, String(query));
  }
  assert.equal(matchReference(null, "John 9:1–41"), 0);
  assert.equal(matchReference(parseReference("John 9"), "not a reading"), 0);
});
