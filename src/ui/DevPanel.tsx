import { useEffect, useState } from 'react';
import type { PerfSummary } from '../platform/perf';
import { downloadJson } from './exportJson';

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
    if (summary) downloadJson(summary, 'bistro-performance.json');
  }
  const label = open ? 'Сховати діагностику' : 'Діагностика';
  return <aside className="dev-panel" aria-label="Діагностика">
    <button type="button" aria-label={label} onClick={() => setOpen(!open)}><span>{label}</span><i aria-hidden="true">⚙</i></button>
    {open && <div className="dev-panel-content">
      <strong>Performance · {data?.scene ?? 'N/A'} · {data?.renderer ?? 'N/A'} · {data?.size ?? 'N/A'} · {data?.cap ?? 'N/A'} FPS</strong>
      <div>FPS: {display(data?.averageFps)} · p50/p95: {display(data?.frameP50Ms)} / {display(data?.frameP95Ms, ' ms')}</div>
      <div>Кадри &gt;50 ms: {display(data?.slowFrameShare == null ? null : data.slowFrameShare * 100, '%')}</div>
      <div>Draws / rAF: {data?.draws ?? 'N/A'} / {data?.callbacks ?? 'N/A'}</div>
      <div>Input p50/p95: {display(data?.inputLatencyP50Ms)} / {display(data?.inputLatencyP95Ms, ' ms')}</div>
      <div>Об’єкти / текстури: {data?.liveObjects ?? 'N/A'} / {data?.textures ?? 'N/A'}</div>
      <div>Tick: {data?.tick ?? 'N/A'} · phase: {data?.phase ?? 'N/A'} · save / audio / tasks: N/A</div>
      <button type="button" onClick={exportJson} disabled={!data}>Export JSON</button>
    </div>}
  </aside>;
}
