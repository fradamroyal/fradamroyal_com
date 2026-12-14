"use strict";
(() => {
  // src/samples.ts
  var samples = {
    parish: `@width 6.5in
First name | Last name
Street address
City | State | ZIP code
Phone | Email
Names of other household members ___
@sign Signature | Date`,
    marriage: `@width 6.5in
Groom | Bride
Date of birth | Baptized | Date of birth | Baptized
Date and time of marriage | Date and time of rehearsal
Church where the marriage will be celebrated | Religion or denomination of the church
Address
City | State | ZIP code
Witness (1) | Witness (2)`,
    baptism: `@width 6.5in
Name of person giving testimony ___
Address ___
How do you know the person to be married? ___
Has the person ever been baptized? ___ Yes ___ No
Where did the baptism take place (include church and city name)? ___

@sign Signature of person giving testimony | Date`,
    permission: `@width 6.5in
Child’s name | Date of birth
Parent or guardian | Phone
Emergency contact | Phone
Date of activity | Location
I give my child permission to attend ___
@sign Signature of parent or guardian | Date`,
    blank: "@width 6.5in\n"
  };

  // src/layout.ts
  var LayoutError = class extends Error {
    line;
    constructor(line, message2) {
      super(message2);
      this.name = "LayoutError";
      this.line = line;
    }
  };
  var inch = 72;
  var inset = 0.25;
  function layout(source2, measure) {
    let width2 = 6.5 * inch;
    let tight = false;
    let y = 0;
    const lines = [];
    const texts = [];
    const grid = [];
    const rows = [];
    let spaceBefore = 0;
    function row(cells, height, keepNext = false) {
      rows.push({ cells, height, spaceBefore, keepNext });
      spaceBefore = 0;
    }
    function blank(size2) {
      return { kind: "line", text: "", width: size2 };
    }
    function rule(x1, x2, at) {
      lines.push({ x1: x1 + inset, x2: x2 - inset, y1: at, y2: at });
    }
    function wrap(label2, font, space, line, tail = 0) {
      const rows2 = [];
      const words = label2.split(/\s+/);
      let current = "";
      for (const [i2, word2] of words.entries()) {
        const limit = i2 === words.length - 1 ? space - tail : space;
        const candidate = current ? current + " " + word2 : word2;
        if (measure(candidate, font) <= limit) {
          current = candidate;
        } else {
          if (measure(word2, font) > limit) {
            throw new LayoutError(line, "A word is too long. Shorten the label or increase the width.");
          }
          rows2.push(current);
          current = word2;
        }
      }
      if (current) rows2.push(current);
      return rows2;
    }
    function drawGrid() {
      if (!grid.length) return;
      const paired = grid.some((row2) => row2.cells.length % 2 === 0);
      const weights = /* @__PURE__ */ new Map();
      const splitRows = grid.map(({ cells, line }) => {
        const split = Math.floor(cells.length / 2);
        const parts = paired && split ? [cells.slice(0, split), cells.slice(split)] : [cells];
        for (const part of parts) {
          if (part.length * inch > width2 / parts.length) {
            throw new LayoutError(line, "Leave one inch per box. Split this row or increase the width.");
          }
          const shared = weights.get(part.length) ?? [];
          part.forEach((label2, i2) => {
            shared[i2] = Math.max(shared[i2] ?? 36, Math.min(108, measure(label2, "grid")));
          });
          weights.set(part.length, shared);
        }
        return { parts, line };
      });
      let top = y + inset;
      rule(0, width2, top);
      for (const { parts, line } of splitRows) {
        const cells = [];
        const span = width2 / parts.length;
        const dividers = [inset];
        let depth = 1;
        parts.forEach((part, p) => {
          const shared = weights.get(part.length);
          const spare = span - part.length * inch;
          const unit = spare / shared.reduce((a, b) => a + b, 0);
          let left = p * span;
          part.forEach((label2, i2) => {
            const right = i2 === part.length - 1 ? (p + 1) * span : left + inch + shared[i2] * unit;
            const wrapped = wrap(label2, "grid", right - left - 10, line);
            cells.push({ kind: "box", text: label2, width: right - left });
            wrapped.forEach((text, j) => {
              texts.push({ text, font: "grid", x: left + 5, y: y + 11 + j * 12 });
            });
            depth = Math.max(depth, wrapped.length);
            dividers.push(Math.min(right, width2 - inset));
            left = right;
          });
        });
        const height = 26 + depth * 12;
        row(cells, height);
        y += height;
        const bottom = y - inset;
        for (const x2 of dividers) lines.push({ x1: x2, x2, y1: top, y2: bottom });
        rule(0, width2, bottom);
        top = bottom;
      }
      grid.length = 0;
    }
    function drawQuestion(prompt, choices, line) {
      const gap2 = 6;
      const wrapped = wrap(prompt, "question", width2 - 2, line, choices.length ? 0 : gap2 + 24);
      y += 22;
      wrapped.forEach((text, i2) => {
        if (i2) y += 15;
        texts.push({ text, font: "question", x: 1, y });
      });
      const last = wrapped.at(-1);
      let start = last ? 1 + measure(last, "question") + gap2 : 0;
      const cells = [];
      const wrappedPrompt = wrapped.length > 1;
      const promptCell = (size2) => ({ kind: "prompt", text: prompt, width: size2 });
      if (choices.length) {
        const labels = choices.map((text) => measure(text, "question"));
        const length = 32;
        const pairWidth = 2 * (length + 4) + 14 + labels[0] + labels[1];
        if (pairWidth > width2 - 1) {
          throw new LayoutError(line, "The choices do not fit together. Shorten them or increase the width.");
        }
        const below = start + pairWidth > width2 - 1;
        if (below || wrappedPrompt) {
          row([promptCell(width2)], 22 + 15 * (wrapped.length - 1), true);
        } else if (start) {
          cells.push(promptCell(start));
        }
        if (below) {
          y += 24;
          start = 0;
        }
        const first2 = labels[0] + 4 + 14;
        const available = width2 - (cells[0]?.width ?? 0);
        cells.push(
          blank(length),
          { kind: "option", text: choices[0], width: first2 },
          blank(length),
          { kind: "option", text: choices[1], width: available - 2 * length - first2 }
        );
        row(cells, 29);
        choices.forEach((text, i2) => {
          rule(start, start + length, y + 1);
          texts.push({ text, font: "question", x: start + length + 4, y });
          start += length + 4 + labels[i2] + 14;
        });
      } else {
        rule(start, width2, y + 1);
        const continued = Boolean(last) && width2 - start < 2.25 * inch;
        if (wrappedPrompt) {
          row([promptCell(width2)], 22 + 15 * (wrapped.length - 1), true);
          row([blank(width2)], 26, continued);
        } else {
          if (start) cells.push(promptCell(start));
          cells.push(blank(width2 - start));
          row(cells, 29, continued);
        }
        if (continued) {
          y += 26;
          rule(0, width2, y + 1);
          row([blank(width2)], 26);
        }
      }
      y += 7;
    }
    function drawSignature(captions, line) {
      const dateWidth = 1.25 * inch;
      const signWidth = width2 - dateWidth - 0.25 * inch;
      const inline = captions.length === 2 && signWidth >= 3 * inch;
      let bottom = y;
      let captionCells = [];
      captions.forEach((label2, i2) => {
        if (!inline || i2 === 0) y = bottom + 0.5 * inch;
        const left = inline && i2 === 1 ? width2 - dateWidth : 0;
        const size2 = i2 === 1 ? Math.min(width2, dateWidth) : inline ? signWidth : width2;
        rule(left, left + size2, y);
        const wrapped = wrap(label2, "caption", size2 - 2, line);
        if (inline && i2) captionCells.push({ kind: "gap", text: "", width: 0.25 * inch });
        captionCells.push({ kind: "caption", text: label2, width: size2 });
        wrapped.forEach((text, j) => {
          texts.push({ text, font: "caption", x: left + 1, y: y + 12 + j * 12 });
        });
        bottom = Math.max(bottom, y + wrapped.length * 12 + 5);
        if (!inline || i2 === 1) {
          row(captionCells.map((cell) => cell.kind === "gap" ? cell : blank(cell.width)), 36, true);
          row(captionCells, bottom - y, !inline && i2 + 1 < captions.length);
          captionCells = [];
        }
      });
      y = bottom;
    }
    let first = true;
    let gap = false;
    for (const [index, raw] of source2.split(/\r\n?|\n/).entries()) {
      const line = index + 1;
      const input = raw.trim();
      if (!input) {
        drawGrid();
        gap = y > 0;
        continue;
      }
      if (gap) {
        y += 10;
        spaceBefore = 10;
      }
      gap = false;
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(raw)) {
        throw new LayoutError(line, "Remove the unsupported control character or paste the label as plain text.");
      }
      if (input.startsWith("@width")) {
        const match = /^@width\s+(\d+(?:\.\d+)?)in(?:\s+(tight))?$/.exec(input);
        if (!first || !match || Number(match[1]) < 1 || Number(match[1]) > 12) {
          throw new LayoutError(line, "Use @width once at the top, from 1in to 12in. Try @width 6.5in.");
        }
        width2 = Number(match[1]) * inch;
        tight = Boolean(match[2]);
        first = false;
        continue;
      }
      first = false;
      const sign = /^@sign(?:\s|$)/.test(input);
      if (!sign && input.startsWith("@")) {
        throw new LayoutError(line, "Unknown command. Use @sign or @width.");
      }
      const label2 = sign ? input.slice(5).trim() : input;
      const cells = label2.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|").replace(/\s+/g, " "));
      if (sign) {
        drawGrid();
        if (cells.length > 2 || cells.some((cell) => !cell || /_{3,}/.test(cell))) {
          throw new LayoutError(line, "Use @sign followed by a caption and an optional date. Try @sign Witness | Date.");
        }
        drawSignature(cells, line);
      } else if (/_{3,}/.test(label2)) {
        drawGrid();
        const [prompt = "", ...answers] = cells[0].split(/_{3,}/).map((part) => part.trim());
        const blank2 = answers.length === 1 && !answers[0];
        const pair = answers.length === 2 && answers.every(Boolean);
        if (cells.length !== 1 || !blank2 && !pair) {
          throw new LayoutError(line, "Use a separate line for each question. End it with ___ or ___ Yes ___ No.");
        }
        drawQuestion(prompt, pair ? answers : [], line);
      } else {
        if (cells.some((cell) => !cell)) throw new LayoutError(line, "Give every box a label or remove the extra bar.");
        grid.push({ line, cells });
      }
    }
    drawGrid();
    return { width: width2, tight, height: y, lines, texts, rows };
  }

  // node_modules/fflate/esm/browser.js
  var u8 = Uint8Array;
  var u16 = Uint16Array;
  var i32 = Int32Array;
  var fleb = new u8([
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    1,
    1,
    1,
    2,
    2,
    2,
    2,
    3,
    3,
    3,
    3,
    4,
    4,
    4,
    4,
    5,
    5,
    5,
    5,
    0,
    /* unused */
    0,
    0,
    /* impossible */
    0
  ]);
  var fdeb = new u8([
    0,
    0,
    0,
    0,
    1,
    1,
    2,
    2,
    3,
    3,
    4,
    4,
    5,
    5,
    6,
    6,
    7,
    7,
    8,
    8,
    9,
    9,
    10,
    10,
    11,
    11,
    12,
    12,
    13,
    13,
    /* unused */
    0,
    0
  ]);
  var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
  var freb = function(eb, start) {
    var b = new u16(31);
    for (var i2 = 0; i2 < 31; ++i2) {
      b[i2] = start += 1 << eb[i2 - 1];
    }
    var r = new i32(b[30]);
    for (var i2 = 1; i2 < 30; ++i2) {
      for (var j = b[i2]; j < b[i2 + 1]; ++j) {
        r[j] = j - b[i2] << 5 | i2;
      }
    }
    return { b, r };
  };
  var _a = freb(fleb, 2);
  var fl = _a.b;
  var revfl = _a.r;
  fl[28] = 258, revfl[258] = 28;
  var _b = freb(fdeb, 0);
  var fd = _b.b;
  var revfd = _b.r;
  var rev = new u16(32768);
  for (i = 0; i < 32768; ++i) {
    x = (i & 43690) >> 1 | (i & 21845) << 1;
    x = (x & 52428) >> 2 | (x & 13107) << 2;
    x = (x & 61680) >> 4 | (x & 3855) << 4;
    rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
  }
  var x;
  var i;
  var hMap = (function(cd, mb, r) {
    var s = cd.length;
    var i2 = 0;
    var l = new u16(mb);
    for (; i2 < s; ++i2) {
      if (cd[i2])
        ++l[cd[i2] - 1];
    }
    var le = new u16(mb);
    for (i2 = 1; i2 < mb; ++i2) {
      le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
    }
    var co;
    if (r) {
      co = new u16(1 << mb);
      var rvb = 15 - mb;
      for (i2 = 0; i2 < s; ++i2) {
        if (cd[i2]) {
          var sv = i2 << 4 | cd[i2];
          var r_1 = mb - cd[i2];
          var v = le[cd[i2] - 1]++ << r_1;
          for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
            co[rev[v] >> rvb] = sv;
          }
        }
      }
    } else {
      co = new u16(s);
      for (i2 = 0; i2 < s; ++i2) {
        if (cd[i2]) {
          co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
        }
      }
    }
    return co;
  });
  var flt = new u8(288);
  for (i = 0; i < 144; ++i)
    flt[i] = 8;
  var i;
  for (i = 144; i < 256; ++i)
    flt[i] = 9;
  var i;
  for (i = 256; i < 280; ++i)
    flt[i] = 7;
  var i;
  for (i = 280; i < 288; ++i)
    flt[i] = 8;
  var i;
  var fdt = new u8(32);
  for (i = 0; i < 32; ++i)
    fdt[i] = 5;
  var i;
  var flm = /* @__PURE__ */ hMap(flt, 9, 0);
  var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
  var shft = function(p) {
    return (p + 7) / 8 | 0;
  };
  var slc = function(v, s, e) {
    if (s == null || s < 0)
      s = 0;
    if (e == null || e > v.length)
      e = v.length;
    return new u8(v.subarray(s, e));
  };
  var ec = [
    "unexpected EOF",
    "invalid block type",
    "invalid length/literal",
    "invalid distance",
    "stream finished",
    "no stream handler",
    ,
    // determined by compression function
    "no callback",
    "invalid UTF-8 data",
    "extra field too long",
    "date not in range 1980-2099",
    "filename too long",
    "stream finishing",
    "invalid zip data"
    // determined by unknown compression method
  ];
  var err = function(ind, msg, nt) {
    var e = new Error(msg || ec[ind]);
    e.code = ind;
    if (Error.captureStackTrace)
      Error.captureStackTrace(e, err);
    if (!nt)
      throw e;
    return e;
  };
  var wbits = function(d, p, v) {
    v <<= p & 7;
    var o = p / 8 | 0;
    d[o] |= v;
    d[o + 1] |= v >> 8;
  };
  var wbits16 = function(d, p, v) {
    v <<= p & 7;
    var o = p / 8 | 0;
    d[o] |= v;
    d[o + 1] |= v >> 8;
    d[o + 2] |= v >> 16;
  };
  var hTree = function(d, mb) {
    var t = [];
    for (var i2 = 0; i2 < d.length; ++i2) {
      if (d[i2])
        t.push({ s: i2, f: d[i2] });
    }
    var s = t.length;
    var t2 = t.slice();
    if (!s)
      return { t: et, l: 0 };
    if (s == 1) {
      var v = new u8(t[0].s + 1);
      v[t[0].s] = 1;
      return { t: v, l: 1 };
    }
    t.sort(function(a, b) {
      return a.f - b.f;
    });
    t.push({ s: -1, f: 25001 });
    var l = t[0], r = t[1], i0 = 0, i1 = 1, i22 = 2;
    t[0] = { s: -1, f: l.f + r.f, l, r };
    while (i1 != s - 1) {
      l = t[t[i0].f < t[i22].f ? i0++ : i22++];
      r = t[i0 != i1 && t[i0].f < t[i22].f ? i0++ : i22++];
      t[i1++] = { s: -1, f: l.f + r.f, l, r };
    }
    var maxSym = t2[0].s;
    for (var i2 = 1; i2 < s; ++i2) {
      if (t2[i2].s > maxSym)
        maxSym = t2[i2].s;
    }
    var tr = new u16(maxSym + 1);
    var mbt = ln(t[i1 - 1], tr, 0);
    if (mbt > mb) {
      var i2 = 0, dt = 0;
      var lft = mbt - mb, cst = 1 << lft;
      t2.sort(function(a, b) {
        return tr[b.s] - tr[a.s] || a.f - b.f;
      });
      for (; i2 < s; ++i2) {
        var i2_1 = t2[i2].s;
        if (tr[i2_1] > mb) {
          dt += cst - (1 << mbt - tr[i2_1]);
          tr[i2_1] = mb;
        } else
          break;
      }
      dt >>= lft;
      while (dt > 0) {
        var i2_2 = t2[i2].s;
        if (tr[i2_2] < mb)
          dt -= 1 << mb - tr[i2_2]++ - 1;
        else
          ++i2;
      }
      for (; i2 >= 0 && dt; --i2) {
        var i2_3 = t2[i2].s;
        if (tr[i2_3] == mb) {
          --tr[i2_3];
          ++dt;
        }
      }
      mbt = mb;
    }
    return { t: new u8(tr), l: mbt };
  };
  var ln = function(n, l, d) {
    return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
  };
  var lc = function(c) {
    var s = c.length;
    while (s && !c[--s])
      ;
    var cl = new u16(++s);
    var cli = 0, cln = c[0], cls = 1;
    var w = function(v) {
      cl[cli++] = v;
    };
    for (var i2 = 1; i2 <= s; ++i2) {
      if (c[i2] == cln && i2 != s)
        ++cls;
      else {
        if (!cln && cls > 2) {
          for (; cls > 138; cls -= 138)
            w(32754);
          if (cls > 2) {
            w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
            cls = 0;
          }
        } else if (cls > 3) {
          w(cln), --cls;
          for (; cls > 6; cls -= 6)
            w(8304);
          if (cls > 2)
            w(cls - 3 << 5 | 8208), cls = 0;
        }
        while (cls--)
          w(cln);
        cls = 1;
        cln = c[i2];
      }
    }
    return { c: cl.subarray(0, cli), n: s };
  };
  var clen = function(cf, cl) {
    var l = 0;
    for (var i2 = 0; i2 < cl.length; ++i2)
      l += cf[i2] * cl[i2];
    return l;
  };
  var wfblk = function(out, pos, dat) {
    var s = dat.length;
    var o = shft(pos + 2);
    out[o] = s & 255;
    out[o + 1] = s >> 8;
    out[o + 2] = out[o] ^ 255;
    out[o + 3] = out[o + 1] ^ 255;
    for (var i2 = 0; i2 < s; ++i2)
      out[o + i2 + 4] = dat[i2];
    return (o + 4 + s) * 8;
  };
  var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
    wbits(out, p++, final);
    ++lf[256];
    var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
    var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
    var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
    var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
    var lcfreq = new u16(19);
    for (var i2 = 0; i2 < lclt.length; ++i2)
      ++lcfreq[lclt[i2] & 31];
    for (var i2 = 0; i2 < lcdt.length; ++i2)
      ++lcfreq[lcdt[i2] & 31];
    var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
    var nlcc = 19;
    for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
      ;
    var flen = bl + 5 << 3;
    var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
    var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
    if (bs >= 0 && flen <= ftlen && flen <= dtlen)
      return wfblk(out, p, dat.subarray(bs, bs + bl));
    var lm, ll, dm, dl;
    wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
    if (dtlen < ftlen) {
      lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
      var llm = hMap(lct, mlcb, 0);
      wbits(out, p, nlc - 257);
      wbits(out, p + 5, ndc - 1);
      wbits(out, p + 10, nlcc - 4);
      p += 14;
      for (var i2 = 0; i2 < nlcc; ++i2)
        wbits(out, p + 3 * i2, lct[clim[i2]]);
      p += 3 * nlcc;
      var lcts = [lclt, lcdt];
      for (var it = 0; it < 2; ++it) {
        var clct = lcts[it];
        for (var i2 = 0; i2 < clct.length; ++i2) {
          var len = clct[i2] & 31;
          wbits(out, p, llm[len]), p += lct[len];
          if (len > 15)
            wbits(out, p, clct[i2] >> 5 & 127), p += clct[i2] >> 12;
        }
      }
    } else {
      lm = flm, ll = flt, dm = fdm, dl = fdt;
    }
    for (var i2 = 0; i2 < li; ++i2) {
      var sym = syms[i2];
      if (sym > 255) {
        var len = sym >> 18 & 31;
        wbits16(out, p, lm[len + 257]), p += ll[len + 257];
        if (len > 7)
          wbits(out, p, sym >> 23 & 31), p += fleb[len];
        var dst = sym & 31;
        wbits16(out, p, dm[dst]), p += dl[dst];
        if (dst > 3)
          wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
      } else {
        wbits16(out, p, lm[sym]), p += ll[sym];
      }
    }
    wbits16(out, p, lm[256]);
    return p + ll[256];
  };
  var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
  var et = /* @__PURE__ */ new u8(0);
  var dflt = function(dat, lvl, plvl, pre, post, st) {
    var s = st.z || dat.length;
    var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
    var w = o.subarray(pre, o.length - post);
    var lst = st.l;
    var pos = (st.r || 0) & 7;
    if (lvl) {
      if (pos)
        w[0] = st.r >> 3;
      var opt = deo[lvl - 1];
      var n = opt >> 13, c = opt & 8191;
      var msk_1 = (1 << plvl) - 1;
      var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
      var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
      var hsh = function(i3) {
        return (dat[i3] ^ dat[i3 + 1] << bs1_1 ^ dat[i3 + 2] << bs2_1) & msk_1;
      };
      var syms = new i32(25e3);
      var lf = new u16(288), df = new u16(32);
      var lc_1 = 0, eb = 0, i2 = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
      for (; i2 + 2 < s; ++i2) {
        var hv = hsh(i2);
        var imod = i2 & 32767, pimod = head[hv];
        prev[imod] = pimod;
        head[hv] = imod;
        if (wi <= i2) {
          var rem = s - i2;
          if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
            pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i2 - bs, pos);
            li = lc_1 = eb = 0, bs = i2;
            for (var j = 0; j < 286; ++j)
              lf[j] = 0;
            for (var j = 0; j < 30; ++j)
              df[j] = 0;
          }
          var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
          if (rem > 2 && hv == hsh(i2 - dif)) {
            var maxn = Math.min(n, rem) - 1;
            var maxd = Math.min(32767, i2);
            var ml = Math.min(258, rem);
            while (dif <= maxd && --ch_1 && imod != pimod) {
              if (dat[i2 + l] == dat[i2 + l - dif]) {
                var nl = 0;
                for (; nl < ml && dat[i2 + nl] == dat[i2 + nl - dif]; ++nl)
                  ;
                if (nl > l) {
                  l = nl, d = dif;
                  if (nl > maxn)
                    break;
                  var mmd = Math.min(dif, nl - 2);
                  var md = 0;
                  for (var j = 0; j < mmd; ++j) {
                    var ti = i2 - dif + j & 32767;
                    var pti = prev[ti];
                    var cd = ti - pti & 32767;
                    if (cd > md)
                      md = cd, pimod = ti;
                  }
                }
              }
              imod = pimod, pimod = prev[imod];
              dif += imod - pimod & 32767;
            }
          }
          if (d) {
            syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
            var lin = revfl[l] & 31, din = revfd[d] & 31;
            eb += fleb[lin] + fdeb[din];
            ++lf[257 + lin];
            ++df[din];
            wi = i2 + l;
            ++lc_1;
          } else {
            syms[li++] = dat[i2];
            ++lf[dat[i2]];
          }
        }
      }
      for (i2 = Math.max(i2, wi); i2 < s; ++i2) {
        syms[li++] = dat[i2];
        ++lf[dat[i2]];
      }
      pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i2 - bs, pos);
      if (!lst) {
        st.r = pos & 7 | w[pos / 8 | 0] << 3;
        pos -= 7;
        st.h = head, st.p = prev, st.i = i2, st.w = wi;
      }
    } else {
      for (var i2 = st.w || 0; i2 < s + lst; i2 += 65535) {
        var e = i2 + 65535;
        if (e >= s) {
          w[pos / 8 | 0] = lst;
          e = s;
        }
        pos = wfblk(w, pos + 1, dat.subarray(i2, e));
      }
      st.i = s;
    }
    return slc(o, 0, pre + shft(pos) + post);
  };
  var crct = /* @__PURE__ */ (function() {
    var t = new Int32Array(256);
    for (var i2 = 0; i2 < 256; ++i2) {
      var c = i2, k = 9;
      while (--k)
        c = (c & 1 && -306674912) ^ c >>> 1;
      t[i2] = c;
    }
    return t;
  })();
  var crc = function() {
    var c = -1;
    return {
      p: function(d) {
        var cr = c;
        for (var i2 = 0; i2 < d.length; ++i2)
          cr = crct[cr & 255 ^ d[i2]] ^ cr >>> 8;
        c = cr;
      },
      d: function() {
        return ~c;
      }
    };
  };
  var dopt = function(dat, opt, pre, post, st) {
    if (!st) {
      st = { l: 1 };
      if (opt.dictionary) {
        var dict = opt.dictionary.subarray(-32768);
        var newDat = new u8(dict.length + dat.length);
        newDat.set(dict);
        newDat.set(dat, dict.length);
        dat = newDat;
        st.w = dict.length;
      }
    }
    return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
  };
  var mrg = function(a, b) {
    var o = {};
    for (var k in a)
      o[k] = a[k];
    for (var k in b)
      o[k] = b[k];
    return o;
  };
  var wbytes = function(d, b, v) {
    for (; v; ++b)
      d[b] = v, v >>>= 8;
  };
  function deflateSync(data, opts) {
    return dopt(data, opts || {}, 0, 0);
  }
  var fltn = function(d, p, t, o) {
    for (var k in d) {
      var val = d[k], n = p + k, op = o;
      if (Array.isArray(val))
        op = mrg(o, val[1]), val = val[0];
      if (ArrayBuffer.isView(val))
        t[n] = [val, op];
      else {
        t[n += "/"] = [new u8(0), op];
        fltn(val, n, t, o);
      }
    }
  };
  var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
  var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
  var tds = 0;
  try {
    td.decode(et, { stream: true });
    tds = 1;
  } catch (e) {
  }
  function strToU8(str, latin1) {
    if (latin1) {
      var ar_1 = new u8(str.length);
      for (var i2 = 0; i2 < str.length; ++i2)
        ar_1[i2] = str.charCodeAt(i2);
      return ar_1;
    }
    if (te)
      return te.encode(str);
    var l = str.length;
    var ar = new u8(str.length + (str.length >> 1));
    var ai = 0;
    var w = function(v) {
      ar[ai++] = v;
    };
    for (var i2 = 0; i2 < l; ++i2) {
      if (ai + 5 > ar.length) {
        var n = new u8(ai + 8 + (l - i2 << 1));
        n.set(ar);
        ar = n;
      }
      var c = str.charCodeAt(i2);
      if (c < 128 || latin1)
        w(c);
      else if (c < 2048)
        w(192 | c >> 6), w(128 | c & 63);
      else if (c > 55295 && c < 57344)
        c = 65536 + (c & 1023 << 10) | str.charCodeAt(++i2) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
      else
        w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
    }
    return slc(ar, 0, ai);
  }
  var exfl = function(ex) {
    var le = 0;
    if (ex) {
      for (var k in ex) {
        var l = ex[k].length;
        if (l > 65535)
          err(9);
        le += l + 4;
      }
    }
    return le;
  };
  var wzh = function(d, b, f, fn, u, c, ce, co) {
    var fl2 = fn.length, ex = f.extra, col = co && co.length;
    var exl = exfl(ex);
    wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
    if (ce != null)
      d[b++] = 20, d[b++] = f.os;
    d[b] = 20, b += 2;
    d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
    d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
    var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
    if (y < 0 || y > 119)
      err(10);
    wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
    if (c != -1) {
      wbytes(d, b, f.crc);
      wbytes(d, b + 4, c < 0 ? -c - 2 : c);
      wbytes(d, b + 8, f.size);
    }
    wbytes(d, b + 12, fl2);
    wbytes(d, b + 14, exl), b += 16;
    if (ce != null) {
      wbytes(d, b, col);
      wbytes(d, b + 6, f.attrs);
      wbytes(d, b + 10, ce), b += 14;
    }
    d.set(fn, b);
    b += fl2;
    if (exl) {
      for (var k in ex) {
        var exf = ex[k], l = exf.length;
        wbytes(d, b, +k);
        wbytes(d, b + 2, l);
        d.set(exf, b + 4), b += 4 + l;
      }
    }
    if (col)
      d.set(co, b), b += col;
    return b;
  };
  var wzf = function(o, b, c, d, e) {
    wbytes(o, b, 101010256);
    wbytes(o, b + 8, c);
    wbytes(o, b + 10, c);
    wbytes(o, b + 12, d);
    wbytes(o, b + 16, e);
  };
  function zipSync(data, opts) {
    if (!opts)
      opts = {};
    var r = {};
    var files = [];
    fltn(data, "", r, opts);
    var o = 0;
    var tot = 0;
    for (var fn in r) {
      var _a2 = r[fn], file2 = _a2[0], p = _a2[1];
      var compression = p.level == 0 ? 0 : 8;
      var f = strToU8(fn), s = f.length;
      var com = p.comment, m = com && strToU8(com), ms = m && m.length;
      var exl = exfl(p.extra);
      if (s > 65535)
        err(11);
      var d = compression ? deflateSync(file2, p) : file2, l = d.length;
      var c = crc();
      c.p(file2);
      files.push(mrg(p, {
        size: file2.length,
        crc: c.d(),
        c: d,
        f,
        m,
        u: s != fn.length || m && com.length != ms,
        o,
        compression
      }));
      o += 30 + s + exl + l;
      tot += 76 + 2 * (s + exl) + (ms || 0) + l;
    }
    var out = new u8(tot + 22), oe = o, cdl = tot - o;
    for (var i2 = 0; i2 < files.length; ++i2) {
      var f = files[i2];
      wzh(out, f.o, f, f.f, f.u, f.c.length);
      var badd = 30 + f.f.length + exfl(f.extra);
      out.set(f.c, f.o + badd);
      wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
    }
    wzf(out, o, files.length, cdl, oe);
    return out;
  }

  // src/tables.ts
  function escapeText(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }
  var twips = (points) => Math.round(points * 20);
  function columns(cells) {
    let x2 = 0;
    return cells.map((cell) => {
      const left = twips(x2);
      x2 += cell.width;
      return twips(x2) - left;
    });
  }
  function tables(rows) {
    const result = [];
    for (const row of rows) {
      const widths = columns(row.cells);
      const boxes = row.cells[0].kind === "box";
      const last = result.at(-1);
      if (last && !row.spaceBefore && last.boxes === boxes && widths.length === last.widths.length && widths.every((value, i2) => value === last.widths[i2])) {
        last.rows.push(row);
      } else {
        result.push({ rows: [row], widths, boxes, spaceBefore: row.spaceBefore });
      }
    }
    return result;
  }

  // src/docx.ts
  var mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  var declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  var relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
  var office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  function textStyle(font, size2) {
    return `<w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:color w:val="000000"/><w:sz w:val="${size2 * 2}"/>`;
  }
  function paragraph(text, style, keepNext, indent) {
    return `<w:p><w:pPr>${keepNext ? "<w:keepNext/>" : ""}<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
    ${indent ? '<w:ind w:left="80"/>' : ""}
    <w:rPr>${style}</w:rPr></w:pPr><w:r><w:rPr>${style}</w:rPr><w:t xml:space="preserve">${escapeText(text)}</w:t></w:r></w:p>`;
  }
  function border(edge) {
    return `<w:${edge} w:val="single" w:sz="4" w:color="000000"/>`;
  }
  function cellXML(cell, width2, keepNext) {
    const { kind } = cell;
    const box = kind === "box";
    const top = box || kind === "caption";
    const style = top ? textStyle("Arial", 10) : textStyle("Georgia", 12);
    const borders = box ? ["top", "left", "bottom", "right"].map(border).join("") : kind === "line" ? border("bottom") : "";
    const left = kind === "option" ? 80 : 0;
    const right = box ? 100 : 0;
    return `<w:tc><w:tcPr><w:tcW w:w="${width2}" w:type="dxa"/>
    ${borders ? "<w:tcBorders>" + borders + "</w:tcBorders>" : ""}
    <w:tcMar><w:top w:w="${top ? 32 : 0}" w:type="dxa"/><w:left w:w="${left}" w:type="dxa"/>
      <w:bottom w:w="0" w:type="dxa"/><w:right w:w="${right}" w:type="dxa"/></w:tcMar>
    <w:vAlign w:val="${top ? "top" : "bottom"}"/></w:tcPr>
    ${paragraph(cell.text, style, keepNext, box)}${box ? paragraph("", style, keepNext, true) : ""}</w:tc>`;
  }
  function tableXML(rows, widths) {
    const total = widths.reduce((a, b) => a + b, 0);
    const grid = widths.map((width2) => `<w:gridCol w:w="${width2}"/>`).join("");
    const body = rows.map((row) => {
      const cells = row.cells.map((cell, i2) => cellXML(cell, widths[i2], row.keepNext)).join("");
      const height = row.height - (row.cells.some((cell) => cell.kind === "line") ? 1 : 0);
      return `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${twips(height)}" w:hRule="atLeast"/></w:trPr>${cells}</w:tr>`;
    }).join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="left"/>
    <w:tblInd w:w="0" w:type="dxa"/><w:tblLayout w:type="fixed"/>
    <w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar>
    </w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
  }
  function spacer(height, keepNext = false) {
    return `<w:p><w:pPr>${keepNext ? "<w:keepNext/>" : ""}<w:spacing w:before="0" w:after="0" w:line="${twips(height)}" w:lineRule="exact"/>
    <w:rPr><w:sz w:val="2"/></w:rPr></w:pPr>
    <w:r><w:rPr><w:sz w:val="2"/></w:rPr><w:t xml:space="preserve"> </w:t></w:r></w:p>`;
  }
  function documentXML({ rows, width: width2 }) {
    const landscape = width2 > 468;
    const pageWidth = width2 > 648 ? 1008 : landscape ? 792 : 612;
    const pageHeight = landscape ? 612 : 792;
    const parts = [];
    if (!rows.length) throw new Error("Add a row before exporting.");
    if (rows.some((row) => row.height > pageHeight - 144)) {
      throw new Error("One label is taller than a page. Split it into shorter rows.");
    }
    const groups = tables(rows);
    for (const [i2, group] of groups.entries()) {
      const last = groups[i2 - 1];
      if (last && (group.spaceBefore || !group.boxes || !last.boxes)) {
        parts.push(spacer(group.spaceBefore || 1, last.rows.at(-1).keepNext));
      }
      parts.push(tableXML(group.rows, group.widths));
    }
    parts.push(spacer(1));
    return `<w:document xmlns:w="${word}"><w:body>${parts.join("")}
    <w:sectPr><w:pgSz w:w="${twips(pageWidth)}" w:h="${twips(pageHeight)}"${landscape ? ' w:orient="landscape"' : ""}/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr></w:body></w:document>`;
  }
  function editableDocx(plan) {
    const xml = (content) => strToU8(declaration + content);
    const archive = zipSync({
      "[Content_Types].xml": xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
      </Types>`),
      "_rels/.rels": xml(`<Relationships xmlns="${relationships}">
      <Relationship Id="rId1" Type="${office}/officeDocument" Target="word/document.xml"/>
      </Relationships>`),
      "word/document.xml": xml(documentXML(plan))
    });
    return new Blob([archive], { type: mime });
  }

  // src/clipboard.ts
  var LabelTooWide = class extends Error {
  };
  function clipboardRows(rows) {
    const result = [];
    for (let i2 = 0; i2 < rows.length; i2++) {
      const row = rows[i2];
      const next = rows[i2 + 1];
      if (next?.cells[0]?.kind === "caption") {
        result.push({ ...next, height: row.height + next.height, spaceBefore: row.spaceBefore });
        i2++;
      } else {
        result.push(row);
      }
    }
    return result;
  }
  function plainText({ rows }) {
    const lines = [];
    for (const row of clipboardRows(rows)) {
      if (row.spaceBefore) lines.push("");
      const fields = row.cells.map((cell) => {
        if (cell.kind === "gap") return "";
        const spaces = Math.floor(cell.width / 7);
        if (cell.kind === "line") return "_".repeat(Math.max(3, spaces));
        if (cell.kind === "box" || cell.kind === "caption") {
          return cell.text + " " + "_".repeat(Math.max(4, spaces - cell.text.length - 2));
        }
        return cell.text;
      });
      const kind = row.cells[0].kind;
      lines.push(fields.filter(Boolean).join(kind === "box" || kind === "caption" ? "	" : " "));
    }
    return lines.join("\n");
  }
  function label(cell, measure) {
    const body = cell.kind === "prompt" || cell.kind === "option" || cell.kind === "line";
    const family = body ? "Times New Roman, serif" : "Arial, sans-serif";
    const size2 = body ? 14 : 12;
    let font = size2 + "px " + family;
    if (!cell.text) return { font, content: "&nbsp;" };
    const available = cell.width - (cell.kind === "box" ? 10 : 6);
    const words = cell.text.split(" ");
    const widest = words.reduce((w, word2) => Math.max(w, measure(word2, font)), 0);
    if (widest > available) {
      const smaller = Math.floor(size2 * available / widest);
      if (smaller < 8) throw new LabelTooWide("This label is too wide to paste as a table.");
      font = smaller + "px " + family;
    }
    const lines = [];
    let current = "";
    for (const word2 of words) {
      const next = current ? current + " " + word2 : word2;
      if (current && measure(next, font) > available) {
        lines.push(current);
        current = word2;
      } else {
        current = next;
      }
    }
    lines.push(current);
    const literal = /^[\p{Cf}\s]*[=+'@−\p{N}\p{Sc}.,(-]|^(true|false)$/iu.test(cell.text);
    return { font, content: (literal ? "&#xFEFF;" : "") + lines.map(escapeText).join("<br>") };
  }
  var border2 = "0.5pt solid #000";
  var columnWidth = 6.5 * 72;
  var pixels = (points) => Number(points.toFixed(2)) + "px";
  function cellHTML(cell, percent, height, measure) {
    const box = cell.kind === "box";
    const { font, content } = label(cell, measure);
    const top = box || cell.kind === "caption";
    const edges = box ? `border:${border2};` : "border:0;" + (cell.kind === "line" ? `border-bottom:${border2};` : "");
    const padding = box ? "1pt 4pt" : cell.kind === "option" ? "0 0 0 3pt" : "0";
    const style = `width:${pixels(cell.width)};height:${height}pt;padding:${padding};${edges}vertical-align:${top ? "top" : "bottom"}`;
    const room = box ? "<br><br>&#xFEFF;" : "";
    const signing = cell.kind === "caption" ? `<p style="margin:0;font:12px Arial;color:#000;border-bottom:${border2}">&#xFEFF;<br><br>&#xFEFF;</p>` : "";
    return `<td width="${percent}%" style="${style}">${signing}<p style="margin:0;font:${font};color:#000">${content}${room}</p></td>`;
  }
  function rowHTML(row, measure, scale, percents) {
    return "<tr>" + row.cells.map((cell, i2) => {
      const sized = { ...cell, width: cell.width * scale };
      return cellHTML(sized, percents[i2], row.height, measure);
    }).join("") + "</tr>";
  }
  function editableHTML({ rows }, measure) {
    return tables(clipboardRows(rows)).map((table) => {
      const total = table.widths.reduce((a, b) => a + b, 0);
      const width2 = Math.min(total / 20, columnWidth);
      const scale = width2 / (total / 20);
      const percent = Math.round(100 * width2 / columnWidth);
      let x2 = 0;
      const percents = table.widths.map((value) => {
        const left = Math.round(100 * x2 / total);
        x2 += value;
        return Math.round(100 * x2 / total) - left;
      });
      const space = table.spaceBefore ? '<p style="margin:0;font:7pt Arial">&nbsp;</p>' : "";
      const style = `border-collapse:collapse;table-layout:fixed;width:${pixels(width2)};color:#000`;
      const body = table.rows.map((row) => rowHTML(row, measure, scale, percents)).join("");
      return `${space}<table cellspacing="0" cellpadding="0" border="0" width="${percent}%" style="${style}">${body}</table>`;
    }).join("");
  }
  async function copyEditable(plan) {
    const text = plainText(plan);
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx && navigator.clipboard?.write && typeof ClipboardItem !== "undefined" && (!ClipboardItem.supports || ClipboardItem.supports("text/html"))) {
      try {
        const html2 = editableHTML(plan, (value, font) => {
          ctx.font = font;
          return ctx.measureText(value).width;
        });
        await navigator.clipboard.write([new ClipboardItem({
          "text/html": new Blob([html2], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" })
        })]);
        return "formatted";
      } catch (error) {
        if (!(error instanceof LabelTooWide || error instanceof DOMException && error.name === "NotSupportedError")) throw error;
      }
    }
    await navigator.clipboard.writeText(text);
    return "plain";
  }

  // src/png.ts
  function crc32(bytes) {
    let crc2 = 4294967295;
    for (const byte of bytes) {
      crc2 ^= byte;
      for (let bit = 0; bit < 8; bit++) {
        crc2 = crc2 >>> 1 ^ (crc2 & 1 ? 3988292384 : 0);
      }
    }
    return (crc2 ^ 4294967295) >>> 0;
  }
  function densityChunk(dpi2) {
    const ppm = Math.round(dpi2 / 0.0254);
    if (!Number.isInteger(ppm) || ppm < 1 || ppm > 4294967295) {
      throw new RangeError("Invalid PNG density");
    }
    const chunk = new Uint8Array(21);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, 9);
    chunk.set(new TextEncoder().encode("pHYs"), 4);
    view.setUint32(8, ppm);
    view.setUint32(12, ppm);
    chunk[16] = 1;
    view.setUint32(17, crc32(chunk.subarray(4, 17)));
    return chunk;
  }
  function withDensity(png2, dpi2 = 300) {
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (signature.some((byte, i2) => png2[i2] !== byte)) throw new Error("Expected a PNG image");
    const view = new DataView(png2.buffer, png2.byteOffset, png2.byteLength);
    const parts = [png2.subarray(0, 8)];
    let inserted = false;
    let type = "";
    for (let i2 = 8; i2 < png2.length; ) {
      if (i2 + 12 > png2.length) throw new Error("Truncated PNG chunk");
      const end = i2 + 12 + view.getUint32(i2);
      if (end > png2.length) throw new Error("Truncated PNG data");
      type = String.fromCharCode(...png2.subarray(i2 + 4, i2 + 8));
      if (i2 === 8 && type !== "IHDR") throw new Error("Missing PNG header");
      if (!inserted && type === "IDAT") {
        parts.push(densityChunk(dpi2));
        inserted = true;
      }
      if (type !== "pHYs") parts.push(png2.subarray(i2, end));
      i2 = end;
    }
    if (!inserted || type !== "IEND") throw new Error("Incomplete PNG image");
    const result = new Uint8Array(parts.reduce((size2, part) => size2 + part.length, 0));
    let offset = 0;
    for (const part of parts) {
      result.set(part, offset);
      offset += part.length;
    }
    return result;
  }

  // src/render.ts
  var fonts = {
    grid: '10px "Source Sans"',
    question: '12px "Source Serif"',
    caption: '10px "Source Sans"'
  };
  async function loadFonts() {
    for (const font of new Set(Object.values(fonts))) {
      if (!(await document.fonts.load(font)).length) throw new Error("Missing font");
    }
  }
  var dpi = 300;
  var pointsPerInch = 72;
  function measureSection(source2) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    return layout(source2, (text, font) => {
      ctx.font = fonts[font];
      return ctx.measureText(text).width;
    });
  }
  function render(plan, calibrate2, preview) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    const width2 = plan.width / pointsPerInch;
    const height = (plan.height + (calibrate2 ? 24 : 0)) / pointsPerInch;
    const pixels2 = Math.round(width2 * dpi);
    const rows = Math.ceil(height * dpi);
    if (pixels2 * rows > 16e6 || rows > 16384) {
      throw new Error("This section is too tall for a single picture. Try an editable export or split it into shorter sections.");
    }
    const scale = preview ? preview.pixels / preview.originalWidth : 1;
    canvas.width = preview?.pixels ?? pixels2;
    canvas.height = Math.max(1, Math.round(rows * scale));
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const verticalScale = canvas.height / rows * dpi / pointsPerInch;
    ctx.scale(scale * pixels2 / plan.width, verticalScale);
    ctx.lineWidth = Math.max(0.5, 0.75 / verticalScale);
    ctx.strokeStyle = ctx.fillStyle = "#000";
    ctx.lineCap = "square";
    ctx.beginPath();
    for (const line of plan.lines) {
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
    }
    ctx.stroke();
    for (const item of plan.texts) {
      ctx.font = fonts[item.font];
      ctx.fillText(item.text, item.x, item.y);
    }
    if (calibrate2) {
      const at = plan.height + 15;
      ctx.beginPath();
      ctx.moveTo(0.25, at);
      ctx.lineTo(71.75, at);
      for (const x2 of [0.25, 71.75]) {
        ctx.moveTo(x2, at - 3);
        ctx.lineTo(x2, at + 3);
      }
      ctx.stroke();
      if (plan.width >= 144) {
        ctx.font = fonts.caption;
        ctx.fillText("1 inch", 78, at + 3);
      }
    }
    const description = plan.texts.map((item) => item.text).join(" · ");
    return { width: width2, height, canvas, description };
  }
  async function encode(canvas) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Could not prepare the picture. Try a shorter section.");
    const bytes = withDensity(new Uint8Array(await blob.arrayBuffer()), dpi);
    return new Blob([bytes], { type: "image/png" });
  }
  function fitColumn(section) {
    const sheet = document.createElement("canvas");
    sheet.width = 6.5 * dpi;
    sheet.height = section.height;
    if (sheet.width * sheet.height > 16e6) {
      throw new Error("Section too tall. Turn off column padding or split the section.");
    }
    const ctx = sheet.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not create the wider picture.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.drawImage(section, 0, 0);
    return sheet;
  }
  async function clipboardHTML(picture2, canvas) {
    const source2 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(picture2);
    });
    const w = canvas.width / dpi;
    const h = canvas.height / dpi;
    const html2 = `<img src="${source2}" width="${Math.round(96 * w)}" height="${Math.round(96 * h)}" style="width:${72 * w}pt;height:${72 * h}pt">`;
    return new Blob([html2], { type: "text/html" });
  }

  // src/app.ts
  var root = document.getElementById("form-maker");
  var get = (id) => root.querySelector("#" + id);
  var source = get("source");
  var sample = get("sample");
  var width = get("width");
  var calibrate = get("calibrate");
  var pad = get("pad");
  var copy = get("copy");
  var copyText = get("copy-editable");
  var png = get("png");
  var docx = get("docx");
  var paper = get("paper");
  var notice = get("notice");
  var status = get("status");
  var editorError = get("editor-error");
  var editorStatus = get("editor-status");
  var size = get("size");
  var file = get("file");
  var guide = get("guide");
  var numbers = get("numbers");
  var picture;
  var printCanvas;
  var pictureWidth = 0;
  var pictureHint = "";
  var editable;
  var html;
  var revision = 0;
  var pendingFrame;
  var ready = false;
  var errorLine = 0;
  var params = new URLSearchParams(location.search);
  var requestedSample = params.get("sample");
  if (requestedSample && Object.hasOwn(samples, requestedSample)) sample.value = requestedSample;
  calibrate.checked = params.get("calibrate") === "1";
  source.value = samples[sample.value];
  var requestedWidth = Number(params.get("width"));
  if (requestedWidth >= 1 && requestedWidth <= 12) changeWidth(requestedWidth, params.get("pad") === "0");
  var currentSample = sample.value;
  var fileName = currentSample;
  var openedSource = source.value;
  function changeWidth(inches, tight) {
    const line = "@width " + inches + "in" + (tight ? " tight" : "");
    source.value = /^\s*@width\b[^\n]*/.test(source.value) ? source.value.replace(/^\s*@width\b[^\n]*/, line) : line + "\n" + source.value;
  }
  function display(value) {
    return String(Number(value.toFixed(2)));
  }
  function sourceWidth() {
    const text = source.value.trimStart();
    if (!/^@width\b/.test(text)) return "6.5";
    return text.match(/^@width[^\S\n]+(\d+(?:\.\d+)?)in\b/)?.[1] ?? "";
  }
  function drawRuler(inches, pixels2) {
    const ruler = get("ruler");
    ruler.style.setProperty("--tick", 100 / inches / 8 + "%");
    ruler.replaceChildren();
    const tick = (fraction, label2) => {
      const mark = document.createElement("span");
      mark.style.left = 100 * fraction + "%";
      mark.textContent = label2;
      ruler.append(mark);
    };
    const limit = inches - 32 * inches / pixels2;
    for (let i2 = 0; i2 <= limit; i2++) tick(i2 / inches, String(i2));
    tick(1, display(inches) + " in");
  }
  function lineNumbers() {
    if (!source.clientWidth) return;
    const lines = source.value.split("\n");
    if (lines.length > 500 || source.value.length > 64e3) {
      numbers.replaceChildren();
      return;
    }
    const mirror = get("measure");
    mirror.style.width = source.clientWidth + "px";
    mirror.replaceChildren(...lines.map((line) => {
      const text = document.createElement("div");
      text.textContent = line || " ";
      return text;
    }));
    const marks = Array.from(mirror.children, (el, i2) => {
      const mark = document.createElement("div");
      mark.textContent = String(i2 + 1);
      if (i2 + 1 === errorLine) mark.className = "issue";
      mark.style.height = el.getBoundingClientRect().height + "px";
      return mark;
    });
    numbers.replaceChildren(...marks);
    numbers.style.transform = "translateY(" + -source.scrollTop + "px)";
  }
  source.addEventListener("scroll", () => {
    numbers.style.transform = "translateY(" + -source.scrollTop + "px)";
  });
  new ResizeObserver(lineNumbers).observe(source);
  function resizePreview() {
    if (!printCanvas || !editable || !paper.clientWidth) return;
    const pixels2 = Math.min(printCanvas.width, Math.round(paper.clientWidth * window.devicePixelRatio));
    if (paper.querySelector("canvas")?.width === pixels2) return;
    drawRuler(pictureWidth, paper.clientWidth);
    const preview = pixels2 === printCanvas.width ? printCanvas : render(editable, calibrate.checked, { pixels: pixels2, originalWidth: printCanvas.width }).canvas;
    paper.replaceChildren(preview);
  }
  new ResizeObserver(() => requestAnimationFrame(resizePreview)).observe(paper);
  function feedback(text) {
    status.textContent = editorStatus.textContent = text;
  }
  function message(text, error = true) {
    get("sheet").hidden = true;
    notice.hidden = false;
    notice.classList.toggle("error", error);
    editorError.hidden = !error;
    if (notice.textContent !== text) notice.textContent = text;
    const problem = error ? text : "";
    if (editorError.textContent !== problem) editorError.textContent = problem;
  }
  function invalidate() {
    ++revision;
    picture = html = void 0;
    pictureHint = "";
    editable = void 0;
    copy.disabled = png.disabled = docx.disabled = copyText.disabled = true;
    feedback("");
  }
  function scheduleRefresh() {
    if (pendingFrame !== void 0) return;
    invalidate();
    pendingFrame = requestAnimationFrame(refresh);
  }
  async function refresh() {
    if (pendingFrame !== void 0) {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = void 0;
    } else {
      invalidate();
    }
    const current = revision;
    errorLine = 0;
    size.textContent = "";
    printCanvas = void 0;
    paper.replaceChildren();
    get("pad-option").hidden = true;
    get("edited").hidden = source.value === openedSource;
    const count = source.value.split("\n").length;
    get("count").textContent = count + (count === 1 ? " line" : " lines");
    if (!ready) return;
    source.removeAttribute("aria-invalid");
    try {
      if (source.value.length > 64e3 || count > 500) {
        throw new LayoutError(0, "This section is too long. Split it into smaller sections.");
      }
      if (document.activeElement !== width) width.value = sourceWidth();
      width.step = Number.isInteger(width.valueAsNumber * 4) ? "0.25" : "any";
      if (width.validity.valid) width.removeAttribute("aria-invalid");
      else width.setAttribute("aria-invalid", "true");
      const plan = measureSection(source.value);
      pad.checked = !plan.tight;
      if (!plan.height) {
        message("Type a label or insert a row to start your section.", false);
        return;
      }
      editable = plan;
      docx.disabled = copyText.disabled = false;
      const narrow = plan.width / 72 < 6.5;
      get("pad-option").hidden = !narrow;
      const view = render(plan, calibrate.checked);
      const padded = narrow && pad.checked;
      const output = padded ? fitColumn(view.canvas) : view.canvas;
      paper.setAttribute("role", "img");
      paper.setAttribute("aria-label", view.description);
      notice.hidden = editorError.hidden = true;
      notice.textContent = editorError.textContent = "";
      get("sheet").hidden = false;
      pictureWidth = padded ? 6.5 : view.width;
      printCanvas = output;
      resizePreview();
      size.textContent = display(view.width) + " × " + display(view.height) + " in" + (padded ? " · 6.5 in picture" : " · 300 ppi");
      if (view.height > 9) {
        pictureHint = "For Letter with one-inch margins, split this tall picture or use Editable DOCX.";
      } else if (view.width > 6.5) {
        pictureHint = "Use a document column at least " + sourceWidth() + " inches wide.";
      } else if (view.height > 6.5 || narrow && !padded) {
        pictureHint = "In Pages, set the picture width to " + (padded ? "6.5" : sourceWidth()) + " in under Arrange → Size.";
      }
      status.textContent = pictureHint;
      picture = encode(output);
      if (narrow && !padded) {
        html = picture.then((blob) => clipboardHTML(blob, output));
        html.catch(() => {
          if (current === revision) html = void 0;
        });
      }
      copy.disabled = false;
      await picture;
      if (current !== revision) return;
      png.disabled = false;
    } catch (error) {
      if (current !== revision) return;
      picture = void 0;
      copy.disabled = png.disabled = true;
      if (error instanceof LayoutError) {
        errorLine = error.line;
        source.setAttribute("aria-invalid", "true");
      }
      const location2 = errorLine ? "Line " + errorLine + " · " : "";
      message(location2 + (error instanceof Error ? error.message : "Could not render the section."));
    } finally {
      if (current === revision) lineNumbers();
    }
  }
  function download(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3e4);
  }
  copy.addEventListener("click", async () => {
    if (!picture) return;
    const current = revision;
    try {
      const item = html ? { "text/html": html, "image/png": picture } : { "image/png": picture };
      await navigator.clipboard.write([new ClipboardItem(item)]);
      if (current !== revision) return;
      feedback(!html && !pad.checked && width.valueAsNumber < 6.5 ? "Copied PNG only. Check the picture width in Word or Pages." : "Copied. " + (pictureHint || "Paste into Word or Pages."));
    } catch {
      if (current === revision) feedback("Clipboard unavailable. Download the PNG and insert it as a picture.");
    }
  });
  png.addEventListener("click", async () => {
    if (picture) download(await picture, fileName + "-" + width.value + "in.png");
  });
  docx.addEventListener("click", () => {
    if (!editable) return;
    try {
      const inches = editable.width / 72;
      download(editableDocx(editable), fileName + "-" + sourceWidth() + "in.docx");
      const page = inches > 9 ? "Legal landscape" : inches > 6.5 ? "Letter landscape" : "Letter";
      feedback(page + " · Open the DOCX in Word or Pages to edit the tables.");
    } catch (error) {
      feedback(error instanceof Error ? error.message : "Could not create the DOCX.");
    }
  });
  copyText.addEventListener("click", async () => {
    if (!editable) return;
    const current = revision;
    try {
      const result = await copyEditable(editable);
      if (current !== revision) return;
      if (result === "plain") feedback("Copied plain text with blanks. Use Editable DOCX for tables.");
      else if (editable.width > 468) feedback("Copied to fit a 6½-inch column. Use Editable DOCX for the full width.");
      else feedback("Copied editable text. Paste on a blank line and check the table widths.");
    } catch {
      if (current === revision) feedback("Clipboard unavailable. Open the editable DOCX and copy its tables.");
    }
  });
  function canReplace() {
    return source.value === openedSource || confirm("Replace this edited section? Check that you have saved a copy first.");
  }
  function showView(view) {
    root.dataset.view = view;
    for (const button of root.querySelectorAll("[data-show]")) {
      button.setAttribute("aria-pressed", String(button.dataset.show === view));
    }
  }
  function openSource(value, name) {
    source.value = value;
    width.value = sourceWidth();
    openedSource = source.value;
    currentSample = sample.value;
    fileName = name;
    pad.checked = true;
    calibrate.checked = false;
    showView("editor");
    refresh();
  }
  sample.addEventListener("change", () => {
    if (!canReplace()) {
      sample.value = currentSample;
      return;
    }
    sample.querySelector('[value="custom"]')?.remove();
    openSource(samples[sample.value], sample.value);
    if (currentSample === "blank") {
      source.focus();
      source.setSelectionRange(source.value.length, source.value.length);
    }
  });
  async function openFile(input) {
    if (input.size > 256e3) return alert("Choose a section text file smaller than 256 KB.");
    try {
      const value = new TextDecoder("utf-8", { fatal: true }).decode(await input.arrayBuffer());
      if (value.includes("\0")) throw new Error("Not plain text");
      if (!canReplace()) return;
      const name = input.name.replace(/(?:\.form)?\.txt$/i, "") || "section";
      sample.querySelector('[value="custom"]')?.remove();
      sample.add(new Option(name, "custom", false, true));
      openSource(value, name);
    } catch {
      alert("Open a plain UTF-8 text file saved by Form Maker or a text editor.");
    }
  }
  get("open").addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    if (file.files?.[0]) openFile(file.files[0]);
    file.value = "";
  });
  get("save").addEventListener("click", () => {
    download(new Blob([source.value], { type: "text/plain;charset=utf-8" }), fileName + ".form.txt");
    feedback("Source download requested. Check the .form.txt file before leaving.");
  });
  root.addEventListener("dragover", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    root.classList.add("dragging");
  });
  root.addEventListener("dragleave", (event) => {
    if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
    root.classList.remove("dragging");
  });
  root.addEventListener("drop", (event) => {
    root.classList.remove("dragging");
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    openFile(event.dataTransfer.files[0]);
  });
  window.addEventListener("beforeunload", (event) => {
    if (source.value !== openedSource) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  source.addEventListener("input", scheduleRefresh);
  width.addEventListener("input", () => {
    const inches = width.valueAsNumber;
    const tight = /^\s*@width\b[^\n]*\btight\b/.test(source.value);
    changeWidth(Number.isFinite(inches) ? inches : "", tight);
    refresh();
  });
  calibrate.addEventListener("change", refresh);
  pad.addEventListener("change", () => {
    changeWidth(width.valueAsNumber, !pad.checked);
    refresh();
  });
  get("help").addEventListener("click", () => guide.showModal());
  get("close").addEventListener("click", () => guide.close());
  var zoom = get("zoom");
  zoom.addEventListener("click", () => {
    const board = get("board");
    const enlarged = board.classList.toggle("zoomed");
    zoom.setAttribute("aria-pressed", String(enlarged));
    zoom.title = enlarged ? "Fit preview" : "Enlarge preview";
    zoom.setAttribute("aria-label", zoom.title);
    board.scrollTo(0, 0);
  });
  paper.addEventListener("click", () => zoom.click());
  for (const button of root.querySelectorAll("[data-show]")) {
    button.addEventListener("click", () => showView(button.dataset.show));
  }
  for (const button of root.querySelectorAll("[data-row]")) {
    button.addEventListener("click", () => {
      const row = button.dataset.row;
      const value = source.value;
      const cursor = source.selectionEnd;
      const end = value.indexOf("\n", cursor);
      const pos = end === -1 ? value.length : end;
      const start = value.lastIndexOf("\n", pos - 1) + 1;
      const prefix = value.slice(start, pos).trim() ? "\n" : "";
      source.focus();
      source.setRangeText(prefix + row, pos, pos, "end");
      source.setSelectionRange(pos + prefix.length, pos + prefix.length + row.length);
      refresh();
    });
  }
  root.addEventListener("keydown", (event) => {
    if (guide.open || event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (pendingFrame !== void 0) refresh();
      const target = event.shiftKey ? copyText : copy;
      if (!target.disabled) target.click();
    } else if (!event.shiftKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      get("save").click();
    }
  });
  root.hidden = false;
  loadFonts().then(() => {
    ready = true;
    refresh();
  }, () => message("Could not load the typefaces. Reopen Form Maker to try again."));
})();
