/** Bounded samples use nearest-rank percentiles; empty measurements are unavailable. */
export class SampleRing {
  private readonly values: number[];
  private next = 0;
  private length = 0;
  constructor(private readonly capacity = 1800) { this.values = new Array<number>(capacity); }
  add(value: number) {
    this.values[this.next] = value;
    this.next = (this.next + 1) % this.capacity;
    this.length = Math.min(this.length + 1, this.capacity);
  }
  snapshot(): number[] { return this.values.slice(0, this.length); }
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1))];
}

export class PerfSampler {
  private readonly intervals = new SampleRing();
  private readonly latencies = new SampleRing();
  private previous: number | undefined;
  private pendingInputs: number[] = [];
  draws = 0;

  input(time: number) {
    if (this.pendingInputs.length === 1800) this.pendingInputs.shift();
    this.pendingInputs.push(time);
  }
  /** The page is hidden: the time until the next draw is not a frame interval or an input delay. */
  pause() {
    this.previous = undefined;
    this.pendingInputs = [];
  }
  draw(time: number) {
    this.draws++;
    if (this.previous !== undefined && time >= this.previous) this.intervals.add(time - this.previous);
    this.previous = time;
    for (const input of this.pendingInputs) if (time >= input) this.latencies.add(time - input);
    this.pendingInputs = [];
  }
  summary() {
    const intervals = this.intervals.snapshot();
    const sum = intervals.reduce((total, value) => total + value, 0);
    const latency = this.latencies.snapshot();
    return {
      samples: intervals.length,
      averageFps: sum > 0 ? 1000 * intervals.length / sum : null,
      frameP50Ms: percentile(intervals, 0.5),
      frameP95Ms: percentile(intervals, 0.95),
      slowFrameShare: intervals.length ? intervals.filter(value => value > 50).length / intervals.length : null,
      inputLatencyP50Ms: percentile(latency, 0.5),
      inputLatencyP95Ms: percentile(latency, 0.95),
    };
  }
}

export type PerfSummary = ReturnType<PerfSampler['summary']> & {
  commit: string; renderer: 'webgl' | 'canvas' | null; size: string; cap: number; scene: string; userAgent: string;
  draws: number; callbacks: number; liveObjects: number; textures: number;
  guestTextures: number;
  tickMs: null; saveMs: null; audioActive: null; activeTasks: null; phase: import('../core/state').Phase; tick: number;
};
