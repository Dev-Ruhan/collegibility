/*
 * pdf-text.js — a small, dependency-free PDF text extractor that runs entirely in the browser (or Node 18+).
 *
 * Handles: classic and compressed (object stream) PDFs, FlateDecode streams, page tree, form XObjects,
 * simple fonts and Type0/Identity-H fonts with ToUnicode maps, glyph widths, and text positioning, so that
 * table rows on a report card come back as lines such as "AP Calculus AB   A   94".
 *
 * Does NOT handle: scanned/image-only PDFs (no OCR), encrypted PDFs, or exotic filters (LZW, ASCII85, JBIG2).
 * Those return a clear warning instead of guessing. Nothing is uploaded anywhere.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PdfText = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const isWs = (c) => c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f' || c === '\0';
  const isDelim = (c) => '()<>[]{}/%'.includes(c);

  /* ---------- object / operand parser ---------- */

  function bytesToString(bytes) {
    let out = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return out;
  }

  function skipWs(s, p) {
    while (p < s.length) {
      const c = s[p];
      if (isWs(c)) p++;
      else if (c === '%') { while (p < s.length && s[p] !== '\n' && s[p] !== '\r') p++; }
      else break;
    }
    return p;
  }

  function parseLiteralString(s, p) { // s[p] === '('
    let depth = 1, out = '';
    p++;
    while (p < s.length && depth > 0) {
      const c = s[p];
      if (c === '\\') {
        const n = s[p + 1];
        if (n === 'n') out += '\n'; else if (n === 'r') out += '\r'; else if (n === 't') out += '\t';
        else if (n === 'b') out += '\b'; else if (n === 'f') out += '\f';
        else if (n >= '0' && n <= '7') {
          let oct = n, k = 2;
          while (k < 4 && s[p + k] >= '0' && s[p + k] <= '7') { oct += s[p + k]; k++; }
          out += String.fromCharCode(parseInt(oct, 8) & 255); p += k - 1;
        } else if (n === '\r') { if (s[p + 2] === '\n') p++; }
        else if (n === '\n') { /* line continuation */ }
        else out += n;
        p += 2;
        continue;
      }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) { p++; break; } }
      out += c; p++;
    }
    return { value: { str: out }, pos: p };
  }

  function parseHexString(s, p) { // s[p] === '<'
    const end = s.indexOf('>', p);
    const hex = s.slice(p + 1, end < 0 ? s.length : end).replace(/\s+/g, '');
    let out = '';
    const h = hex.length % 2 ? hex + '0' : hex;
    for (let i = 0; i < h.length; i += 2) out += String.fromCharCode(parseInt(h.substr(i, 2), 16));
    return { value: { str: out, hex: true }, pos: end < 0 ? s.length : end + 1 };
  }

  /** Parses one PDF object/operand. opts.refs: recognise "N G R". Returns {value,pos} or {op,pos} for bare keywords. */
  function parseValue(s, p, opts) {
    const refs = !opts || opts.refs !== false;
    p = skipWs(s, p);
    if (p >= s.length) return { eof: true, pos: p };
    const c = s[p];
    if (c === '<' && s[p + 1] === '<') {
      const dict = {};
      p += 2;
      for (;;) {
        p = skipWs(s, p);
        if (p >= s.length) break;
        if (s[p] === '>' && s[p + 1] === '>') { p += 2; break; }
        if (s[p] !== '/') { p++; continue; }
        const k = parseValue(s, p, opts);
        const key = k.value && k.value.name;
        p = k.pos;
        const v = parseValue(s, p, opts);
        p = v.pos;
        if (key !== undefined && 'value' in v) dict[key] = v.value;
      }
      return { value: dict, pos: p };
    }
    if (c === '[') {
      const arr = [];
      p++;
      for (;;) {
        p = skipWs(s, p);
        if (p >= s.length) break;
        if (s[p] === ']') { p++; break; }
        const v = parseValue(s, p, opts);
        if (v.eof) break;
        p = v.pos;
        if ('value' in v) arr.push(v.value);
      }
      return { value: arr, pos: p };
    }
    if (c === '(') return parseLiteralString(s, p);
    if (c === '<') return parseHexString(s, p);
    if (c === '/') {
      let q = p + 1, name = '';
      while (q < s.length && !isWs(s[q]) && !isDelim(s[q])) {
        if (s[q] === '#' && /^[0-9a-fA-F]{2}$/.test(s.substr(q + 1, 2))) { name += String.fromCharCode(parseInt(s.substr(q + 1, 2), 16)); q += 3; }
        else name += s[q++];
      }
      return { value: { name }, pos: q };
    }
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') return { op: c, pos: p + 1 };
    // number, ref or keyword
    let q = p;
    while (q < s.length && !isWs(s[q]) && !isDelim(s[q])) q++;
    const tok = s.slice(p, q);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) {
      if (refs && /^\d+$/.test(tok)) {
        const m = /^\s+(\d+)\s+R(?![A-Za-z0-9])/.exec(s.slice(q, q + 24));
        if (m) return { value: { ref: parseInt(tok, 10) }, pos: q + m[0].length };
      }
      return { value: parseFloat(tok), pos: q };
    }
    if (tok === 'true') return { value: true, pos: q };
    if (tok === 'false') return { value: false, pos: q };
    if (tok === 'null') return { value: null, pos: q };
    if (!tok) return { op: s[p], pos: p + 1 };
    return { op: tok, pos: q };
  }

  /* ---------- document model ---------- */

  async function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot decompress PDF streams.');
    const run = async (data) => {
      const ds = new DecompressionStream('deflate');
      const w = ds.writable.getWriter();
      w.write(data).catch(() => {}); w.close().catch(() => {});
      return new Uint8Array(await new Response(ds.readable).arrayBuffer());
    };
    try { return await run(bytes); }
    catch (e) {
      // Some writers leave stray bytes after the zlib stream; retry without trailing whitespace/garbage.
      for (let trim = 1; trim <= 4 && trim < bytes.length; trim++) {
        try { return await run(bytes.subarray(0, bytes.length - trim)); } catch (e2) { /* keep trying */ }
      }
      throw e;
    }
  }

  function ascii85Decode(bytes) {
    let s = bytesToString(bytes).replace(/\s+/g, '');
    if (s.startsWith('<~')) s = s.slice(2);
    const end = s.indexOf('~>');
    if (end >= 0) s = s.slice(0, end);
    const out = [];
    let group = [];
    const flush = (g, keep) => {
      const padded = g.concat(new Array(5 - g.length).fill(84));
      let v = 0;
      for (const d of padded) v = v * 85 + d;
      const b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
      for (let i = 0; i < keep; i++) out.push(b[i]);
    };
    for (const ch of s) {
      if (ch === 'z' && !group.length) { out.push(0, 0, 0, 0); continue; }
      const d = ch.charCodeAt(0) - 33;
      if (d < 0 || d > 84) continue;
      group.push(d);
      if (group.length === 5) { flush(group, 4); group = []; }
    }
    if (group.length > 1) flush(group, group.length - 1);
    return new Uint8Array(out);
  }

  function asciiHexDecode(bytes) {
    const hex = bytesToString(bytes).replace(/>.*$/s, '').replace(/[^0-9A-Fa-f]/g, '');
    const h = hex.length % 2 ? hex + '0' : hex;
    const out = new Uint8Array(h.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }

  const filterNames = (dict) => {
    const f = dict && dict.Filter;
    if (!f) return [];
    return (Array.isArray(f) ? f : [f]).map((x) => (x && x.name) || '');
  };

  class Doc {
    constructor(bytes) {
      this.bytes = bytes;
      this.str = bytesToString(bytes);
      this.objects = new Map();
      this.warnings = [];
      this.streamCache = new Map();
    }

    scan() {
      const s = this.str;
      const re = /(\d{1,8})\s+(\d{1,5})\s+obj\b/g;
      let m;
      while ((m = re.exec(s))) {
        const num = parseInt(m[1], 10);
        const first = parseValue(s, re.lastIndex);
        let after = first.pos;
        const obj = { num, value: 'value' in first ? first.value : null, stream: null };
        const p = skipWs(s, after);
        if (s.startsWith('stream', p) && obj.value && typeof obj.value === 'object') {
          let start = p + 6;
          if (s[start] === '\r' && s[start + 1] === '\n') start += 2; else if (s[start] === '\n' || s[start] === '\r') start += 1;
          let end = s.indexOf('endstream', start);
          if (end < 0) end = s.length;
          let e2 = end;
          if (s[e2 - 1] === '\n') e2--;
          if (s[e2 - 1] === '\r') e2--;
          obj.stream = this.bytes.subarray(start, e2);
          re.lastIndex = end + 9;
        } else if ('value' in first) {
          re.lastIndex = Math.max(re.lastIndex, after);
        }
        this.objects.set(num, obj);
      }
    }

    deref(v, depth) {
      let cur = v, d = depth || 0;
      while (cur && typeof cur === 'object' && 'ref' in cur && d < 20) {
        const o = this.objects.get(cur.ref);
        cur = o ? o.value : null;
        d++;
      }
      return cur;
    }

    objOf(v) { return v && typeof v === 'object' && 'ref' in v ? this.objects.get(v.ref) : null; }

    async streamBytes(obj) {
      if (!obj || !obj.stream) return null;
      if (this.streamCache.has(obj.num)) return this.streamCache.get(obj.num);
      const filters = filterNames(this.deref(obj.value));
      let data = obj.stream;
      for (const f of filters) {
        if (f === 'FlateDecode' || f === 'Fl') {
          try { data = await inflate(data); } catch (e) { this.warnings.push('Could not decompress part of the PDF.'); data = null; break; }
        } else if (f === 'ASCII85Decode' || f === 'A85') { data = ascii85Decode(data); }
        else if (f === 'ASCIIHexDecode' || f === 'AHx') { data = asciiHexDecode(data); }
        else { this.warnings.push('Unsupported PDF filter: ' + f); data = null; break; }
      }
      this.streamCache.set(obj.num, data);
      return data;
    }

    async expandObjectStreams() {
      for (const obj of [...this.objects.values()]) {
        const d = obj.value;
        if (!obj.stream || !d || typeof d !== 'object' || !d.Type || d.Type.name !== 'ObjStm') continue;
        const data = await this.streamBytes(obj);
        if (!data) continue;
        const text = bytesToString(data);
        const n = this.deref(d.N), first = this.deref(d.First);
        let p = 0;
        const entries = [];
        for (let i = 0; i < n; i++) {
          const a = parseValue(text, p, { refs: false }); p = a.pos;
          const b = parseValue(text, p, { refs: false }); p = b.pos;
          entries.push([a.value, b.value]);
        }
        for (const [num, off] of entries) {
          if (this.objects.has(num) && this.objects.get(num).stream) continue;
          const v = parseValue(text, first + off);
          if ('value' in v) this.objects.set(num, { num, value: v.value, stream: null, compressed: true });
        }
      }
    }
  }

  /* ---------- fonts ---------- */

  const GLYPH_NAMES = {
    space: ' ', period: '.', comma: ',', hyphen: '-', minus: '-', plus: '+', slash: '/', colon: ':', semicolon: ';', parenleft: '(', parenright: ')',
    ampersand: '&', percent: '%', numbersign: '#', at: '@', quotesingle: "'", quotedbl: '"', underscore: '_', exclam: '!', question: '?', asterisk: '*', equal: '=',
    zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
    bullet: '\u2022', endash: '\u2013', emdash: '\u2014', quoteright: '\u2019', quoteleft: '\u2018', fi: 'fi', fl: 'fl'
  };
  const glyphToChar = (name) => (name.length === 1 ? name : GLYPH_NAMES[name] || (/^uni[0-9A-F]{4}$/i.test(name) ? String.fromCharCode(parseInt(name.slice(3), 16)) : ''));

  const hexToUtf16 = (hex) => {
    let out = '';
    for (let i = 0; i + 3 < hex.length + 1; i += 4) out += String.fromCharCode(parseInt(hex.substr(i, 4).padEnd(4, '0'), 16));
    return hex.length <= 2 ? String.fromCharCode(parseInt(hex, 16)) : out;
  };

  function parseToUnicode(text) {
    const map = new Map();
    let codeBytes = null;
    for (const m of text.matchAll(/begincodespacerange([\s\S]*?)endcodespacerange/g)) {
      const hexes = [...m[1].matchAll(/<([0-9A-Fa-f]+)>/g)].map((x) => x[1].length);
      if (hexes.length) codeBytes = Math.max(...hexes) / 2;
    }
    for (const m of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const pair of m[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g)) map.set(parseInt(pair[1], 16), hexToUtf16(pair[2]));
    }
    for (const m of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      const tokens = [...m[1].matchAll(/<([0-9A-Fa-f]+)>|\[|\]/g)];
      for (let i = 0; i < tokens.length;) {
        const lo = tokens[i], hi = tokens[i + 1], dst = tokens[i + 2];
        if (!lo || !hi || !dst || !lo[1] || !hi[1]) { i++; continue; }
        const a = parseInt(lo[1], 16), b = parseInt(hi[1], 16);
        if (dst[0] === '[') {
          let j = i + 3, k = a;
          while (j < tokens.length && tokens[j][0] !== ']') { if (tokens[j][1]) map.set(k, hexToUtf16(tokens[j][1])); k++; j++; }
          i = j + 1;
        } else {
          const base = hexToUtf16(dst[1]);
          for (let c = a; c <= b && c - a < 65536; c++) {
            map.set(c, base.length ? base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + (c - a)) : '');
          }
          i += 3;
        }
      }
    }
    return { map, codeBytes };
  }

  async function loadFont(doc, fontVal) {
    const d = doc.deref(fontVal);
    const info = { type0: false, codeBytes: 1, toUni: null, widths: null, firstChar: 0, missingWidth: 500, dw: 1000, cidWidths: null, diff: null, ok: Boolean(d) };
    if (!d || typeof d !== 'object') return info;
    const subtype = d.Subtype && d.Subtype.name;
    if (d.ToUnicode) {
      const so = doc.objOf(d.ToUnicode);
      const data = so && (await doc.streamBytes(so));
      if (data) {
        const cm = parseToUnicode(bytesToString(data));
        info.toUni = cm.map;
        if (cm.codeBytes) info.codeBytes = cm.codeBytes;
      }
    }
    if (subtype === 'Type0') {
      info.type0 = true;
      if (!(d.ToUnicode && info.toUni)) info.codeBytes = 2;
      const desc = doc.deref(Array.isArray(doc.deref(d.DescendantFonts)) ? doc.deref(d.DescendantFonts)[0] : null);
      if (desc && typeof desc === 'object') {
        info.dw = doc.deref(desc.DW) || 1000;
        const w = doc.deref(desc.W);
        if (Array.isArray(w)) {
          const cw = new Map();
          for (let i = 0; i < w.length;) {
            const first = doc.deref(w[i]); const second = doc.deref(w[i + 1]);
            if (Array.isArray(second)) { second.forEach((x, k) => cw.set(first + k, doc.deref(x))); i += 2; }
            else { const wd = doc.deref(w[i + 2]); for (let c = first; c <= second && c - first < 70000; c++) cw.set(c, wd); i += 3; }
          }
          info.cidWidths = cw;
        }
      }
    } else {
      info.firstChar = doc.deref(d.FirstChar) || 0;
      const widths = doc.deref(d.Widths);
      if (Array.isArray(widths)) info.widths = widths.map((x) => doc.deref(x));
      const fd = doc.deref(d.FontDescriptor);
      if (fd && typeof fd === 'object' && fd.MissingWidth != null) info.missingWidth = doc.deref(fd.MissingWidth);
      const enc = doc.deref(d.Encoding);
      if (enc && typeof enc === 'object' && Array.isArray(doc.deref(enc.Differences))) {
        info.diff = new Map();
        let code = 0;
        for (const item of doc.deref(enc.Differences)) {
          const v = doc.deref(item);
          if (typeof v === 'number') code = v;
          else if (v && v.name) { info.diff.set(code, glyphToChar(v.name)); code++; }
        }
      }
    }
    return info;
  }

  function decodeShown(font, str) {
    const out = [];
    const step = font.type0 ? font.codeBytes : font.codeBytes === 2 ? 2 : 1;
    for (let i = 0; i + step <= str.length; i += step) {
      let code = 0;
      for (let k = 0; k < step; k++) code = (code << 8) | (str.charCodeAt(i + k) & 255);
      let ch;
      if (font.toUni && font.toUni.has(code)) ch = font.toUni.get(code);
      else if (font.diff && font.diff.has(code)) ch = font.diff.get(code);
      else if (font.type0) ch = '';
      else ch = code >= 32 ? String.fromCharCode(code) : '';
      let w;
      if (font.type0) w = font.cidWidths && font.cidWidths.has(code) ? font.cidWidths.get(code) : font.dw;
      else if (font.widths && code >= font.firstChar && font.widths[code - font.firstChar] != null) w = font.widths[code - font.firstChar];
      else w = font.missingWidth || 500;
      out.push({ code, ch, w: Number(w) || 500 });
    }
    return out;
  }

  /* ---------- content stream interpreter ---------- */

  const mul = (m, n) => [
    m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]
  ];

  async function interpret(doc, text, resources, fontCache, chunks, depth) {
    const res = doc.deref(resources) || {};
    const fontDict = doc.deref(res.Font) || {};
    const xobjDict = doc.deref(res.XObject) || {};
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack = [];
    let tm = [1, 0, 0, 1, 0, 0], tlm = [1, 0, 0, 1, 0, 0];
    let font = null, fontSize = 0, tc = 0, tw = 0, th = 1, tl = 0, rise = 0;
    const operands = [];
    let p = 0;

    const fontFor = async (name) => {
      const ref = fontDict[name];
      if (!ref) return null;
      const key = ref && typeof ref === 'object' && 'ref' in ref ? 'r' + ref.ref : null;
      if (key && fontCache.has(key)) return fontCache.get(key);
      const f = await loadFont(doc, ref);
      if (key) fontCache.set(key, f);
      return f;
    };

    const show = (strs) => {
      if (!font) return;
      const trm0 = mul(tm, ctm);
      const startX = trm0[4], startY = trm0[5];
      const size = Math.abs(fontSize * (Math.hypot(trm0[2], trm0[3]) || 1)) || Math.abs(fontSize) || 10;
      let textOut = '';
      let advance = 0; // in text space units (before ctm), accumulated
      for (const item of strs) {
        if (typeof item === 'number') {
          const adj = -item / 1000 * fontSize * th;
          if (-item / 1000 > 0.2 && textOut && !textOut.endsWith(' ')) textOut += ' ';
          tm = mul([1, 0, 0, 1, adj, 0], tm); advance += adj;
          continue;
        }
        for (const g of decodeShown(font, item)) {
          textOut += g.ch;
          const isSpace = g.code === 32 && !font.type0;
          const tx = (g.w / 1000 * fontSize + tc + (isSpace ? tw : 0)) * th;
          tm = mul([1, 0, 0, 1, tx, 0], tm); advance += tx;
        }
      }
      const trm1 = mul(tm, ctm);
      if (textOut.trim()) chunks.push({ x: startX, y: startY + rise, endX: trm1[4], text: textOut, size });
    };

    for (let guard = 0; guard < 4000000; guard++) {
      const v = parseValue(text, p, { refs: false });
      p = v.pos;
      if (v.eof) break;
      if (!('op' in v)) { operands.push(v.value); if (operands.length > 600) operands.shift(); continue; }
      const op = v.op;
      const n = operands;
      switch (op) {
        case 'q': stack.push(ctm.slice()); break;
        case 'Q': if (stack.length) ctm = stack.pop(); break;
        case 'cm': if (n.length >= 6) ctm = mul(n.slice(-6), ctm); break;
        case 'BT': tm = [1, 0, 0, 1, 0, 0]; tlm = tm; break;
        case 'Tf': if (n.length >= 2) { const nm = n[n.length - 2]; font = nm && nm.name ? await fontFor(nm.name) : null; fontSize = Number(n[n.length - 1]) || 0; } break;
        case 'Tc': tc = Number(n[n.length - 1]) || 0; break;
        case 'Tw': tw = Number(n[n.length - 1]) || 0; break;
        case 'Tz': th = (Number(n[n.length - 1]) || 100) / 100; break;
        case 'TL': tl = Number(n[n.length - 1]) || 0; break;
        case 'Ts': rise = Number(n[n.length - 1]) || 0; break;
        case 'Td': if (n.length >= 2) { tlm = mul([1, 0, 0, 1, n[n.length - 2], n[n.length - 1]], tlm); tm = tlm; } break;
        case 'TD': if (n.length >= 2) { tl = -n[n.length - 1]; tlm = mul([1, 0, 0, 1, n[n.length - 2], n[n.length - 1]], tlm); tm = tlm; } break;
        case 'Tm': if (n.length >= 6) { tlm = n.slice(-6); tm = tlm; } break;
        case 'T*': tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tm = tlm; break;
        case 'Tj': { const s = n[n.length - 1]; if (s && typeof s.str === 'string') show([s.str]); break; }
        case 'TJ': { const arr = n[n.length - 1]; if (Array.isArray(arr)) show(arr.map((x) => (x && typeof x.str === 'string' ? x.str : x)).filter((x) => typeof x === 'string' || typeof x === 'number')); break; }
        case "'": { tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tm = tlm; const s = n[n.length - 1]; if (s && typeof s.str === 'string') show([s.str]); break; }
        case '"': { if (n.length >= 3) { tw = Number(n[n.length - 3]) || 0; tc = Number(n[n.length - 2]) || 0; } tlm = mul([1, 0, 0, 1, 0, -tl], tlm); tm = tlm; const s = n[n.length - 1]; if (s && typeof s.str === 'string') show([s.str]); break; }
        case 'Do': {
          const nm = n[n.length - 1];
          const xo = nm && nm.name ? doc.deref(xobjDict[nm.name]) : null;
          const xobj = nm && nm.name ? doc.objOf(xobjDict[nm.name]) : null;
          if (xo && xo.Subtype && xo.Subtype.name === 'Form' && depth < 4 && xobj) {
            const data = await doc.streamBytes(xobj);
            if (data) {
              const sub = [];
              const matrix = Array.isArray(doc.deref(xo.Matrix)) ? doc.deref(xo.Matrix).map((x) => doc.deref(x)) : [1, 0, 0, 1, 0, 0];
              const saved = ctm; ctm = mul(matrix, ctm);
              await interpret(doc, bytesToString(data), xo.Resources || resources, fontCache, sub, depth + 1);
              ctm = saved;
              // the nested interpreter starts from identity, so re-apply the current CTM to its coordinates
              const base = mul(matrix, ctm);
              for (const c of sub) {
                const pt = [c.x * base[0] + c.y * base[2] + base[4], c.x * base[1] + c.y * base[3] + base[5]];
                const pe = [c.endX * base[0] + c.y * base[2] + base[4], c.endX * base[1] + c.y * base[3] + base[5]];
                chunks.push(Object.assign({}, c, { x: pt[0], y: pt[1], endX: pe[0], size: c.size * Math.hypot(base[2], base[3]) }));
              }
            }
          }
          break;
        }
        case 'BI': { // inline image: skip binary data up to EI
          const idx = text.indexOf('ID', p);
          const ei = idx < 0 ? -1 : text.indexOf('EI', idx + 2);
          p = ei < 0 ? text.length : ei + 2;
          break;
        }
        default: break;
      }
      operands.length = 0;
    }
  }

  /* ---------- line assembly ---------- */

  function chunksToLines(chunks) {
    const sorted = chunks.slice().sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const c of sorted) {
      const tol = Math.max(1.5, c.size * 0.45);
      const line = lines.find((l) => Math.abs(l.y - c.y) <= tol);
      if (line) line.items.push(c); else lines.push({ y: c.y, items: [c] });
    }
    lines.sort((a, b) => b.y - a.y);
    return lines.map((l) => {
      l.items.sort((a, b) => a.x - b.x);
      let out = '';
      let prevEnd = null;
      for (const it of l.items) {
        if (prevEnd != null) {
          const gap = it.x - prevEnd;
          if (gap > it.size * 2.0) out += '   ';
          else if (gap > it.size * 0.12 && !out.endsWith(' ') && !it.text.startsWith(' ')) out += ' ';
        }
        out += it.text;
        prevEnd = Math.max(prevEnd == null ? -Infinity : prevEnd, it.endX);
      }
      return out.replace(/[ \t]+$/g, '').replace(/^\s+/, '');
    }).filter((s) => s.length);
  }

  /* ---------- public API ---------- */

  function pageList(doc) {
    const pages = [];
    const seen = new Set();
    const walk = (node, inherited) => {
      const d = doc.deref(node);
      if (!d || typeof d !== 'object' || seen.has(node && node.ref)) return;
      if (node && node.ref != null) seen.add(node.ref);
      const inh = Object.assign({}, inherited);
      if (d.Resources) inh.Resources = d.Resources;
      const kids = doc.deref(d.Kids);
      if (Array.isArray(kids)) kids.forEach((k) => walk(k, inh));
      else pages.push({ dict: d, resources: d.Resources || inh.Resources });
    };
    let root = null;
    for (const o of doc.objects.values()) if (o.value && o.value.Type && o.value.Type.name === 'Catalog') root = o.value.Pages;
    if (root) walk(root, {});
    if (!pages.length) {
      for (const o of doc.objects.values()) if (o.value && o.value.Type && o.value.Type.name === 'Page') pages.push({ dict: o.value, resources: o.value.Resources });
    }
    return pages;
  }

  /**
   * extractPdf(arrayBuffer) -> { ok, pages: [[line,...],...], lines: [...], warnings: [], error? }
   */
  async function extractPdf(buffer, opts) {
    const o = Object.assign({ maxPages: 20 }, opts || {});
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const head = bytesToString(bytes.subarray(0, Math.min(1024, bytes.length)));
    if (!head.includes('%PDF')) return { ok: false, error: 'This file does not look like a PDF.', pages: [], lines: [], warnings: [] };
    const doc = new Doc(bytes);
    try {
      doc.scan();
      if (/\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(doc.str)) {
        return { ok: false, error: 'This PDF is password-protected or encrypted, so it cannot be read.', pages: [], lines: [], warnings: [] };
      }
      await doc.expandObjectStreams();
      const pages = pageList(doc).slice(0, o.maxPages);
      if (!pages.length) return { ok: false, error: 'No pages were found in this PDF.', pages: [], lines: [], warnings: doc.warnings };
      const fontCache = new Map();
      const out = [];
      for (const pg of pages) {
        const contents = doc.deref(pg.dict.Contents);
        const list = Array.isArray(contents) ? contents : [pg.dict.Contents];
        let text = '';
        for (const ref of list) {
          const so = doc.objOf(ref);
          const data = so && (await doc.streamBytes(so));
          if (data) text += bytesToString(data) + '\n';
        }
        const chunks = [];
        await interpret(doc, text, pg.resources, fontCache, chunks, 0);
        out.push(chunksToLines(chunks));
      }
      const lines = out.flat();
      const warnings = Array.from(new Set(doc.warnings));
      if (!lines.length) warnings.push('No readable text was found. This is probably a scanned or image-only PDF. Enter your grades by hand instead.');
      return { ok: true, pages: out, lines, warnings };
    } catch (err) {
      return { ok: false, error: 'This PDF could not be read (' + (err && err.message ? err.message : err) + ').', pages: [], lines: [], warnings: doc.warnings };
    }
  }

  return { extractPdf, chunksToLines, parseToUnicode, parseValue, _internals: { Doc, inflate } };
});
