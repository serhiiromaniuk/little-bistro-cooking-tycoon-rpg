import { useRef, useState } from 'react';
import type { RunReport } from '../platform/perfRun';
import { downloadJson } from './exportJson';

const number = (value: number | null, digits = 1) => value === null ? 'N/A' : value.toFixed(digits);

export function RunResult({ report, close }: { report: RunReport; close: () => void }) {
  const text = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState('');
  const json = JSON.stringify(report, null, 2);

  async function copy() {
    try {
      // Missing on a phone: the LAN preview is plain HTTP, not a secure context.
      await navigator.clipboard.writeText(json);
      setStatus('Скопійовано');
    } catch {
      text.current?.focus();
      text.current?.setSelectionRange(0, json.length);
      setStatus(document.execCommand('copy') ? 'Скопійовано' : 'Не вдалося: скопіюйте виділений текст вручну');
    }
  }

  const { total } = report;
  return <main className="run-result">
    <h1>Результат запису</h1>
    <p>{report.scene} · {report.renderer} · {report.size} · {report.cap} FPS · {number(total.recordedMs / 1000, 0)} с</p>
    {report.interrupted && <p className="run-interrupted" role="alert">Запис перерваний: сторінку ховали {report.hiddenCount} раз(и), загалом {number(report.hiddenMs / 1000, 0)} с.</p>}
    <ul>
      <li>FPS середнє: {number(total.averageFps)}</li>
      <li>Кадр p50 / p95 / max: {number(total.frameP50Ms)} / {number(total.frameP95Ms)} / {number(total.frameMaxMs)} ms</li>
      <li>Кадри &gt;50 ms: {number(total.slowFrameShare === null ? null : total.slowFrameShare * 100, 2)}%</li>
      <li>Input p95: {number(total.inputLatencyP95Ms)}{total.inputLatencyP95Ms === null ? '' : ' ms'}</li>
      <li>Сховано разів: {report.hiddenCount} · кадрів у схованій сторінці: {report.hiddenDraws}</li>
    </ul>
    <div className="run-actions">
      <button type="button" onClick={() => downloadJson(report, 'bistro-run.json')}>Зберегти JSON</button>
      <button type="button" onClick={() => void copy()}>Копіювати JSON</button>
      <button type="button" onClick={close}>Новий запис</button>
    </div>
    <p role="status">{status}</p>
    <textarea ref={text} aria-label="JSON результату" readOnly value={json} rows={8} />
  </main>;
}
