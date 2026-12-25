/** A timed measurement: whole-run totals and one summary per minute. No raw frames are kept. */

export const maxRunMinutes = 60;

/** `?run=10` records ten minutes; anything that is not a positive number up to the limit is ignored. */
export function runMinutes(search: string): number | null {
  const minutes = Number(new URLSearchParams(search).get('run') ?? '');
  return minutes > 0 && minutes <= maxRunMinutes ? minutes : null;
}

/** Counts in 0.1 ms buckets; the last one holds everything from 200 ms up. */
class Histogram {
  private readonly buckets = new Uint32Array(2001);
  count = 0;
  max = 0;

  add(ms: number) {
    this.buckets[Math.min(this.buckets.length - 1, Math.round(ms * 10))]!++;
    this.count++;
    this.max = Math.max(this.max, ms);
  }
  /** Nearest rank, to 0.1 ms; a rank in the last bucket reports the longest value. */
  percentile(p: number): number | null {
    if (!this.count) return null;
    const rank = Math.max(1, Math.ceil(p * this.count));
    let seen = 0;
    for (let i = 0; i < this.buckets.length - 1; i++) {
      seen += this.buckets[i]!;
      if (seen >= rank) return i / 10;
    }
    return this.max;
  }
}

class Stats {
  private readonly frames = new Histogram();
  private readonly inputs = new Histogram();
  private over50 = 0;
  private over100 = 0;
  totalMs = 0;

  frame(ms: number) {
    this.frames.add(ms);
    this.totalMs += ms;
    if (ms > 50) this.over50++;
    if (ms > 100) this.over100++;
  }
  input(ms: number) { this.inputs.add(ms); }
  get empty() { return !this.frames.count; }
  summary() {
    const { count } = this.frames;
    return {
      frames: count,
      recordedMs: this.totalMs,
      averageFps: this.totalMs > 0 ? 1000 * count / this.totalMs : null,
      frameP50Ms: this.frames.percentile(0.5),
      frameP95Ms: this.frames.percentile(0.95),
      frameMaxMs: count ? this.frames.max : null,
      slowFrameShare: count ? this.over50 / count : null,
      framesOver100Ms: this.over100,
      inputs: this.inputs.count,
      inputLatencyP50Ms: this.inputs.percentile(0.5),
      inputLatencyP95Ms: this.inputs.percentile(0.95),
    };
  }
}

export type MinuteSummary = ReturnType<Stats['summary']> & { minute: number };

/**
 * The run lasts `durationMs` of visible frame time. Time with the page hidden is neither a frame
 * nor part of the run; it only marks the run as interrupted.
 */
export class PerfRun {
  private readonly total = new Stats();
  private current = new Stats();
  private readonly minutes: MinuteSummary[] = [];
  private previous: number | undefined;
  private pending: number[] = [];
  private hiddenAt: number | undefined;
  private hiddenCount = 0;
  private hiddenMs = 0;
  private hiddenDraws = 0;

  constructor(private readonly durationMs: number) {}

  get done() { return this.total.totalMs >= this.durationMs; }

  input(time: number) {
    if (this.hiddenAt === undefined && !this.done && this.pending.length < 100) this.pending.push(time);
  }
  draw(time: number) {
    if (this.done) return;
    if (this.hiddenAt !== undefined) { this.hiddenDraws++; return; }
    if (this.previous !== undefined) {
      const interval = time - this.previous;
      this.current.frame(interval);
      this.total.frame(interval);
    }
    this.previous = time;
    for (const input of this.pending) {
      this.current.input(time - input);
      this.total.input(time - input);
    }
    this.pending = [];
    if (!this.current.empty && (this.done || this.total.totalMs >= (this.minutes.length + 1) * 60_000)) {
      this.minutes.push({ minute: this.minutes.length + 1, ...this.current.summary() });
      this.current = new Stats();
    }
  }
  /** Discard the interval across a pause without marking the page hidden. */
  pause() {
    this.previous = undefined;
    this.pending = [];
  }
  hide(time: number) {
    if (this.done || this.hiddenAt !== undefined) return;
    this.hiddenAt = time;
    this.hiddenCount++;
    this.pause();
  }
  show(time: number) {
    if (this.hiddenAt === undefined) return;
    this.hiddenMs += time - this.hiddenAt;
    this.hiddenAt = undefined;
  }
  result() {
    return {
      runMs: this.durationMs,
      interrupted: this.hiddenCount > 0,
      hiddenCount: this.hiddenCount,
      hiddenMs: this.hiddenMs,
      hiddenDraws: this.hiddenDraws,
      total: this.total.summary(),
      minutes: [...this.minutes],
    };
  }
}

export type RunReport = ReturnType<PerfRun['result']> & {
  commit: string; renderer: 'webgl' | 'canvas' | null; size: string; cap: number; scene: string; userAgent: string;
  startedAt: string; finishedAt: string; callbacks: number; liveObjects: number; textures: number;
  tickMs: null; saveMs: null; audioActive: null;
};

/** Report every change of page visibility; `hide` may repeat, so it must be idempotent. */
export function watchVisibility(
  doc: EventTarget & { readonly visibilityState: DocumentVisibilityState },
  win: EventTarget,
  page: { hide(): void; show(): void },
): () => void {
  const change = () => { if (doc.visibilityState === 'hidden') page.hide(); else page.show(); };
  const hide = () => page.hide();
  doc.addEventListener('visibilitychange', change);
  win.addEventListener('pagehide', hide);
  win.addEventListener('pageshow', change);
  change();
  return () => {
    doc.removeEventListener('visibilitychange', change);
    win.removeEventListener('pagehide', hide);
    win.removeEventListener('pageshow', change);
  };
}
