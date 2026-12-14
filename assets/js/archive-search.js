"use strict";

const { parseReference, matchReference } = require("./scripture-search.js");

// The catalog is newest first. Keep that order when browsing or breaking ties
// between readings. Hugo handles relevance and phrase matching for prose.
async function searchArticles(articles, { q, section, season, occasion }, searchText) {
  const eligible = articles.filter((article) =>
    (!section || article.section === section) &&
    (!season || article.season === season) &&
    (!occasion || article.occasion === occasion),
  );
  if (!q) {
    return { kind: "browse", results: eligible.map((article) => ({ article })) };
  }

  const passage = parseReference(q);
  if (passage) {
    const results = [];
    for (const article of eligible) {
      let rank = 0;
      const readings = article.readings.filter(({ citation }) => {
        const strength = matchReference(passage, citation);
        rank = Math.max(rank, strength);
        return strength > 0;
      });
      if (readings.length) results.push({ article, readings, rank });
    }
    results.sort((a, b) => b.rank - a.rank);
    return { kind: "scripture", results };
  }

  // Filter after retrieval so the same liturgical filters work for all three
  // kinds of result. Ask for the whole archive, not Hugo's default top 20.
  const byURL = new Map(eligible.map((article) => [article.url, article]));
  const matches = await searchText(q.replace(/[“”]/g, '"'), {
    groupByPage: true,
    limit: articles.length,
  });
  const results = [];
  for (const group of matches.results) {
    const article = byURL.get(group.url);
    if (article) {
      results.push({
        article,
        snippet: group.hits[0].snippet,
        headings: group.hits.filter((hit) => hit.anchor),
      });
    }
  }
  return { kind: "text", results };
}

module.exports = { searchArticles };
