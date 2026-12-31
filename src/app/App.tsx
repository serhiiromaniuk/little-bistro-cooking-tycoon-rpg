import { DistrictBulletin } from '../ui/DistrictBulletin';
import { finishedProjects } from '../core/works';
import { DISTRICT_FROM_DAY } from '../core/district';
import { Comic } from '../ui/Comic';
import { findStrip } from '../content/comics';
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { ticksToGameMinutes } from '../core/clock';
import { enterFullscreen, isStandalone } from '../platform/fullscreen';
import { watchViewport } from '../platform/viewport';
import { offline } from '../platform/offline';
import { graphics } from '../platform/settings';
import { watchLifecycle } from '../platform/lifecycle';
import { FullscreenNote } from '../ui/FullscreenNote';
import { RotateHint } from '../ui/RotateHint';
import { runMinutes, type RunReport } from '../platform/perfRun';
import { SaveConflictError, SaveDataError, SaveDatabase, type SaveRead } from '../platform/save';
import { createGameState } from '../core/state';
import { DEFAULT_BISTRO_NAME } from '../content/decor';
import { createSnapshot } from '../platform/snapshot';
import { createSaveWriter } from '../platform/writer';
import { renderProfile } from '../scene/profile';
import { DayReport } from '../ui/DayReport';
import { BistroScreen, NightScreen, type BistroData, type NightData } from '../ui/NightScreen';
import { Hud } from '../ui/Hud';
import { trapTab, useKeptFocus } from '../ui/parts';
import { HintCard } from '../ui/HintCard';
import { UpdateNote } from '../ui/UpdateNote';
import { StoryLines } from '../ui/StoryLines';
import type { Hint, NightTab } from '../core/story';
import { type Notice } from '../ui/notices';
import { FamilyBook } from '../ui/familyBook';
import type { LabBookEntry } from '../core/lab';
import { PauseOverlay } from '../ui/PauseOverlay';
import { SaveErrorOverlay } from '../ui/SaveError';
import { DevPanel } from '../ui/DevPanel';
import { downloadJson } from '../ui/exportJson';
import { HarnessStart } from '../ui/HarnessStart';
import { RunResult } from '../ui/RunResult';
import titlePicture from '../ui/art/title.webp';
import { DataNote, OfflineNote, StartButtons, type Copies, type SlotStatus, type StartChoice } from '../ui/StartButtons';
import { createSessionCoordinator } from './checkpoints';
import { devShiftOption, harnessSeed } from './harness';
import { createSession, type Kitchen, type PrepOffer, type Queue, type Session, type ShiftOffer, type CookState, type RepairOffer } from './session';

let previousDestruction: Promise<void> = Promise.resolve();
let store = new SaveDatabase();
const sessions = createSessionCoordinator<Session>();

/** `unsaved`: the game just left could not be written and is still held for a retry. */
type Slot = SaveRead | { kind: 'unavailable' | 'unsaved' };
type Game = { session: Session; fullscreen: Promise<boolean> };

/** Whether the title could read the slot at all. */
const wasRead = (slot: Slot | undefined): slot is SaveRead => slot !== undefined && slot.kind !== 'unavailable' && slot.kind !== 'unsaved';

export type Screen = 'title' | 'game';
export type Action = { type: 'play' } | { type: 'leave' };

export function screenReducer(screen: Screen, action: Action): Screen {
  switch (action.type) {
    case 'play': return screen === 'title' ? 'game' : screen;
    case 'leave': return 'title';
  }
}

/** The seed of a new game. */
function newSeed(): number {
  return __HARNESS__ ? harnessSeed(location.search) : crypto.getRandomValues(new Uint32Array(1))[0]!;
}

function isConflict(error: unknown) { return error instanceof SaveConflictError || error instanceof SaveDataError; }

const keepFile = (data: unknown) => downloadJson(data, 'bistro-save.json');

function exportSave(session: Session) {
  keepFile(session.exportSave());
}

function GameScreen({ session, fullscreen, minute, leave, finish }: Game & { minute: number; leave: () => void; finish: (report: RunReport) => void }) {
  // A harness-only fixture for the layout of a notice with two reasons, which one stove cannot raise.
  const fixtures: Notice[] = __HARNESS__ && new URLSearchParams(location.search).has('notice-fixture') ? [
    { id: 'fixture-a', urgency: 'critical', reason: 'Перша причина' },
    { id: 'fixture-b', urgency: 'critical', reason: 'Друга причина' },
  ] : [];
  const parent = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLElement>(null);
  useKeptFocus(shell);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const [note, setNote] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const graphicsSettings = useSyncExternalStore(graphics.subscribe, graphics.get);
  const paused = useSyncExternalStore(session.subscribe, session.paused);
  const activeHero = useSyncExternalStore(session.subscribe, session.activeHero);
  const overview = useSyncExternalStore(session.subscribe, session.overview);
  const walking = useSyncExternalStore(session.subscribe, session.walking);
  const status = useSyncExternalStore(session.subscribe, session.status);
  const rejection = useSyncExternalStore(session.subscribe, session.rejection);
  const message = useSyncExternalStore(session.subscribe, session.message);
  const labBook = JSON.parse(useSyncExternalStore(session.subscribe, session.labBookSnapshot)) as LabBookEntry[];
  const notices = [...fixtures, ...JSON.parse(useSyncExternalStore(session.subscribe, session.noticeSnapshot)) as Notice[]];
  const kitchen = JSON.parse(useSyncExternalStore(session.subscribe, session.kitchenSnapshot)) as Kitchen;
  const cash = useSyncExternalStore(session.subscribe, session.cash);
  const [served, lost] = useSyncExternalStore(session.subscribe, session.dayTally).split(',').map(Number) as [number, number];
  const shiftOffer = JSON.parse(useSyncExternalStore(session.subscribe, session.shiftSnapshot)) as ShiftOffer | null;
  const shift = shiftOffer && { offer: shiftOffer, setSeating: session.setSeating, closeEarly: session.closeEarly };
  const queue = JSON.parse(useSyncExternalStore(session.subscribe, session.queueSnapshot)) as Queue;
  const cookState = JSON.parse(useSyncExternalStore(session.subscribe, session.cookSnapshot)) as CookState | null;
  const reputation = useSyncExternalStore(session.subscribe, session.reputation);
  const repairOffer = JSON.parse(useSyncExternalStore(session.subscribe, session.repairSnapshot)) as RepairOffer | null;
  const repair = repairOffer && { offer: repairOffer, pay: session.repair, patch: session.patch };
  const offer = JSON.parse(useSyncExternalStore(session.subscribe, session.prepSnapshot)) as PrepOffer | null;
  const prep = offer && { offer, choose: session.choosePrep, change: session.changePrep, confirm: session.confirmPrep, close: session.closePrep };
  const bistro = JSON.parse(useSyncExternalStore(session.subscribe, session.bistroSnapshot)) as BistroData | null;
  const night = JSON.parse(useSyncExternalStore(session.subscribe, session.nightSnapshot)) as NightData;
  const progress = useSyncExternalStore(session.subscribe, session.manualProgress);
  const [operationId, dishId, plating] = useSyncExternalStore(session.subscribe, session.manualWork)?.split(':') ?? [];
  const task = progress === null || !operationId ? null : { operationId, dishId: dishId || null, plating: plating === 'plate', progress, swipePx: session.swipePx(operationId), stroke: session.stroke, letWork: session.letWork, cancel: session.cancelTask, dishwasher: operationId === 'wash' && session.dishwasherAvailable() ? session.startDishwasher : undefined };
  const saveFailed = useSyncExternalStore(session.subscribe, session.saveFailed);
  const hint = JSON.parse(useSyncExternalStore(session.subscribe, session.hint)) as Hint | null;
  const hintsOn = useSyncExternalStore(session.subscribe, session.hintsOn);
  const scene = useSyncExternalStore(session.subscribe, session.scene);
  const comic = useSyncExternalStore(session.subscribe, session.comic);
  const seenComics = useSyncExternalStore(session.subscribe, session.seenComics);
  const seenExplanations = useSyncExternalStore(session.subscribe, session.seenExplanations);
  // Where the evening's choice leads. A night that is loaded opens on its first tab.
  const nightTab = useRef<{ tab: NightTab; skill?: string | undefined }>({ tab: 'stock' });
  const strategy = useSyncExternalStore(session.subscribe, session.strategy);
  const clock = JSON.parse(useSyncExternalStore(session.subscribeClock, session.clock)) as { day: number; phase: string; minute: number | null };
  const switchPrompt = useSyncExternalStore(session.subscribe, session.switchPrompt);
  // The game never waits for this: the note appears only if the browser says no.
  useEffect(() => {
    let cancelled = false;
    void fullscreen.then((entered) => { if (!cancelled && !entered && !isStandalone()) setNote(true); });
    return () => { cancelled = true; };
  }, [fullscreen]);
  useEffect(() => {
    let cancelled = false;
    let game: import('phaser').Game | undefined;
    let drawn: import('phaser').Game | undefined;
    const destroy = () => {
      drawn = undefined;
      if (!game) return;
      const current = game;
      game = undefined;
      previousDestruction = new Promise<void>((resolve) => {
        current.events.once('destroy', () => {
          if (__HARNESS__ && window.__bistro) {
            window.__bistro.games--;
            window.__bistro.renderer = null;
          }
          resolve();
        });
        current.destroy(true);
        // Phaser destroys on its next step, which a sleeping (paused) loop never takes.
        if (current.loop.started) current.loop.wake();
      });
    };
    // Signals count from the first moment, also while the game is still loading.
    const unwatchLifecycle = watchLifecycle(session);
    const unwatchViewport = watchViewport(shell.current!, (portrait) => {
      setPortrait(portrait);
      if (portrait) session.interrupt('portrait');
      else session.clear('portrait');
      drawn?.scale.refresh();
    });
    void Promise.all([import('../scene/game'), previousDestruction]).then(([{ createGame }]) => {
      if (cancelled || !parent.current) return;
      const requested = __HARNESS__ && new URLSearchParams(location.search).get('renderer') === 'canvas' ? 'canvas' : 'webgl';
      game = createGame(parent.current, requested, renderProfile(__HARNESS__ ? location.search : '', graphics.get().fps), session, {
        ready: () => { if (!cancelled) setSceneReady(true); },
        failed: () => { if (!cancelled) setLoadFailed(true); destroy(); },
        runDone: __HARNESS__ ? finish : undefined,
      });
      const created = game;
      // The shell may have changed size since the game measured it.
      created.events.once('postrender', () => { drawn = created; created.scale.refresh(); });
      if (__HARNESS__ && window.__bistro) {
        const current = game;
        current.events.once('ready', () => {
          if (!cancelled && window.__bistro) window.__bistro.renderer = current.renderer.type === 2 ? 'webgl' : 'canvas';
        });
        window.__bistro.games++;
      }
    }, () => { if (!cancelled) setLoadFailed(true); });
    return () => {
      cancelled = true;
      unwatchLifecycle();
      unwatchViewport();
      destroy();
    };
  }, [session]);
  // A first visit downloads the whole build only now, when the morning can be played (RL (c)).
  useEffect(() => {
    if (!__HARNESS__ && sceneReady && !comic) void offline.start();
  }, [sceneReady, comic]);
  const conversation = scene && <StoryLines sceneId={scene} />;
  // The morning paper already reserves room beside the hall, even when a new project opens.
  const story = clock.phase === 'morning' && clock.day >= DISTRICT_FROM_DAY
    ? <DistrictBulletin seed={night.seed} day={clock.day} items={night.items} finished={night.built} morning repaired={!repair}>
      {conversation}
    </DistrictBulletin>
    : conversation;
  return <FamilyBook value={labBook}><main ref={shell} onKeyDown={event => { if (saveFailed) trapTab(event, '.save-error-overlay button, .back-button, .fullscreen-note button'); else if ((bistro || strategy === 'night' && !paused) && !comic && !portrait) trapTab(event, '.night-screen *, .back-button, .fullscreen-note button'); }} className="game-screen" data-opaque={graphicsSettings.opaque} data-large-text={graphicsSettings.largeText || undefined} aria-label="Ігровий екран"><div className="game-area" ref={parent} />{!strategy && !bistro && <Hud places={{ subscribe: session.subscribePlaces, snapshot: session.placesSnapshot, tap: session.walkTo }} served={served} lost={lost} clock={clock} openBistro={session.openBistro} viewBistro={session.openBistroView} paused={paused} notices={notices} serviceEnd={session.serviceEnd()} stopList={session.board().stopList} task={task} walking={walking} status={status} rejection={rejection} message={message} minute={minute} pause={session.pause} selectHero={session.selectHero} activeHero={activeHero} toggleOverview={session.toggleOverview} overview={overview} switchPrompt={switchPrompt} cash={cash} reputation={reputation} kitchen={kitchen} refuseOrder={session.refuseOrder} prioritizeOrder={session.prioritizeOrder} warnGuest={session.warnGuest} discardFood={session.discardFood} shelveAndTake={session.shelveAndTake} queue={queue} queueTask={session.queueTask} cancelQueued={session.cancelQueued} cook={cookState} takeBreak={session.takeBreak} shift={shift} repair={repair} prep={prep} hintCard={hint && !paused && !task && !prep && !note && <HintCard brief hint={hint} activeHero={activeHero} skip={session.skipHint} returnFocus={() => document.querySelector<HTMLButtonElement>('.hud .hero button[aria-pressed="true"]')?.focus()} />} story={story} largeText={graphicsSettings.largeText} />}{bistro && <BistroScreen data={bistro} cash={cash} session={session} />}{strategy === 'evening' && <DayReport name={night.bistro.name} seed={night.seed} items={night.items} finished={finishedProjects(night)} report={session.report()} days={session.history()} week={session.week()} advice={session.advice()} scene={scene} next={(tab = 'stock', skill) => { nightTab.current = { tab, skill }; session.goToNight(); }} save={session.saveForUpdate} />}{strategy === 'night' && <NightScreen day={session.day()} cash={cash} next={session.startNextDay} session={session} data={night} hint={note ? null : hint} scene={scene} openTab={nightTab.current.tab} openSkill={nightTab.current.skill ?? null} />}{saveFailed ? <SaveErrorOverlay retry={session.retrySave} exportSave={() => exportSave(session)} conflict={isConflict(session.saveError())} /> : paused && !bistro && <PauseOverlay obscured={!!comic} leave={leave} settings={graphicsSettings} setSettings={graphics.set} resume={session.resume} keepCopy={() => exportSave(session)} hints={hintsOn} setHints={session.setHints} seenExplanations={seenExplanations.split(',').filter(Boolean)} seenComics={seenComics.split(',').filter(Boolean)} readComic={session.readComic} />}{comic && !saveFailed && <Comic key={comic} strip={findStrip(comic)!} close={session.closeComic} />}{loadFailed && <div className="load-error" role="alert"><p>Гру завантажено не повністю. Перевір мережу й онови сторінку.</p><button type="button" onClick={() => location.reload()}>Оновити сторінку</button></div>}{__HARNESS__ && <DevPanel />}{!bistro && (strategy || loadFailed || saveFailed) && <button className="back-button" onClick={leave}>Назад</button>}{note && <FullscreenNote dismiss={() => setNote(false)} />}{portrait && <RotateHint />}</main></FamilyBook>;
}

export function App() {
  const titleGraphics = useSyncExternalStore(graphics.subscribe, graphics.get);
  const [screen, dispatch] = useReducer(screenReducer, 'title');
  const [report, setReport] = useState<RunReport>();
  const [slot, setSlot] = useState<Slot>();
  const [game, setGame] = useState<Game>();
  const [minute, setMinute] = useState(0);
  const [readAttempt, setReadAttempt] = useState(0);
  // Play is offered only once the slot is read, after the previous game's final write.
  useEffect(() => {
    if (screen !== 'title') return;
    let cancelled = false;
    void sessions.leave()
      // A failed final write offers no play, so nothing can replace the held or the saved game.
      .then(() => store.read().catch((): Slot => ({ kind: 'unavailable' })), (): Slot => ({ kind: 'unsaved' }))
      .then((read) => { if (!cancelled) setSlot(read); });
    return () => { cancelled = true; };
  }, [screen, readAttempt]);
  useEffect(() => {
    if (__HARNESS__) return;
    void offline.resume();
    // A download cut short is taken up again when the network returns.
    const retry = () => { if (offline.status() === 'failed') void offline.start(); };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, []);
  const play = (choice: StartChoice) => {
    // First, while the tap still counts as a user gesture.
    const fullscreen = enterFullscreen();
    // A timed benchmark run neither reads nor writes the player's slot.
    const read = __HARNESS__ && runMinutes(location.search) !== null ? undefined : slot;
    const state = choice === 'continue' && read?.kind === 'saved' ? read.snapshot.state : undefined;
    // An unreadable slot or unavailable storage is never written over: that game is not saved.
    const observed = read?.kind === 'saved' ? read.snapshot : read?.kind === 'empty' ? null : undefined;
    setSlot(undefined);
    void sessions.start(() => createSession(setMinute, { state, seed: newSeed(), devShift: devShiftOption(location.search), restored: state !== undefined, writer: observed === undefined ? undefined : createSaveWriter(store, observed) }))
      .then((session) => {
        setMinute(ticksToGameMinutes(session.snapshot().tick));
        setGame({ session, fullscreen });
        dispatch({ type: 'play' });
      }, () => {});
  };
  const leave = () => {
    // Stops the frames at once; the write finishes before the title reads the slot.
    void sessions.leave().catch(() => {});
    dispatch({ type: 'leave' });
  };
  const status: SlotStatus = slot?.kind ?? 'loading';
  const unsaved = game && {
    retry: () => sessions.retry().then(() => {
      setSlot(undefined);
      setReadAttempt((attempt) => attempt + 1);
    }),
    exportSave: () => exportSave(game.session),
    conflict: isConflict(game.session.saveError()),
  };
  const retryRead = () => {
    store.close();
    store = new SaveDatabase();
    setSlot(undefined);
    setReadAttempt((attempt) => attempt + 1);
  };
  const restart = async () => {
    // A fresh random revision makes a match with a discarded writer unlikely.
    const bytes = crypto.getRandomValues(new Uint32Array(1));
    const revision = 1_000_000_000 + bytes[0];
    setSlot(undefined);
    try {
      const fresh = createSnapshot(createGameState(newSeed(), devShiftOption(location.search)), revision);
      if (slot?.kind === 'mixed') await store.replace(fresh, slot);
      else await store.restartUnreadable(fresh);
    } catch {
      // Another tab may have repaired the slot, or storage may have become unavailable.
    }
    setReadAttempt((attempt) => attempt + 1);
  };
  const copies: Copies = {
    keep: async () => keepFile(slot?.kind === 'saved' || slot?.kind === 'mixed' ? slot.snapshot : await store.unreadable()),
    keepIncompatible: async () => { if (slot?.kind === 'mixed') keepFile(slot.incompatible); },
    recover: async () => {
      if (slot?.kind !== 'mixed') return;
      try { await store.resolveMixed(slot); } finally { setReadAttempt((attempt) => attempt + 1); }
    },
    open: async (copy) => {
      if (!wasRead(slot)) return;
      setSlot(undefined);
      try {
        await store.replace(copy, slot);
      } finally {
        // Whether or not it was written, the title shows what the slot holds now.
        setReadAttempt((attempt) => attempt + 1);
      }
    },
  };
  // A finished timed run leaves the game, which stops rendering, and shows its report.
  if (screen === 'game' && game) return <GameScreen {...game} minute={minute} leave={leave} finish={(done) => { setReport(done); leave(); }} />;
  // The title wears the name the saved game gave the place.
  const bistro = slot?.kind === 'saved' || slot?.kind === 'mixed' ? slot.snapshot.state.bistro.name : DEFAULT_BISTRO_NAME;
  if (__HARNESS__) return report ? <RunResult report={report} largeText={titleGraphics.largeText} close={() => setReport(undefined)} /> : <HarnessStart name={bistro} slot={status} play={play} retryRead={retryRead} unsaved={unsaved} restart={restart} copies={copies} />;
  return (
    <main className="title-screen" data-large-text={titleGraphics.largeText || undefined}>
      <div className="title-card">
        <img className="title-picture" src={titlePicture} width="1150" height="998" alt="Лев і Міра біля свого бістро" />
        <div className="title-words">
          <p className="eyebrow">Лев і Міра</p>
          <h1>{bistro}</h1>
          <StartButtons slot={status} play={play} retryRead={retryRead} unsaved={unsaved} restart={restart} copies={copies} />
          <DataNote />
          <OfflineNote />
          {/* Not while the game just left is still being written, or is held for a retry. */}
          {status !== 'loading' && status !== 'unsaved' && <UpdateNote />}
        </div>
      </div>
    </main>
  );
}
