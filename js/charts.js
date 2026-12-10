// Tiny dependency-free SVG charts.

import { esc, fmtShort, fmtNum } from './utils.js';

/**
 * Line chart.
 * @param {{key:string,value:number}[]} pts
 * @param {{height?:number, goal?:number, color?:string, unit?:string, digits?:number, trend?:boolean}} o
 */
export function lineChart(pts, o = {}) {
  const W = 340, H = o.height || 170, P = { l: 36, r: 12, t: 14, b: 24 };
  if (!pts.length) return emptyChart(H, o.empty);
  const vals = pts.map(p => p.value);
  if (o.goal) vals.push(o.goal);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12;
  min -= pad; max += pad;
  const n = pts.length;
  const xs = i => P.l + (n === 1 ? (W - P.l - P.r) / 2 : (i / (n - 1)) * (W - P.l - P.r));
  const ys = v => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const color = o.color || 'var(--accent)';
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(p.value).toFixed(1)}`).join(' ');
  const area = `${path} L${xs(n - 1).toFixed(1)},${H - P.b} L${xs(0).toFixed(1)},${H - P.b} Z`;
  const gridVals = [min + pad, (min + max) / 2, max - pad];
  const gid = 'g' + Math.random().toString(36).slice(2, 7);

  // 7-point moving average trend line
  let trend = '';
  if (o.trend && n >= 5) {
    const ma = pts.map((_, i) => {
      const win = pts.slice(Math.max(0, i - 6), i + 1).map(p => p.value);
      return win.reduce((a, b) => a + b, 0) / win.length;
    });
    trend = `<path d="${ma.map((v, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--text-dim)" stroke-width="1.5" stroke-dasharray="4 3" />`;
  }

  const labelIdx = n <= 6 ? pts.map((_, i) => i) : [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1];
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || 'chart')}">
    <defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${gridVals.map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(v)}" y2="${ys(v)}" class="grid"/><text x="${P.l - 6}" y="${ys(v) + 4}" class="axis" text-anchor="end">${fmtNum(v, o.digits ?? 0)}</text>`).join('')}
    ${o.goal ? `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(o.goal)}" y2="${ys(o.goal)}" class="goal-line"/><text x="${W - P.r}" y="${ys(o.goal) - 4}" class="axis goal-label" text-anchor="end">goal ${fmtNum(o.goal, 1)}</text>` : ''}
    <path d="${area}" fill="url(#${gid})"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${trend}
    ${n <= 40 ? pts.map((p, i) => `<circle cx="${xs(i)}" cy="${ys(p.value)}" r="${n > 20 ? 2 : 3.2}" fill="${color}"><title>${esc(p.key)}: ${fmtNum(p.value, o.digits ?? 1)}${o.unit ? ' ' + o.unit : ''}</title></circle>`).join('') : ''}
    ${labelIdx.map(i => `<text x="${xs(i)}" y="${H - 6}" class="axis" text-anchor="middle">${fmtShort(pts[i].key)}</text>`).join('')}
  </svg>`;
}

/** Bar chart with optional goal line. */
export function barChart(pts, o = {}) {
  const W = 340, H = o.height || 160, P = { l: 36, r: 8, t: 14, b: 24 };
  if (!pts.length || pts.every(p => !p.value)) return emptyChart(H, o.empty);
  const max = Math.max(...pts.map(p => p.value || 0), o.goal || 0) * 1.12 || 1;
  const n = pts.length;
  const bw = (W - P.l - P.r) / n;
  const ys = v => P.t + (1 - v / max) * (H - P.t - P.b);
  const color = o.color || 'var(--accent)';
  const every = Math.ceil(n / 8);
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || 'chart')}">
    ${[0.5, 1].map(f => `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(max / 1.12 * f)}" y2="${ys(max / 1.12 * f)}" class="grid"/><text x="${P.l - 6}" y="${ys(max / 1.12 * f) + 4}" class="axis" text-anchor="end">${compact(max / 1.12 * f)}</text>`).join('')}
    ${pts.map((p, i) => {
      const v = p.value || 0;
      const hit = o.goal && v >= o.goal;
      const over = o.goalIsMax && o.goal && v > o.goal;
      const c = over ? 'var(--danger)' : hit && !o.goalIsMax ? 'var(--gold)' : color;
      const y = ys(v);
      return `<rect x="${(P.l + i * bw + bw * 0.18).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${Math.max(0, H - P.b - y).toFixed(1)}" rx="3" fill="${c}" opacity="${v ? 1 : 0.25}"><title>${esc(p.key)}: ${fmtNum(v)}</title></rect>`;
    }).join('')}
    ${o.goal ? `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(o.goal)}" y2="${ys(o.goal)}" class="goal-line"/>` : ''}
    ${pts.map((p, i) => ((i % every === 0 && (n - 1 - i >= every * 0.6 || i === n - 1)) || i === n - 1) ? `<text x="${P.l + i * bw + bw / 2}" y="${H - 6}" class="axis" text-anchor="middle">${o.labelFn ? o.labelFn(p.key) : fmtShort(p.key)}</text>` : '').join('')}
  </svg>`;
}

/** Circular progress ring. */
export function ring(pct, { size = 120, stroke = 12, color = 'var(--accent)', track = 'var(--surface-3)', inner = '' } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct || 0));
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset .6s ease"/>
    </svg>
    <div class="ring-inner">${inner}</div>
  </div>`;
}

function compact(v) {
  if (v >= 1000) return (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k';
  return v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
}

function emptyChart(H, msg = 'No data yet') {
  return `<div class="chart-empty" style="height:${H * 0.7}px">${esc(msg)}</div>`;
}
