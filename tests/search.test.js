"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, readdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { searchArticles } = require("../assets/js/archive-search.js");

const ROOT = resolve(__dirname, "..");
const TEMP = mkdtempSync(join(tmpdir(), "fradamroyal-search-"));
const OUTPUT = join(TEMP, "public");
const LENT_2025 = "/homilies/2025/fourth_sunday_lent/";
const LENT_2026 = "/homilies/2026/fourth_sunday_lent/";
const read = (path) => readFileSync(join(OUTPUT, path), "utf8");
const readJSON = (file) => JSON.parse(read(join("_search", file)));
const urls = (results) => results.map(({ article }) => article.url);
let articles;
let client;

function build(destination, ...flags) {
  execFileSync("hugo", [
    "--buildFuture", "--noBuildLock", "--panicOnWarning",
    "--destination", destination, "--cacheDir", join(TEMP, "cache"), ...flags,
  ], {
    cwd: ROOT,
    env: { ...process.env, HUGO_RESOURCEDIR: process.env.HUGO_RESOURCEDIR || join(TEMP, "resources") },
  });
}

test.before(async () => {
  build(OUTPUT, "--minify");
  const html = read("search/index.html");
  articles = JSON.parse(read(html.match(/data-catalog=["']?([^"'\s>]+)/)[1]));
  const clientPath = html.match(/data-client=["']?([^"'\s>]+)/)[1];
  const { createSearch } = await import(pathToFileURL(join(OUTPUT, clientPath)).href);
  client = createSearch({ fetchJSON: async (name) => readJSON(name) });
});

test.after(() => rmSync(TEMP, { recursive: true, force: true }));

test("development rebuilds use a content-specific catalog URL", () => {
  const dev = join(TEMP, "development");
  build(dev, "--environment", "development");
  const html = readFileSync(join(dev, "search/index.html"), "utf8");
  const catalog = html.match(/data-catalog="([^"]+)"/)[1];
  assert.match(catalog, /^\/_search\/articles\.[\da-f]{64}\.json$/);
  assert.deepEqual(JSON.parse(readFileSync(join(dev, catalog), "utf8")), articles);
  assert.match(html, /data-client="\/_search\/client\.js"/);
});

test("the main menu links to the search page and only that page loads the app", () => {
  const page = read("search/index.html");
  assert.match(page, /<a href=\/search\/ aria-current=page>Search<\/a>/);
  assert.match(page, /<form role=search [^>]*hidden>/);
  assert.match(page, /<script src=\/js\/search\.[\da-f]+\.js integrity="sha256-/);
  assert.match(page, /data-client=\/_search\/client\.min\.[\da-f]+\.js/);
  assert.match(page, /<noscript><p>Search requires JavaScript\.<\/p><\/noscript>/);
  assert.match(page, /class=search-fallback>[^]*?href=\/homilies\/>[^]*?href=\/reflections\/>/);
  assert.doesNotMatch(read("index.xml"), /<link>https:\/\/fradamroyal\.com\/search\/<\/link>/);
  for (const path of ["index.html", "tools/index.html", "about/index.html", LENT_2025 + "index.html"]) {
    const html = read(path);
    assert.match(html, /<a href=\/search\/>Search<\/a>/);
    assert.doesNotMatch(html, /\/js\/search\.|\/_search\//);
  }
});

test("the text index and catalog cover exactly the published articles and their readings", () => {
  const published = new Map();
  for (const path of readdirSync(OUTPUT, { recursive: true })) {
    if (!path.endsWith("index.html")) continue;
    const ld = read(path).match(/<script type=application\/ld\+json>(.*?)<\/script>/s);
    if (!ld) continue;
    const post = JSON.parse(ld[1])["@graph"].find((node) => node["@type"] === "BlogPosting");
    if (post) published.set(new URL(post.url).pathname, post);
  }
  const indexed = readJSON("meta.json").pages.map(([url]) => url);
  assert.ok(published.size > 0);
  assert.deepEqual(indexed.sort(), [...published.keys()].sort());
  assert.deepEqual(articles.map((article) => article.url).sort(), indexed);
  for (const [index, article] of articles.entries()) {
    const post = published.get(article.url);
    assert.match(article.url, /^\/(?:homilies|reflections)\//);
    assert.equal(article.section, post.articleSection.toLowerCase());
    assert.equal(article.date, post.datePublished.slice(0, 10));
    if (index) assert.ok(article.date <= articles[index - 1].date);
    assert.equal(article.title, post.headline);
    assert.ok(article.summary.trim());
    assert.deepEqual(article.readings.map(({ label, citation }) =>
      label ? `${label}: ${citation}` : citation), post.citation || [], article.url);
  }
});

test("browsing and combined filters work without loading the text index", async () => {
  const all = await searchArticles(articles, {});
  assert.equal(all.kind, "browse");
  assert.deepEqual(all.results.map((result) => result.article), articles);
  const criteria = { section: "homilies", season: "lent", occasion: "fourth-sunday-of-lent" };
  const { results } = await searchArticles(articles, criteria);
  assert.ok(urls(results).includes(LENT_2025));
  assert.ok(urls(results).includes(LENT_2026));
  assert.deepEqual(results.map(({ article }) => article), articles.filter((article) =>
    Object.entries(criteria).every(([key, value]) => article[key] === value)));
  assert.deepEqual((await searchArticles(articles, { ...criteria, season: "advent" })).results, []);
});

test("Hugo ranks full-text hits across both sections before filtering and pagination", async () => {
  const q = "forgiveness";
  const all = await searchArticles(articles, { q }, client.search);
  assert.equal(all.kind, "text");
  assert.ok(all.results.length > 20, "The archive must extend beyond Hugo's default limit.");
  assert.equal(new Set(urls(all.results)).size, all.results.length);
  for (const [key, value] of [["section", "reflections"], ["season", "lent"]]) {
    const { results } = await searchArticles(articles, { q, [key]: value }, client.search);
    assert.ok(results.length > 0);
    assert.deepEqual(results, all.results.filter(({ article }) => article[key] === value));
  }
  const empty = await searchArticles(articles, { q: "nosuchwordinthiscollection" }, client.search);
  assert.deepEqual(empty.results, []);
});

test("straight and curly quotes find phrases and preserve links to matching headings", async () => {
  for (const q of ['"prodigal son"', "“prodigal son”"]) {
    const { results } = await searchArticles(articles, { q }, client.search);
    assert.ok(urls(results).includes(LENT_2025));
  }
  const { results } = await searchArticles(articles, { q: '"second scrutiny"' }, client.search);
  const match = results.find(({ article }) => article.url === LENT_2025);
  assert.ok(match.snippet);
  assert.ok(match.headings.some(({ url }) => url === LENT_2025 + "#the-second-scrutiny"));

  const broad = await searchArticles(articles, { q: "the" }, client.search);
  assert.ok(broad.results.some(({ headings }) => headings.length > 1));
  for (const { article, headings } of broad.results) {
    if (!headings.length) continue;
    const html = read(article.url + "index.html");
    for (const { url, anchor, title } of headings) {
      assert.ok(title);
      assert.equal(url, article.url + "#" + anchor);
      assert.ok(html.includes(`id=${anchor}>`) || html.includes(`id="${anchor}"`), url);
    }
  }
});

test("reading lookup matches aliases, preserves omitted verses, and applies filters", async () => {
  const { kind, results } = await searchArticles(articles, { q: "Jn 9:1-41", season: "lent" });
  assert.equal(kind, "scripture");
  for (const url of [LENT_2025, LENT_2026]) {
    const result = results.find((entry) => entry.article.url === url);
    assert.ok(result.readings.some(({ citation }) => citation === "John 9:1–41"));
  }
  const verse = await searchArticles(articles, { q: "John 9:7" });
  assert.ok(urls(verse.results).includes(LENT_2025));
  const gap = await searchArticles(articles, { q: "Luke 15:4–10" });
  assert.ok(!urls(gap.results).includes(LENT_2025));
  const excluded = await searchArticles(articles, { q: "John 9", season: "advent" });
  assert.ok(!urls(excluded.results).includes(LENT_2025));
});

test("quoted references search the article text even without assigned readings", async () => {
  const section = "reflections";
  const retreat = "/reflections/2026/ccw_advent_retreat/";
  const reading = await searchArticles(articles, { q: "Mark 13:33–37", section });
  assert.ok(!urls(reading.results).includes(retreat));
  const text = await searchArticles(articles, { q: "“Mark 13:33–37”", section }, client.search);
  const match = text.results.find(({ article }) => article.url === retreat);
  assert.ok(match.headings.some(({ url }) => url === retreat + "#first-reflection"));
});

test("quoted references verify whole numbers within each matching section", async () => {
  const retreat = "/reflections/2026/ccw_advent_retreat/";
  const find = async (q, url = retreat) => {
    const { results } = await searchArticles(articles, { q }, client.search);
    return results.find(({ article }) => article.url === url);
  };
  for (const query of ['"Mark 13:3"', 'Advent “Mark 13:3”', '"Mark 13:3" "parable"']) {
    assert.equal(await find(query), undefined, query);
  }
  const first = await find('Advent “Mark 13:33”');
  assert.deepEqual(first.headings.map(({ anchor }) => anchor), ["first-reflection"]);
  const second = await find('"Mark 1"');
  assert.deepEqual(second.headings.map(({ anchor }) => anchor), ["second-reflection"]);
  assert.match(second.snippet, /Mark 1:1–8/);
  assert.ok(await find('"1 Kings 19:13"', "/homilies/2025/mary_mother_of_god/"));
  assert.ok(await find('"1 Sam 18:7-9"', "/reflections/2025/envy_kindness_franciscan/"));
  assert.ok(await find('"Luke 3:1–6"', "/reflections/2024/advent_by_candlelight/"));
});

test("a Psalm grouped in consecutive segments ranks above partial readings", async () => {
  const { results } = await searchArticles(articles, { q: "Ps 145:17–21" });
  assert.ok(results.some(({ rank }) => rank === 1));
  assert.equal(results[0].rank, 2);
  assert.ok(results.some(({ rank, readings }) => rank === 2 &&
    readings.some(({ citation }) => citation === "Ps 145:17–18, 19–20, 21")));
});

test("exact readings rank first, with multiple overlapping readings grouped under one article", async () => {
  const fixture = [
    { url: "/newer/", readings: [{ citation: "John 9:5–10" }, { citation: "John 9:8" }] },
    { url: "/older/", readings: [{ citation: "John 9:7–9" }] },
  ];
  const { results } = await searchArticles(fixture, { q: "John 9:7-9" });
  assert.deepEqual(urls(results), ["/older/", "/newer/"]);
  assert.deepEqual(results[1].readings, fixture[0].readings);
});
