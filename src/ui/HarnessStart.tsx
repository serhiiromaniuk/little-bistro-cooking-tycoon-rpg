import { useState } from 'react';
import { devShiftOption } from '../app/harness';
import { runMinutes } from '../platform/perfRun';
import { renderProfile } from '../scene/profile';
import type { SaveErrorActions } from './SaveError';
import { DataNote, StartButtons, type Copies, type SlotStatus, type StartChoice } from './StartButtons';

/** Each choice is one query parameter, so the game reads the same values as from a typed URL. */
const groups = [
  { key: 'renderer', label: 'Рендерер', options: [['webgl', 'WebGL'], ['canvas', 'Canvas']] },
  { key: 'size', label: 'Розмір', options: [['', 'Авто'], ['960x540', '960×540'], ['1280x720', '1280×720']] },
  { key: 'fps', label: 'Ліміт', options: [['60', '60 FPS'], ['30', '30 FPS']] },
  { key: 'scene', label: 'Сцена', options: [['base', 'Звичайна · 10'], ['stress', 'Стрес · 20']] },
  { key: 'shift', label: 'Зміна', options: [['', 'Звичайна'], ['1', '1 год'], ['2', '2 год']] },
  { key: 'run', label: 'Запис', options: [['', 'Без запису'], ['0.2', 'Проба · 12 с'], ['1', '1 хв'], ['10', '10 хв'], ['30', '30 хв']] },
] as const;

type Settings = Record<(typeof groups)[number]['key'], string>;

function readSettings(search: string): Settings {
  const query = new URLSearchParams(search);
  const profile = renderProfile(search);
  return {
    renderer: query.get('renderer') === 'canvas' ? 'canvas' : 'webgl',
    size: profile.size && profile.size.height !== 1080 ? `${profile.size.width}x${profile.size.height}` : '',
    fps: String(profile.fps),
    scene: query.get('scene') === 'stress' ? 'stress' : 'base',
    shift: String(devShiftOption(search) ?? ''),
    run: String(runMinutes(search) ?? ''),
  };
}

export function HarnessStart({ name, slot, play, retryRead, unsaved, restart, copies }: { name: string; slot: SlotStatus; play: (choice: StartChoice) => void; retryRead: () => void; unsaved?: SaveErrorActions; restart: () => Promise<void>; copies: Copies }) {
  const [settings, setSettings] = useState(() => readSettings(location.search));
  const [fpsOverride, setFpsOverride] = useState(() => ['30', '60'].includes(new URLSearchParams(location.search).get('fps') ?? ''));
  function start(choice: StartChoice) {
    const query = new URLSearchParams(location.search);
    for (const [key, value] of Object.entries(settings)) {
      if (key === 'fps' && !fpsOverride) query.delete(key);
      else if (value) query.set(key, value);
      else query.delete(key);
    }
    history.replaceState(null, '', `?${query}`);
    play(choice);
  }
  return <main className="harness-start">
    <h1>{name} · тест</h1>
    {groups.map(({ key, label, options }) => <div key={key} className="harness-group" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map(([value, text]) => <button key={value} type="button" aria-pressed={settings[key] === value} onClick={() => { if (key === 'fps') setFpsOverride(true); setSettings({ ...settings, [key]: value }); }}>{text}</button>)}
    </div>)}
    {/* A timed run is isolated from the save, so it only ever offers a fresh game. A held, unwritten game comes first. */}
    <StartButtons slot={settings.run && slot !== 'unsaved' ? 'empty' : slot} play={start} retryRead={retryRead} unsaved={unsaved} restart={restart} copies={settings.run ? undefined : copies} />
    <DataNote />
  </main>;
}
