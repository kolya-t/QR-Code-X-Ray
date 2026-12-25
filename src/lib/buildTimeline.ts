import type { QrCode } from '../qr/encoder';
import { fillCell, type Ctx, type Geometry } from './drawQr';
import { DATA, EC, INK, mix, RULE, TYPE_COLOR, WHITE, xrayColor } from './palette';

export interface Stage {
  key: 'finder' | 'timing' | 'reserve' | 'data' | 'ec' | 'mask' | 'format';
  start: number;
  end: number;
}

export interface Timeline {
  stages: Stage[];
  duration: number;
  /** The number of data bits on the route: Reed–Solomon bits follow. */
  dataBits: number;
}

export function buildTimeline(qr: QrCode): Timeline {
  const dataBits = qr.codewords.filter((c) => c.kind === 'data').length * 8;
  const flow = Math.min(12, 6 + qr.path.length / 260);
  const share = Math.min(0.7, Math.max(0.3, dataBits / qr.path.length));
  const plan: [Stage['key'], number][] = [
    ['finder', 1.1],
    ['timing', 0.8],
    ['reserve', 0.7],
    ['data', flow * share],
    ['ec', flow * (1 - share)],
    ['mask', 1.8],
    ['format', 0.8],
  ];
  let t = 0;
  const stages = plan.map(([key, length]) => ({ key, start: t, end: (t += length) }));
  return { stages, duration: t, dataBits };
}

/** How many modules the snake has laid down by the moment t (a fraction). */
export function flowPosition(qr: QrCode, tl: Timeline, t: number): number {
  const data = tl.stages[3];
  const ec = tl.stages[4];
  if (t <= data.start) return 0;
  if (t < data.end) return ((t - data.start) / (data.end - data.start)) * tl.dataBits;
  if (t < ec.end) return tl.dataBits + ((t - ec.start) / (ec.end - ec.start)) * (qr.path.length - tl.dataBits);
  return qr.path.length;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - (1 - v) ** 3;
const TRAIL = 30;

/** One frame of the build. A pure function of time: seeking to any point gives the exact frame. */
export function drawBuild(ctx: Ctx, g: Geometry, qr: QrCode, tl: Timeline, t: number, xray: boolean) {
  const { size, modules, path } = qr;
  const [finder, timing, reserve, , , mask, format] = tl.stages;
  const p = (s: Stage) => clamp((t - s.start) / (s.end - s.start));
  const tone = (i: number, dark: boolean) => (xray ? xrayColor(modules[i].type, dark) : dark ? INK : WHITE);

  // An empty grid in place of the future symbol.
  ctx.strokeStyle = mix(WHITE, RULE, 0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 0; k <= size; k++) {
    const v = Math.round(k * g.cell) + 0.5;
    ctx.moveTo(g.ox + v, g.oy); ctx.lineTo(g.ox + v, g.oy + size * g.cell);
    ctx.moveTo(g.ox, g.oy + v); ctx.lineTo(g.ox + size * g.cell, g.oy + v);
  }
  ctx.stroke();

  const fp = p(finder);
  const tp = p(timing);
  const rp = p(reserve);
  const gp = p(format);
  // The mask: dots on the modules about to flip for the first half of the stage, then a click.
  const mp = p(mask);
  const preview = clamp(mp / 0.35);
  const flip = clamp((mp - 0.6) / 0.22);

  // The eyes land one after another, like a stamp.
  for (let id = 0; id < 3; id++) {
    const k = easeOut(clamp(fp * 3 - id));
    if (k <= 0) continue;
    const cx = g.ox + (id === 1 ? size - 3.5 : 3.5) * g.cell;
    const cy = g.oy + (id === 2 ? size - 3.5 : 3.5) * g.cell;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(cx, cy);
    ctx.scale(1.35 - 0.35 * k, 1.35 - 0.35 * k);
    ctx.translate(-cx, -cy);
    modules.forEach((m, i) => {
      if (m.finderId === id) fillCell(ctx, g, m.row, m.col, tone(i, m.value === 1));
    });
    ctx.restore();
  }

  modules.forEach((m, i) => {
    if (m.type === 'timing') {
      const along = Math.max(m.row, m.col) / size;
      if (along <= tp * 1.05 && tp > 0) fillCell(ctx, g, m.row, m.col, tone(i, m.value === 1));
    } else if (m.type === 'alignment' || m.type === 'dark') {
      if (rp > 0) {
        ctx.globalAlpha = rp;
        fillCell(ctx, g, m.row, m.col, tone(i, m.value === 1));
        ctx.globalAlpha = 1;
      }
    } else if (m.type === 'format' && rp > 0) {
      ctx.globalAlpha = rp;
      const written = gp > (14 - m.formatBit) / 15;
      fillCell(ctx, g, m.row, m.col, written ? tone(i, m.value === 1) : mix(WHITE, TYPE_COLOR.format, 0.28));
      ctx.globalAlpha = 1;
    }
  });

  // The stream of bits.
  const pos = flowPosition(qr, tl, t);
  const placed = Math.min(path.length, Math.floor(pos));
  const flowing = pos > 0 && pos < path.length;
  for (let order = 0; order < placed; order++) {
    const i = path[order];
    const m = modules[i];
    const masked = m.flipped && flip >= 0.5;
    const dark = (masked ? m.value : m.raw) === 1;
    let color = tone(i, dark);
    const age = pos - order;
    if (flowing && age < TRAIL) {
      // Fresh bits are brighter: the stream is visible without blur or glow.
      const heat = 1 - age / TRAIL;
      const bright = m.type === 'ec' ? '#4FB79B' : '#4C9BE8';
      color = dark ? mix(color, bright, heat * 0.75) : mix(color, bright, heat * 0.45);
    }
    if (m.flipped && flip > 0 && flip < 1) {
      const w = Math.abs(Math.cos(flip * Math.PI));
      ctx.fillStyle = color;
      ctx.fillRect(g.ox + (m.col + (1 - w) / 2) * g.cell, g.oy + m.row * g.cell, g.cell * w, g.cell);
    } else fillCell(ctx, g, m.row, m.col, color);
    if (m.flipped && preview > 0 && flip === 0) {
      ctx.globalAlpha = preview;
      ctx.fillStyle = dark ? WHITE : INK;
      const d = g.cell * 0.3;
      ctx.fillRect(g.ox + m.col * g.cell + (g.cell - d) / 2, g.oy + m.row * g.cell + (g.cell - d) / 2, d, d);
      ctx.globalAlpha = 1;
    }
  }

  if (flowing) {
    const center = (order: number): [number, number] => {
      const m = modules[path[order]];
      return [g.ox + (m.col + 0.5) * g.cell, g.oy + (m.row + 0.5) * g.cell];
    };
    const head = Math.min(path.length - 1, placed);
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    for (let k = Math.max(1, head - 16); k <= head; k++) {
      ctx.globalAlpha = 0.75 * (1 - (head - k) / 17);
      ctx.lineWidth = Math.max(1, g.cell * 0.1);
      ctx.beginPath();
      ctx.moveTo(...center(k - 1));
      ctx.lineTo(...center(k));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const m = modules[path[head]];
    const grow = g.cell * 0.4;
    const x = g.ox + m.col * g.cell - grow;
    const y = g.oy + m.row * g.cell - grow;
    const e = g.cell + grow * 2;
    ctx.fillStyle = m.type === 'ec' ? EC : m.type === 'data' ? DATA : INK;
    ctx.fillRect(x, y, e, e);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, e, e);
    ctx.fillStyle = WHITE;
    ctx.font = `600 ${Math.round(e * 0.68)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(m.raw), x + e / 2, y + e / 2 + e * 0.04);
  }
}

/** The clock of the build: time lives outside React so that the canvas paints 60 frames per second. */
export class BuildClock {
  t = 0;
  playing = false;
  speed = 1;
  private listeners = new Set<() => void>();

  constructor(readonly timeline: Timeline) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private emit() {
    this.listeners.forEach((fn) => fn());
  }
  get done() {
    return this.t >= this.timeline.duration;
  }
  seek(t: number) {
    this.t = Math.min(this.timeline.duration, Math.max(0, t));
    this.emit();
  }
  play() {
    if (this.done) this.t = 0;
    this.playing = true;
    this.emit();
  }
  pause() {
    this.playing = false;
    this.emit();
  }
  setSpeed(speed: number) {
    this.speed = speed;
    this.emit();
  }
  /** Advance by dt seconds. Called once per frame. */
  tick(dt: number) {
    if (!this.playing) return;
    this.t = Math.min(this.timeline.duration, this.t + dt * this.speed);
    if (this.done) this.playing = false;
    this.emit();
  }
}
