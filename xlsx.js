/* Generador mínimo de .xlsx (una hoja), sin dependencias.
   Crea el ZIP sin compresión (método "store"), suficiente para Excel, LibreOffice y Numbers. */
"use strict";
(function (global) {
  const enc = new TextEncoder();

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zip(files) {
    // files: [{name, data: Uint8Array}]
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true);
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((t, p) => t + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const col = i => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
  // Fecha "aaaa-mm-dd" -> número de serie de Excel
  const serial = iso => { const [y, m, d] = iso.split("-").map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };

  /* Estilos: 0 normal · 1 cabecera (negrita) · 2 fecha dd/mm/aaaa · 3 número con 2 decimales · 4 total (negrita) · 5 total número (negrita, 2 dec.) */
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.##"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE1EFEE"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="165" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  /* rows: array de filas; cada celda es null, string, number,
     {date:"aaaa-mm-dd"}, {f:"SUM(C2:C9)", v:123, s:5} o {v, s} */
  function build(sheetName, rows, widths) {
    const xmlRows = rows.map((r, ri) => {
      const cells = r.map((c, ci) => {
        if (c === null || c === undefined || c === "") return "";
        const ref = col(ci) + (ri + 1);
        if (typeof c === "number") return `<c r="${ref}" s="3"><v>${c}</v></c>`;
        if (typeof c === "string") return `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
        if (c.date) return `<c r="${ref}" s="2"><v>${serial(c.date)}</v></c>`;
        if (c.f) return `<c r="${ref}" s="${c.s ?? 3}"><f>${esc(c.f)}</f><v>${c.v ?? 0}</v></c>`;
        if (typeof c.v === "number") return `<c r="${ref}" s="${c.s ?? 3}"><v>${c.v}</v></c>`;
        return `<c r="${ref}" t="inlineStr" s="${c.s ?? 0}"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>`;
      }).join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    }).join("");
    const cols = widths ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${xmlRows}</sheetData></worksheet>`;
    const name = esc(String(sheetName).replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Hoja1");
    const files = {
      "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
      "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml": STYLES,
      "xl/worksheets/sheet1.xml": sheet,
    };
    return zip(Object.entries(files).map(([n, s]) => ({ name: n, data: enc.encode(s) })));
  }


  /* ---------- lectura de .xlsx (primera hoja) ---------- */
  const MAX_FILE = 5e6, MAX_PART = 20e6, MAX_ROWS = 1000;
  async function unzip(buf){
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    if (buf.byteLength < 22 || v.getUint32(0,true) !== 0x04034b50) throw new Error("nozip");
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i,true) === 0x06054b50){ eocd = i; break; }
    if (eocd < 0) throw new Error("nozip");
    const count = v.getUint16(eocd+10,true); let p = v.getUint32(eocd+16,true);
    const dec = new TextDecoder(), entries = {};
    for (let n = 0; n < count && n < 2000; n++){
      if (v.getUint32(p,true) !== 0x02014b50) throw new Error("nozip");
      const method = v.getUint16(p+10,true), csize = v.getUint32(p+20,true), usize = v.getUint32(p+24,true);
      const nl = v.getUint16(p+28,true), xl = v.getUint16(p+30,true), cl = v.getUint16(p+32,true), off = v.getUint32(p+42,true);
      entries[dec.decode(u8.subarray(p+46,p+46+nl))] = { method, csize, usize, off };
      p += 46+nl+xl+cl;
    }
    async function read(name){
      const e = entries[name]; if (!e) return null;
      if (e.usize > MAX_PART) throw new Error("grande");
      const start = e.off + 30 + v.getUint16(e.off+26,true) + v.getUint16(e.off+28,true);
      const raw = u8.subarray(start, start + e.csize);
      if (e.method === 0) return dec.decode(raw);
      if (e.method !== 8 || typeof DecompressionStream === "undefined") throw new Error("metodo");
      const out = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
      if (out.byteLength > MAX_PART) throw new Error("grande");
      return dec.decode(out);
    }
    return { has: n => n in entries, read };
  }
  const colIndex = ref => { const m = /^([A-Z]+)/.exec(ref||""); if (!m) return -1; let n = 0; for (const c of m[1]) n = n*26 + c.charCodeAt(0)-64; return n-1; };
  // Devuelve las filas de la primera hoja como arrays de texto.
  async function readFirstSheet(file){
    if (!/\.xlsx$/i.test(file.name)) throw new Error("extension");
    if (file.size > MAX_FILE) throw new Error("grande");
    const z = await unzip(await file.arrayBuffer());
    if (!z.has("[Content_Types].xml") || !z.has("xl/workbook.xml")) throw new Error("noxlsx");
    const P = new DOMParser(), xml = s => { const d = P.parseFromString(s, "application/xml"); if (d.getElementsByTagName("parsererror").length) throw new Error("noxlsx"); return d; };
    const byTag = (d,t) => [...d.getElementsByTagNameNS("*", t)];
    // primera hoja según el libro
    let sheetPath = "xl/worksheets/sheet1.xml";
    const wb = xml(await z.read("xl/workbook.xml")), first = byTag(wb,"sheet")[0];
    const relsTxt = await z.read("xl/_rels/workbook.xml.rels");
    if (first && relsTxt){
      const rid = first.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id") || first.getAttribute("r:id");
      const rel = byTag(xml(relsTxt),"Relationship").find(r => r.getAttribute("Id") === rid);
      if (rel){ const t = rel.getAttribute("Target"); sheetPath = t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//,""); }
    }
    const shared = [];
    const ssTxt = await z.read("xl/sharedStrings.xml");
    if (ssTxt) byTag(xml(ssTxt),"si").forEach(si => shared.push(byTag(si,"t").map(t => t.textContent).join("")));
    const sheetTxt = await z.read(sheetPath); if (!sheetTxt) throw new Error("noxlsx");
    const rows = [];
    byTag(xml(sheetTxt),"row").slice(0, MAX_ROWS+1).forEach(r => {
      const row = [];
      byTag(r,"c").forEach((c,i) => {
        const ci = c.getAttribute("r") ? colIndex(c.getAttribute("r")) : i; if (ci < 0 || ci > 50) return;
        const t = c.getAttribute("t"), vEl = byTag(c,"v")[0];
        let val = "";
        if (t === "s") val = shared[Number(vEl && vEl.textContent)] ?? "";
        else if (t === "inlineStr") val = byTag(c,"t").map(x => x.textContent).join("");
        else val = vEl ? vEl.textContent : "";
        row[ci] = val;
      });
      rows.push(Array.from(row, x => x ?? ""));
    });
    return rows;
  }

  global.MiniXLSX = { build, crc32, readFirstSheet };
})(typeof window !== "undefined" ? window : globalThis);
