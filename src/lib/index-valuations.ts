import staticValuationsRaw from "@/lib/index-valuations.json";

export interface IndexValuationItem {
  code: string;
  name: string;
  source: string;
  start: string;
  end: string;
  samples: number;
  pe: { value: number; percentile: number };
  dividendYield: { value: number; percentile: number };
}

export const STATIC_INDEX_VALUATIONS = staticValuationsRaw as IndexValuationItem[];
export const CSI_INDEX_CODES = ["000922", "000300", "000905"] as const;
const CSI_INDICATOR_BASE =
  "https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/indicator/";

const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;

function readSectorChain(
  u8: Uint8Array,
  fat: Uint32Array,
  startSector: number,
  sectorSize: number,
  expectedSize?: number,
): Uint8Array {
  const chunks: Uint8Array[] = [];
  const visited = new Set<number>();
  let sec = startSector;
  while (sec !== ENDOFCHAIN && sec !== FREESECT && sec < fat.length && !visited.has(sec)) {
    visited.add(sec);
    const offset = (sec + 1) * sectorSize;
    if (offset + sectorSize > u8.length) break;
    chunks.push(u8.subarray(offset, offset + sectorSize));
    sec = fat[sec];
  }
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(expectedSize != null ? Math.min(total, expectedSize) : total);
  let pos = 0;
  for (const chunk of chunks) {
    if (pos >= out.length) break;
    const slice = chunk.subarray(0, Math.min(chunk.length, out.length - pos));
    out.set(slice, pos);
    pos += slice.length;
  }
  return out;
}

function readMiniChain(
  miniStream: Uint8Array,
  miniFat: Uint32Array,
  startSector: number,
  miniSectorSize: number,
  expectedSize: number,
): Uint8Array {
  const out = new Uint8Array(expectedSize);
  const visited = new Set<number>();
  let sec = startSector;
  let pos = 0;
  while (
    pos < expectedSize &&
    sec !== ENDOFCHAIN &&
    sec !== FREESECT &&
    sec < miniFat.length &&
    !visited.has(sec)
  ) {
    visited.add(sec);
    const offset = sec * miniSectorSize;
    if (offset >= miniStream.length) break;
    const slice = miniStream.subarray(
      offset,
      Math.min(offset + miniSectorSize, miniStream.length),
    );
    const copyLen = Math.min(slice.length, expectedSize - pos);
    out.set(slice.subarray(0, copyLen), pos);
    pos += copyLen;
    sec = miniFat[sec];
  }
  return out.subarray(0, pos);
}

function extractWorkbookStream(buffer: ArrayBuffer): Uint8Array {
  const u8 = new Uint8Array(buffer);
  if (u8.length < 512) throw new Error("XLS too small");
  const dv = new DataView(buffer);
  // Check OLE2 magic D0 CF 11 E0 A1 B1 1A E1
  if (dv.getUint32(0, false) !== 0xd0cf11e0 || dv.getUint32(4, false) !== 0xa1b11ae1) {
    throw new Error("Invalid OLE2 header");
  }

  const sectorSize = 1 << dv.getUint16(30, true);
  const miniSectorSize = 1 << dv.getUint16(32, true);
  const firstDirSector = dv.getUint32(48, true);
  const miniCutoff = dv.getUint32(56, true);
  const firstMiniFatSector = dv.getUint32(60, true);
  let difatSector = dv.getUint32(68, true);

  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = dv.getUint32(76 + i * 4, true);
    if (s !== FREESECT && s !== ENDOFCHAIN) fatSectors.push(s);
  }
  const visitedDifat = new Set<number>();
  while (difatSector !== ENDOFCHAIN && difatSector !== FREESECT && !visitedDifat.has(difatSector)) {
    visitedDifat.add(difatSector);
    const base = (difatSector + 1) * sectorSize;
    if (base + sectorSize > u8.length) break;
    const count = sectorSize / 4 - 1;
    for (let i = 0; i < count; i++) {
      const s = dv.getUint32(base + i * 4, true);
      if (s !== FREESECT && s !== ENDOFCHAIN) fatSectors.push(s);
    }
    difatSector = dv.getUint32(base + count * 4, true);
  }

  const entriesPerSector = sectorSize / 4;
  const fat = new Uint32Array(fatSectors.length * entriesPerSector);
  for (let i = 0; i < fatSectors.length; i++) {
    const base = (fatSectors[i] + 1) * sectorSize;
    if (base + sectorSize > u8.length) break;
    for (let j = 0; j < entriesPerSector; j++) {
      fat[i * entriesPerSector + j] = dv.getUint32(base + j * 4, true);
    }
  }

  const dirBytes = readSectorChain(u8, fat, firstDirSector, sectorSize);
  const dirDv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const utf16 = new TextDecoder("utf-16le");

  let rootStart = ENDOFCHAIN;
  let rootSize = 0;
  let wbStart = ENDOFCHAIN;
  let wbSize = 0;

  for (let offset = 0; offset + 128 <= dirBytes.length; offset += 128) {
    const nameLen = dirDv.getUint16(offset + 64, true);
    const objType = dirBytes[offset + 66];
    if (objType === 0 || nameLen < 2 || nameLen > 64) continue;
    const name = utf16.decode(dirBytes.subarray(offset, offset + nameLen - 2));
    const startSec = dirDv.getUint32(offset + 116, true);
    const size = dirDv.getUint32(offset + 120, true);
    if (objType === 5) {
      rootStart = startSec;
      rootSize = size;
    } else if (/^(workbook|book)$/i.test(name)) {
      wbStart = startSec;
      wbSize = size;
    }
  }

  if (wbStart === ENDOFCHAIN || wbSize === 0) {
    throw new Error("Workbook stream not found");
  }

  if (wbSize < miniCutoff && firstMiniFatSector !== ENDOFCHAIN && rootStart !== ENDOFCHAIN) {
    const miniFatBytes = readSectorChain(u8, fat, firstMiniFatSector, sectorSize);
    const miniFat = new Uint32Array(
      miniFatBytes.buffer,
      miniFatBytes.byteOffset,
      Math.floor(miniFatBytes.byteLength / 4),
    );
    const miniStream = readSectorChain(u8, fat, rootStart, sectorSize, rootSize);
    return readMiniChain(miniStream, miniFat, wbStart, miniSectorSize, wbSize);
  }

  return readSectorChain(u8, fat, wbStart, sectorSize, wbSize);
}

function decodeRk(rk: number): number {
  const div100 = (rk & 0x01) !== 0;
  const isInt = (rk & 0x02) !== 0;
  let value: number;
  if (isInt) {
    value = rk >> 2;
  } else {
    const buf = new ArrayBuffer(8);
    const dv = new DataView(buf);
    dv.setUint32(0, 0, true);
    dv.setUint32(4, rk & 0xfffffffc, true);
    value = dv.getFloat64(0, true);
  }
  return div100 ? value / 100 : value;
}

function parseSstRecords(chunks: Uint8Array[]): string[] {
  if (chunks.length === 0) return [];
  let chunkIdx = 0;
  let pos = 0;

  const ensureBytes = () => {
    while (chunkIdx < chunks.length && pos >= chunks[chunkIdx].length) {
      chunkIdx += 1;
      pos = 0;
    }
  };

  const readUint8 = (): number => {
    ensureBytes();
    if (chunkIdx >= chunks.length) return 0;
    return chunks[chunkIdx][pos++];
  };

  const readUint16 = (): number => {
    const lo = readUint8();
    const hi = readUint8();
    return lo | (hi << 8);
  };

  const readUint32 = (): number => {
    const b0 = readUint8();
    const b1 = readUint8();
    const b2 = readUint8();
    const b3 = readUint8();
    return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
  };

  const skip = (n: number) => {
    let rem = n;
    while (rem > 0 && chunkIdx < chunks.length) {
      ensureBytes();
      if (chunkIdx >= chunks.length) break;
      const avail = chunks[chunkIdx].length - pos;
      const take = Math.min(avail, rem);
      pos += take;
      rem -= take;
    }
  };

  // Skip total string count (4 bytes), read unique string count (4 bytes)
  skip(4);
  const uniqueCount = readUint32();
  const strings: string[] = [];

  for (let s = 0; s < uniqueCount && chunkIdx < chunks.length; s++) {
    const charCount = readUint16();
    let flags = readUint8();
    let isUtf16 = (flags & 0x01) !== 0;
    const hasExt = (flags & 0x04) !== 0;
    const hasRich = (flags & 0x08) !== 0;
    const richRuns = hasRich ? readUint16() : 0;
    const extLen = hasExt ? readUint32() : 0;

    let charsLeft = charCount;
    const codeUnits: number[] = [];
    while (charsLeft > 0 && chunkIdx < chunks.length) {
      if (pos >= chunks[chunkIdx].length) {
        chunkIdx += 1;
        pos = 0;
        if (chunkIdx >= chunks.length) break;
        // BIFF8 CONTINUE record inside a string begins with a 1-byte compression flag.
        flags = chunks[chunkIdx][pos++];
        isUtf16 = (flags & 0x01) !== 0;
      }
      const bytesPerChar = isUtf16 ? 2 : 1;
      const availChars = Math.floor((chunks[chunkIdx].length - pos) / bytesPerChar);
      const take = Math.min(availChars, charsLeft);
      if (take <= 0) break;
      if (isUtf16) {
        for (let i = 0; i < take; i++) {
          const lo = chunks[chunkIdx][pos++];
          const hi = chunks[chunkIdx][pos++];
          codeUnits.push(lo | (hi << 8));
        }
      } else {
        for (let i = 0; i < take; i++) {
          codeUnits.push(chunks[chunkIdx][pos++]);
        }
      }
      charsLeft -= take;
    }

    if (richRuns > 0) skip(richRuns * 4);
    if (extLen > 0) skip(extLen);
    strings.push(String.fromCharCode(...codeUnits));
  }

  return strings;
}

function parseFirstSheetRows(workbook: Uint8Array): Array<Array<string | number>> {
  const dv = new DataView(workbook.buffer, workbook.byteOffset, workbook.byteLength);
  let offset = 0;
  let sst: string[] = [];
  let inFirstSheet = false;
  let seenFirstSheet = false;
  const rows = new Map<number, Map<number, string | number>>();

  const setCell = (r: number, c: number, val: string | number) => {
    let row = rows.get(r);
    if (!row) {
      row = new Map();
      rows.set(r, row);
    }
    row.set(c, val);
  };

  while (offset + 4 <= workbook.length) {
    const type = dv.getUint16(offset, true);
    const len = dv.getUint16(offset + 2, true);
    const dataStart = offset + 4;
    const dataEnd = dataStart + len;
    if (dataEnd > workbook.length) break;

    if (type === 0x0809 && len >= 4) {
      // BOF
      const substreamType = dv.getUint16(dataStart + 2, true);
      if (substreamType === 0x0010 && !seenFirstSheet) {
        inFirstSheet = true;
        seenFirstSheet = true;
      }
    } else if (type === 0x000a && inFirstSheet) {
      // EOF of first worksheet
      break;
    } else if (type === 0x00fc) {
      // SST + any following CONTINUE (0x003c) records
      const sstChunks: Uint8Array[] = [workbook.subarray(dataStart, dataEnd)];
      let next = dataEnd;
      while (next + 4 <= workbook.length) {
        const nextType = dv.getUint16(next, true);
        const nextLen = dv.getUint16(next + 2, true);
        if (nextType !== 0x003c || next + 4 + nextLen > workbook.length) break;
        sstChunks.push(workbook.subarray(next + 4, next + 4 + nextLen));
        next += 4 + nextLen;
      }
      sst = parseSstRecords(sstChunks);
      offset = next;
      continue;
    } else if (inFirstSheet) {
      if (type === 0x00fd && len >= 10) {
        // LABELSST
        const r = dv.getUint16(dataStart, true);
        const c = dv.getUint16(dataStart + 2, true);
        const idx = dv.getUint32(dataStart + 6, true);
        if (idx < sst.length) setCell(r, c, sst[idx]);
      } else if (type === 0x0203 && len >= 14) {
        // NUMBER
        const r = dv.getUint16(dataStart, true);
        const c = dv.getUint16(dataStart + 2, true);
        const num = dv.getFloat64(dataStart + 6, true);
        setCell(r, c, num);
      } else if (type === 0x027e && len >= 10) {
        // RK
        const r = dv.getUint16(dataStart, true);
        const c = dv.getUint16(dataStart + 2, true);
        const rk = dv.getInt32(dataStart + 6, true);
        setCell(r, c, decodeRk(rk));
      } else if (type === 0x00bd && len >= 12) {
        // MULRK
        const r = dv.getUint16(dataStart, true);
        const firstCol = dv.getUint16(dataStart + 2, true);
        const lastCol = dv.getUint16(dataEnd - 2, true);
        for (let c = firstCol; c <= lastCol; c++) {
          const rkOffset = dataStart + 4 + (c - firstCol) * 6 + 2;
          if (rkOffset + 4 > dataEnd - 2) break;
          setCell(r, c, decodeRk(dv.getInt32(rkOffset, true)));
        }
      } else if (type === 0x0204 && len >= 9) {
        // LABEL
        const r = dv.getUint16(dataStart, true);
        const c = dv.getUint16(dataStart + 2, true);
        const charCount = dv.getUint16(dataStart + 6, true);
        const isUtf16 = (workbook[dataStart + 8] & 0x01) !== 0;
        const slice = workbook.subarray(
          dataStart + 9,
          Math.min(dataEnd, dataStart + 9 + charCount * (isUtf16 ? 2 : 1)),
        );
        const text = isUtf16
          ? new TextDecoder("utf-16le").decode(slice)
          : new TextDecoder("latin1").decode(slice);
        setCell(r, c, text);
      }
    }

    offset = dataEnd;
  }

  const maxRow = rows.size ? Math.max(...rows.keys()) : -1;
  const result: Array<Array<string | number>> = [];
  for (let r = 0; r <= maxRow; r++) {
    const row = rows.get(r);
    if (!row) {
      result.push([]);
      continue;
    }
    const maxCol = Math.max(...row.keys());
    const arr: Array<string | number> = [];
    for (let c = 0; c <= maxCol; c++) {
      arr.push(row.get(c) ?? "");
    }
    result.push(arr);
  }
  return result;
}

function parseIsoDate(raw: string | number): string | null {
  const s = String(raw).trim();
  if (!/^\d{8}$/.test(s)) return null;
  const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ms) ? iso : null;
}

export function parseCsiIndicatorXls(
  code: string,
  buffer: ArrayBuffer,
  sourceUrl: string,
): IndexValuationItem {
  const workbook = extractWorkbookStream(buffer);
  const rows = parseFirstSheetRows(workbook);
  if (rows.length < 2) throw new Error(`CSI ${code}: empty workbook`);

  const headers = rows[0].map((cell) => String(cell).trim());
  const peCol = headers.indexOf("市盈率1（总股本）P/E1");
  const divCol = headers.indexOf("股息率1（总股本）D/P1");
  if (peCol < 0 || divCol < 0) {
    throw new Error(`CSI ${code}: expected valuation columns not found`);
  }

  const history = new Map<string, [number, number]>();
  let indexName = "";

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length <= Math.max(peCol, divCol)) continue;
    const rowCode = String(row[1] ?? "").trim();
    if (rowCode !== code) throw new Error(`CSI ${code}: unexpected index code ${rowCode}`);
    if (!indexName && row[3]) indexName = String(row[3]).trim();

    const day = parseIsoDate(row[0] ?? "");
    const peVal = Number(row[peCol]);
    const divVal = Number(row[divCol]);
    if (
      day &&
      Number.isFinite(peVal) &&
      Number.isFinite(divVal) &&
      peVal > 0 &&
      divVal >= 0
    ) {
      history.set(day, [peVal, divVal]);
    }
  }

  const dates = [...history.keys()].sort();
  if (dates.length < 20) {
    throw new Error(`CSI ${code}: incomplete valuation history (${dates.length})`);
  }

  const recent = dates.slice(-20);
  const peSeries = recent.map((d) => history.get(d)![0]);
  const divSeries = recent.map((d) => history.get(d)![1]);
  const latestPe = peSeries[peSeries.length - 1];
  const latestDiv = divSeries[divSeries.length - 1];

  const calcPercentile = (series: number[], current: number) =>
    Math.round(((100 * series.filter((v) => v <= current).length) / series.length) * 10) / 10;

  return {
    code,
    name: indexName || STATIC_INDEX_VALUATIONS.find((v) => v.code === code)?.name || code,
    source: sourceUrl,
    start: recent[0],
    end: recent[recent.length - 1],
    samples: recent.length,
    pe: {
      value: latestPe,
      percentile: calcPercentile(peSeries, latestPe),
    },
    dividendYield: {
      value: latestDiv,
      percentile: calcPercentile(divSeries, latestDiv),
    },
  };
}

export async function fetchCsiValuationSnapshot(
  code: string,
  timeoutMs = 8_000,
): Promise<IndexValuationItem> {
  const url = `${CSI_INDICATOR_BASE}${code}indicator.xls`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; TrendLens/1.0)",
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`CSI ${code} HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();
  return parseCsiIndicatorXls(code, buffer, url);
}

export async function fetchAllCsiValuations(
  timeoutMs = 8_000,
): Promise<IndexValuationItem[]> {
  const results = await Promise.allSettled(
    CSI_INDEX_CODES.map((code) => fetchCsiValuationSnapshot(code, timeoutMs)),
  );

  const items: IndexValuationItem[] = [];
  for (let i = 0; i < CSI_INDEX_CODES.length; i++) {
    const result = results[i];
    if (result.status === "fulfilled") {
      items.push(result.value);
    }
  }
  return items;
}

export function mergeValuationSnapshots(
  primary: IndexValuationItem[],
  fallback: IndexValuationItem[] = STATIC_INDEX_VALUATIONS,
): IndexValuationItem[] {
  const byCode = new Map<string, IndexValuationItem>();
  for (const item of fallback) {
    byCode.set(item.code, item);
  }
  for (const item of primary) {
    const existing = byCode.get(item.code);
    if (!existing || item.end >= existing.end) {
      byCode.set(item.code, item);
    }
  }
  return CSI_INDEX_CODES.map((code) => byCode.get(code)).filter(
    (item): item is IndexValuationItem => Boolean(item),
  );
}
