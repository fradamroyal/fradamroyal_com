"use strict";

const { searchArticles } = require("./archive-search.js");
const PAGE_SIZE = 12;
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

const root = document.querySelector(".archive-search");
const form = root.querySelector("form");
const input = form.elements.q;
const filters = Array.from(form.querySelectorAll("select"));
const occasion = form.elements.occasion;
const [allOccasions, ...occasions] = occasion.options;
occasions.sort((a, b) => a.label.localeCompare(b.label, "en"));
const fallback = root.querySelector(".search-fallback");
const title = root.querySelector("#search-title");
const clear = root.querySelector("#search-clear");
const inText = root.querySelector(".search-in-text");
const status = root.querySelector(".search-status");
const list = root.querySelector(".search-results");
const pager = root.querySelector(".search-pager");
const previous = root.querySelector("#search-prev");
const next = root.querySelector("#search-next");

let catalog;
let client;
let clientURL = root.dataset.client;
let sequence = 0;
let currentPage = 1;
let timer;

async function loadCatalog() {
  const response = await fetch(root.dataset.catalog);
  if (!response.ok) throw new Error("Search catalog unavailable.");
  return response.json();
}

// Only word and phrase searches need Hugo's client and index chunks.
async function searchText(query, options) {
  if (!client) {
    try {
      const { createSearch } = await import(clientURL);
      client = createSearch();
    } catch (error) {
      // Browsers remember failed module imports for the life of the page.
      clientURL = root.dataset.client + "?retry=" + Date.now();
      throw error;
    }
  }
  return client.search(query, options);
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function resultItem({ article, snippet, headings = [], readings = [] }) {
  const item = document.createElement("li");
  const type = article.section === "homilies" ? "Homily" : "Reflection";
  const meta = element("p", type + " · ", "search-meta");
  const date = element("time", dateFormat.format(new Date(article.date)));
  date.dateTime = article.date;
  meta.append(date);

  const heading = document.createElement("h3");
  const link = element("a", article.title);
  link.href = article.url;
  heading.append(link);
  item.append(meta, heading);

  for (const { label, citation } of readings) {
    item.append(element("p", label ? `${label} · ${citation}` : citation, "search-reading"));
  }
  item.append(element("p", snippet || article.summary));
  let sections = item;
  if (headings.length > 1) {
    sections = document.createElement("details");
    sections.append(element("summary", `${headings.length} matching sections`));
    item.append(sections);
  }
  for (const hit of headings) {
    const link = element("a", hit.title, "search-section");
    link.href = hit.url;
    sections.append(link);
  }
  return item;
}

// A season or type can narrow the long list considerably. Keep any explicit
// selection visible so a bookmarked combination is never silently changed.
function narrowOccasions(articles, criteria) {
  const available = new Set(articles
    .filter(({ section, season }) => (!criteria.section || section === criteria.section)
      && (!criteria.season || season === criteria.season))
    .map((article) => article.occasion));
  // Native pickers can still show hidden, disabled options. Give them only
  // the relevant choices and leave the menu alone while the user types.
  const choices = occasions.filter(({ value }) =>
    value === criteria.occasion || available.has(value));
  if (choices.length === occasion.options.length - 1 &&
      choices.every((option, i) => occasion.options[i + 1] === option)) return;
  occasion.replaceChildren(allOccasions, ...choices);
  occasion.value = criteria.occasion;
}

// Fragments keep searches bookmarkable without sending the terms to the server.
function readFragment() {
  const params = new URLSearchParams(location.hash.slice(1));
  input.value = (params.get("q") || "").slice(0, input.maxLength);
  // A bookmark can select an occasion outside the previous filter.
  occasion.replaceChildren(allOccasions, ...occasions);
  for (const select of filters) {
    select.value = params.get(select.name) || "";
    if (select.selectedIndex < 0) select.selectedIndex = 0;
  }
  const page = Number(params.get("page"));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function saveFragment(criteria, page) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(criteria)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", page);
  const encoded = params.toString();
  const hash = encoded ? "#" + encoded : "";
  if (hash !== location.hash) {
    try {
      history.replaceState(null, "", location.pathname + location.search + hash);
    } catch (error) {
      // A browser may rate-limit history updates. The search still succeeded.
      if (error.name !== "SecurityError") throw error;
    }
  }
}

function display({ kind, results }, page, active) {
  currentPage = page;
  fallback.hidden = true;
  inText.hidden = kind !== "scripture" || input.value.length > input.maxLength - 2;
  const total = results.length;
  const pages = Math.ceil(total / PAGE_SIZE) || 1;
  const start = (page - 1) * PAGE_SIZE;
  const visible = results.slice(start, start + PAGE_SIZE);
  title.textContent = !active ? "Recent writing" :
    kind === "scripture" ? "Matching readings" : "Search results";
  title.parentElement.hidden = false;
  clear.hidden = !active;
  list.replaceChildren(...visible.map(resultItem));
  list.start = start + 1;
  pager.hidden = pages <= 1;
  previous.disabled = page === 1;
  next.disabled = page >= pages;
  pager.querySelector("span").textContent = `Page ${page} of ${pages}`;
  if (!total) {
    status.textContent = kind === "scripture"
      ? "No assigned readings match this search."
      : "No matches. Try a different search or clear the filters.";
    return;
  }
  const count = total === 1 ? "1 article" : `${total} articles`;
  const range = pages > 1 ? `Showing ${start + 1}–${start + visible.length} of ` : "";
  const detail = kind === "scripture" ? " with readings that cover all or part of this passage" : "";
  status.textContent = range + count + detail + ".";
}

function update({ page = 1, focus = false, delay = 0 } = {}) {
  clearTimeout(timer);
  const request = ++sequence;
  previous.disabled = true;
  next.disabled = true;
  inText.hidden = true;
  const criteria = { q: input.value.trim() };
  for (const select of filters) criteria[select.name] = select.value;
  const active = Object.values(criteria).some(Boolean);
  timer = setTimeout(async () => {
    list.setAttribute("aria-busy", "true");
    const loading = setTimeout(() => {
      if (request === sequence) status.textContent = "Searching…";
    }, 300);
    try {
      catalog ??= loadCatalog();
      const articles = await catalog;
      if (request !== sequence) return;
      narrowOccasions(articles, criteria);
      const response = await searchArticles(articles, criteria, searchText);
      if (request !== sequence) return;
      const last = Math.ceil(response.results.length / PAGE_SIZE);
      page = Math.min(page, last || 1);
      saveFragment(criteria, page);
      display(response, page, active);
    } catch {
      if (request !== sequence) return;
      // Hugo memoizes chunk requests, so discard the client before a retry.
      catalog = null;
      client = null;
      list.replaceChildren();
      fallback.hidden = false;
      pager.hidden = true;
      title.parentElement.hidden = false;
      clear.hidden = !active;
      title.textContent = "Search unavailable";
      status.textContent = "Could not load the search data. Please try again.";
    } finally {
      clearTimeout(loading);
      if (request === sequence) {
        list.removeAttribute("aria-busy");
        if (focus) title.focus();
      }
    }
  }, delay);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  update({ focus: true });
});
input.addEventListener("input", (event) => {
  if (!event.isComposing) update({ delay: 220 });
});
for (const select of filters) {
  select.addEventListener("change", () => update());
}
for (const example of form.querySelectorAll(".search-examples button")) {
  example.addEventListener("click", () => {
    input.value = example.textContent;
    update({ focus: true });
  });
}
clear.addEventListener("click", () => {
  form.reset();
  input.focus();
  update();
});
inText.addEventListener("click", () => {
  input.value = `“${input.value.trim()}”`;
  update({ focus: true });
});
previous.addEventListener("click", () => update({ page: currentPage - 1, focus: true }));
next.addEventListener("click", () => update({ page: currentPage + 1, focus: true }));
// Keep bookmarked criteria when using the site's skip link.
document.querySelector(".skip-link")?.addEventListener("click", (event) => {
  event.preventDefault();
  document.getElementById("main-content").focus();
});
window.addEventListener("hashchange", () => {
  if (location.hash !== "#main-content") update({ page: readFragment() });
});

fallback.hidden = true;
form.hidden = false;
update({ page: readFragment() });
