import { useEffect, useState } from 'react';
import type { PerfSummary } from '../platform/perf';

const display = (value: number | null | undefined, suffix = '') => value == null ? 'N/A' : `${Number(value.toFixed(2))}${suffix}`;

export function DevPanel() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PerfSummary>();
  useEffect(() => {
    if (!open) return;
    const update = () => setData(window.__bistro?.perf?.());
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [open]);
  function exportJson() {
    const summary = window.__bistro?.perf?.();
    if (!summary) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bistro-performance.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <aside className="dev-panel" aria-label="Діагностика">
    <button type="button" onClick={() => setOpen(!open)}>{open ? 'Сховати діагностику' : 'Діагностика'}</button>
    {open && <div className="dev-panel-content">
      <strong>Performance · {data?.scene ?? 'N/A'} · {data?.renderer ?? 'N/A'} · {data?.size ?? 'N/A'} · {data?.cap ?? 'N/A'} FPS</strong>
      <div>FPS: {display(data?.averageFps)} · p50/p95: {display(data?.frameP50Ms)} / {display(data?.frameP95Ms, ' ms')}</div>
      <div>Кадри &gt;50 ms: {display(data?.slowFrameShare == null ? null : data.slowFrameShare * 100, '%')}</div>
      <div>Draws / rAF: {data?.draws ?? 'N/A'} / {data?.callbacks ?? 'N/A'}</div>
      <div>Input p50/p95: {display(data?.inputLatencyP50Ms)} / {display(data?.inputLatencyP95Ms, ' ms')}</div>
      <div>Об’єкти / текстури: {data?.liveObjects ?? 'N/A'} / {data?.textures ?? 'N/A'}</div>
      <div>Tick / save / audio / tasks / phase: N/A</div>
      <button type="button" onClick={exportJson} disabled={!data}>Export JSON</button>
    </div>}
  </aside>;
}
