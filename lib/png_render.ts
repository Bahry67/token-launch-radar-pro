import { deflateSync } from 'node:zlib';

const FONT: Record<string, string[]> = {
  ' ': ['00000','00000','00000','00000','00000','00000','00000'],
  'A': ['01110','10001','10001','11111','10001','10001','10001'],
  'B': ['11110','10001','10001','11110','10001','10001','11110'],
  'C': ['01111','10000','10000','10000','10000','10000','01111'],
  'D': ['11110','10001','10001','10001','10001','10001','11110'],
  'E': ['11111','10000','10000','11110','10000','10000','11111'],
  'F': ['11111','10000','10000','11110','10000','10000','10000'],
  'G': ['01111','10000','10000','10111','10001','10001','01110'],
  'H': ['10001','10001','10001','11111','10001','10001','10001'],
  'I': ['01110','00100','00100','00100','00100','00100','01110'],
  'J': ['00111','00010','00010','00010','10010','10010','01100'],
  'K': ['10001','10010','10100','11000','10100','10010','10001'],
  'L': ['10000','10000','10000','10000','10000','10000','11111'],
  'M': ['10001','11011','10101','10101','10001','10001','10001'],
  'N': ['10001','11001','10101','10011','10001','10001','10001'],
  'O': ['01110','10001','10001','10001','10001','10001','01110'],
  'P': ['11110','10001','10001','11110','10000','10000','10000'],
  'Q': ['01110','10001','10001','10001','10101','10010','01101'],
  'R': ['11110','10001','10001','11110','10100','10010','10001'],
  'S': ['01111','10000','10000','01110','00001','00001','11110'],
  'T': ['11111','00100','00100','00100','00100','00100','00100'],
  'U': ['10001','10001','10001','10001','10001','10001','01110'],
  'V': ['10001','10001','10001','10001','10001','01010','00100'],
  'W': ['10001','10001','10001','10101','10101','11011','10001'],
  'X': ['10001','10001','01010','00100','01010','10001','10001'],
  'Y': ['10001','10001','01010','00100','00100','00100','00100'],
  'Z': ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','10000','11110','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '.': ['00000','00000','00000','00000','00000','01100','01100'],
  ',': ['00000','00000','00000','00000','00100','00100','01000'],
  ':': ['00000','01100','01100','00000','01100','01100','00000'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '$': ['00100','01111','10100','01110','00101','11110','00100'],
  '%': ['11001','11010','00100','00100','01011','10011','00000'],
  '/': ['00001','00010','00100','00100','01000','10000','00000'],
  '#': ['01010','11111','01010','01010','11111','01010','00000'],
  '(': ['00010','00100','01000','01000','01000','00100','00010'],
  ')': ['01000','00100','00010','00010','00010','00100','01000'],
  '~': ['00000','00000','01001','10110','00000','00000','00000'],
};

class Canvas {
  w: number;
  h: number;
  buf: Uint8Array;
  constructor(w: number, h: number, bg: [number, number, number]) {
    this.w = w;
    this.h = h;
    this.buf = new Uint8Array(w * h * 3);
    this.rect(0, 0, w, h, bg);
  }
  rect(x: number, y: number, w: number, h: number, c: [number, number, number]) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + w));
    const y1 = Math.min(this.h, Math.floor(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * this.w + xx) * 3;
        this.buf[i] = c[0];
        this.buf[i + 1] = c[1];
        this.buf[i + 2] = c[2];
      }
    }
  }
  box(x: number, y: number, w: number, h: number, fill: [number, number, number], border: [number, number, number]) {
    this.rect(x, y, w, h, fill);
    this.rect(x, y, w, 1, border);
    this.rect(x, y + h - 1, w, 1, border);
    this.rect(x, y, 1, h, border);
    this.rect(x + w - 1, y, 1, h, border);
  }
  text(x: number, y: number, str: string, c: [number, number, number], scale = 2) {
    const s = str.toUpperCase();
    let cx = Math.floor(x);
    for (let k = 0; k < s.length; k++) {
      const g = FONT[s[k]] || FONT[' '];
      for (let r = 0; r < 7; r++) {
        for (let col = 0; col < 5; col++) {
          if (g[r][col] === '1') {
            this.rect(cx + col * scale, y + r * scale, scale, scale, c);
          }
        }
      }
      cx += 6 * scale;
    }
  }
  toPng(): Buffer {
    const raw = Buffer.alloc(this.h * (1 + this.w * 3));
    for (let y = 0; y < this.h; y++) {
      const rowStart = y * (1 + this.w * 3);
      raw[rowStart] = 0;
      raw.set(this.buf.subarray(y * this.w * 3, (y + 1) * this.w * 3), rowStart + 1);
    }
    const idat = deflateSync(raw, { level: 6 });
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    const chunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length, 0);
      const t = Buffer.from(type, 'ascii');
      const crcBuf = Buffer.concat([t, data]);
      let crc = 0xffffffff;
      for (let i = 0; i < crcBuf.length; i++) {
        crc ^= crcBuf[i];
        for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      const cOut = Buffer.alloc(4);
      cOut.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
      return Buffer.concat([len, t, data, cOut]);
    };
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('IDAT', idat),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

export interface RenderRow {
  rank: number;
  name: string;
  slug: string;
  category: string;
  tvl_usd: number;
  change_7d: number | null;
  implied_value_usd: number;
  est_airdrop_pool_usd: number;
  signal_score: number;
  in_watchlist: boolean;
  farm_steps: string[];
  chains: string[];
}

const fmtUsd = (n: number) =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n)}`;

function wrapLines(s: string, width: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > width) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = cur ? `${cur} ${w}` : w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

export function renderScreenshot(
  rows: RenderRow[],
  meta: { as_of: string; total_scanned: number; watchlist_covered: number; watchlist_total: number },
  selectedIdx: number,
  watchOnly: boolean,
): Buffer {
  const cv = new Canvas(1280, 800, [10, 13, 20]);
  const PANEL: [number, number, number] = [17, 22, 34];
  const PANEL2: [number, number, number] = [23, 30, 46];
  const BORDER: [number, number, number] = [37, 47, 69];
  const TEXT: [number, number, number] = [230, 236, 245];
  const MUTED: [number, number, number] = [139, 155, 180];
  const CYAN: [number, number, number] = [34, 211, 238];
  const AMBER: [number, number, number] = [245, 158, 11];
  const GREEN: [number, number, number] = [52, 211, 153];
  const RED: [number, number, number] = [248, 113, 113];

  cv.box(0, 0, 1280, 82, PANEL, BORDER);
  cv.box(24, 18, 42, 42, [14, 165, 233], CYAN);
  cv.text(33, 32, 'TR', [255, 255, 255], 2);
  cv.text(80, 20, 'TOKEN LAUNCH RADAR', TEXT, 3);
  cv.text(80, 48, `SNAPSHOT ${meta.as_of}  |  ${meta.total_scanned} SCANNED  |  ${rows.length} PRE-TOKEN RANKED`, MUTED, 1);

  const kpis = [
    ['RANKED', String(rows.length)],
    ['WATCHLIST', `${meta.watchlist_covered}/${meta.watchlist_total}`],
    ['TOP VALUE', rows[0] ? fmtUsd(rows[0].implied_value_usd) : '-'],
  ];
  kpis.forEach(([lbl, val], i) => {
    const kx = 820 + i * 148;
    cv.box(kx, 14, 138, 54, PANEL2, BORDER);
    cv.text(kx + 12, 22, lbl, MUTED, 1);
    cv.text(kx + 12, 40, val, CYAN, 2);
  });

  cv.box(0, 82, 1280, 50, [10, 13, 20], BORDER);
  cv.box(24, 92, 460, 30, PANEL, BORDER);
  cv.text(36, 102, 'SEARCH PROTOCOL, SLUG, OR CHAIN...', MUTED, 1);
  cv.box(500, 92, 180, 30, PANEL, BORDER);
  cv.text(512, 102, 'ALL CATEGORIES', TEXT, 1);
  cv.box(696, 92, 210, 30, PANEL, BORDER);
  cv.text(708, 102, 'SORT: IMPLIED VALUE', TEXT, 1);
  cv.box(922, 92, 165, 30, watchOnly ? [55, 40, 15] : PANEL, watchOnly ? AMBER : BORDER);
  cv.text(936, 102, watchOnly ? 'WATCHLIST: ON' : 'WATCHLIST ONLY', watchOnly ? AMBER : TEXT, 1);

  const viewRows = watchOnly ? rows.filter((r) => r.in_watchlist) : rows;
  const active = viewRows[Math.min(selectedIdx, Math.max(0, viewRows.length - 1))] || rows[0];

  cv.box(24, 148, 740, 628, PANEL, BORDER);
  cv.box(24, 148, 740, 34, PANEL2, BORDER);
  cv.text(38, 160, '#', MUTED, 1);
  cv.text(68, 160, 'PROTOCOL', MUTED, 1);
  cv.text(224, 160, 'CATEGORY', MUTED, 1);
  cv.text(406, 160, 'TVL', MUTED, 1);
  cv.text(490, 160, '7D', MUTED, 1);
  cv.text(566, 160, 'IMPLIED VAL', MUTED, 1);
  cv.text(692, 160, 'SIG', MUTED, 1);

  viewRows.slice(0, 15).forEach((r, idx) => {
    const ry = 184 + idx * 39;
    const isSel = active && r.slug === active.slug;
    if (isSel) cv.rect(25, ry, 738, 38, [20, 44, 62]);
    cv.rect(25, ry + 38, 738, 1, BORDER);
    const chg = r.change_7d == null ? '-' : `${r.change_7d >= 0 ? '+' : ''}${r.change_7d.toFixed(1)}%`;
    cv.text(38, ry + 12, String(r.rank), TEXT, 1);
    cv.text(68, ry + 12, r.name.slice(0, 22), TEXT, 1);
    cv.text(224, ry + 12, r.category.slice(0, 14), MUTED, 1);
    if (r.in_watchlist) cv.text(362, ry + 12, 'WL', AMBER, 1);
    cv.text(406, ry + 12, fmtUsd(r.tvl_usd), TEXT, 1);
    cv.text(490, ry + 12, chg, (r.change_7d ?? 0) >= 0 ? GREEN : RED, 1);
    cv.text(566, ry + 12, fmtUsd(r.implied_value_usd), CYAN, 1);
    cv.text(692, ry + 12, String(r.signal_score), TEXT, 1);
  });

  cv.box(780, 148, 476, 628, PANEL, BORDER);
  if (active) {
    cv.box(798, 166, 54, 24, [18, 48, 62], CYAN);
    cv.text(808, 174, `#${active.rank}`, CYAN, 1);
    if (active.in_watchlist) {
      cv.box(860, 166, 92, 24, [55, 40, 15], AMBER);
      cv.text(870, 174, 'WATCHLIST', AMBER, 1);
    }
    cv.text(798, 202, active.name.slice(0, 24), TEXT, 2);
    cv.text(798, 224, `${active.slug.slice(0, 32)}  |  ${active.category}`, MUTED, 1);
    cv.text(1090, 174, 'IMPLIED VALUE', MUTED, 1);
    cv.text(1090, 194, fmtUsd(active.implied_value_usd), CYAN, 2);

    const dMetrics = [
      ['TVL', fmtUsd(active.tvl_usd)],
      ['7D GROWTH', active.change_7d == null ? 'N/A' : `${active.change_7d >= 0 ? '+' : ''}${active.change_7d.toFixed(1)}%`],
      ['AIRDROP POOL', fmtUsd(active.est_airdrop_pool_usd)],
      ['SIGNAL SCORE', `${active.signal_score} / 100`],
    ];
    dMetrics.forEach(([l, v], i) => {
      const mx = 798 + (i % 2) * 224;
      const my = 250 + Math.floor(i / 2) * 62;
      cv.box(mx, my, 214, 52, PANEL2, BORDER);
      cv.text(mx + 12, my + 10, l, MUTED, 1);
      cv.text(mx + 12, my + 28, v, TEXT, 2);
    });

    cv.text(798, 390, 'ACTIONABLE FARM PLAN', MUTED, 1);
    active.farm_steps.slice(0, 4).forEach((step, idx) => {
      const sy = 412 + idx * 84;
      cv.box(798, sy, 440, 76, PANEL2, BORDER);
      const lines = wrapLines(`${idx + 1}. ${step}`, 66);
      lines.forEach((ln, li) => {
        cv.text(810, sy + 10 + li * 16, ln, li === 0 ? TEXT : MUTED, 1);
      });
    });
  }
  return cv.toPng();
}
