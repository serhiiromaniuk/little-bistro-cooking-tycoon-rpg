import Dexie, { type Table } from 'dexie';
import { readSnapshot, type SaveEnvelope, type SnapshotResult } from './snapshot.ts';

type Slot = 'primary' | 'backup';
type StoredSlot = { slot: Slot; value: unknown };
type Inspected = { kind: 'empty' } | { kind: 'valid'; snapshot: SaveEnvelope } | { kind: 'corrupt' | 'unsupported-version' };

export type SaveRead =
  | { kind: 'empty' | 'corrupt' | 'unsupported-version' }
  | { kind: 'saved'; source: Slot; snapshot: SaveEnvelope }
  | { kind: 'mixed'; source: Slot; snapshot: SaveEnvelope; incompatible: unknown };

function inspect(record: StoredSlot | undefined): Inspected {
  if (!record) return { kind: 'empty' };
  const result = readSnapshot(record.value);
  return result.ok ? { kind: 'valid', snapshot: result.snapshot } : { kind: result.reason };
}

function select(primary: Inspected, backup: Inspected, records?: (StoredSlot | undefined)[]): SaveRead {
  if (records && primary.kind === 'valid' && backup.kind === 'unsupported-version') return { kind: 'mixed', source: 'primary', snapshot: primary.snapshot, incompatible: records[1]!.value };
  if (records && backup.kind === 'valid' && primary.kind === 'unsupported-version') return { kind: 'mixed', source: 'backup', snapshot: backup.snapshot, incompatible: records[0]!.value };
  if (primary.kind === 'valid') return { kind: 'saved', source: 'primary', snapshot: primary.snapshot };
  if (backup.kind === 'valid') return { kind: 'saved', source: 'backup', snapshot: backup.snapshot };
  if (primary.kind === 'unsupported-version' || backup.kind === 'unsupported-version') return { kind: 'unsupported-version' };
  return { kind: primary.kind === 'empty' && backup.kind === 'empty' ? 'empty' : 'corrupt' };
}

/** A file the player chose as a copy of the game (TR §4.2), checked as a stored slot is. */
export function readCopy(text: string): SnapshotResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, reason: 'corrupt' }; }
  return readSnapshot(data);
}

export class SaveConflictError extends Error {
  constructor() { super('The saved snapshot has changed'); this.name = 'SaveConflictError'; }
}

export class SaveDataError extends Error {
  constructor(public readonly reason: 'corrupt' | 'unsupported-version') {
    super(`Cannot write ${reason} save data`); this.name = 'SaveDataError';
  }
}

/** One database per origin, with primary and backup in the same transactional store. */
export class SaveDatabase extends Dexie {
  readonly slots!: Table<StoredSlot, Slot>;
  private askedToPersist = false;

  constructor(name = 'little-bistro-save') {
    super(name);
    this.version(1).stores({ slots: 'slot' });
  }

  async read(): Promise<SaveRead> {
    return this.transaction('r', this.slots, async () => {
      const records = [await this.slots.get('primary'), await this.slots.get('backup')];
      return select(inspect(records[0]), inspect(records[1]), records);
    });
  }

  /** Replace unreadable slots only after an explicit restart, rechecking inside the transaction. */
  async restartUnreadable(snapshot: SaveEnvelope): Promise<void> {
    const validated = readSnapshot(snapshot);
    if (!validated.ok) throw new SaveDataError(validated.reason);
    await this.transaction('rw', this.slots, async () => {
      const current = select(inspect(await this.slots.get('primary')), inspect(await this.slots.get('backup')));
      if (current.kind !== 'corrupt' && current.kind !== 'unsupported-version') throw new SaveConflictError();
      await this.slots.clear();
      await this.slots.put({ slot: 'primary', value: validated.snapshot });
    });
    this.askToPersist();
  }

  /**
   * Puts a copy the player chose in the place of what the title read (TR §4.2). A readable save
   * moves to the backup and is rechecked as for any write; unreadable slots are dropped.
   */
  async replace(copy: SaveEnvelope, observed: SaveRead): Promise<void> {
    if (observed.kind === 'mixed') {
      await this.resolveMixed(observed, copy);
    } else if (observed.kind === 'saved') await this.write({ ...copy, saveRevision: observed.snapshot.saveRevision + 1 }, observed.snapshot);
    else if (observed.kind === 'empty') await this.write({ ...copy, saveRevision: 1 }, null);
    else await this.restartUnreadable(copy);
  }

  /** Resolve exactly the pair the player saw; optionally replace the readable game. */
  async resolveMixed(observed: Extract<SaveRead, { kind: 'mixed' }>, replacement?: SaveEnvelope): Promise<void> {
    const candidate = replacement ? readSnapshot(replacement) : readSnapshot(observed.snapshot);
    if (!candidate.ok) throw new SaveDataError(candidate.reason);
    await this.transaction('rw', this.slots, async () => {
      const records = [await this.slots.get('primary'), await this.slots.get('backup')];
      const current = select(inspect(records[0]), inspect(records[1]), records);
      if (current.kind !== 'mixed' || current.source !== observed.source ||
          JSON.stringify(current.snapshot) !== JSON.stringify(observed.snapshot) ||
          JSON.stringify(current.incompatible) !== JSON.stringify(observed.incompatible)) throw new SaveConflictError();
      if (replacement) {
        await this.slots.put({ slot: 'backup', value: observed.snapshot });
        await this.slots.put({ slot: 'primary', value: { ...candidate.snapshot, saveRevision: observed.snapshot.saveRevision + 1 } });
      } else {
        await this.slots.clear();
        await this.slots.put({ slot: 'primary', value: candidate.snapshot });
      }
    });
    this.askToPersist();
  }

  /** What an unreadable or older save holds, as it is, for the player to keep before it is replaced. */
  async unreadable(): Promise<unknown> {
    return this.transaction('r', this.slots, async () => {
      const records = [await this.slots.get('primary'), await this.slots.get('backup')].filter((record) => record !== undefined);
      // An older save says more than a damaged one beside it.
      return (records.find((record) => inspect(record).kind === 'unsupported-version') ?? records[0])?.value;
    });
  }

  /** Asked once, at the first save. A refusal, or a browser without it, changes nothing. */
  private askToPersist(): void {
    if (this.askedToPersist) return;
    this.askedToPersist = true;
    try { void navigator.storage.persist().catch(() => {}); } catch { /* Not supported. */ }
  }

  /** Compare the last observed snapshot (null for an empty slot) inside the transaction. */
  async write(snapshot: SaveEnvelope, observed: SaveEnvelope | null): Promise<void> {
    const expected = observed === null ? null : readSnapshot(observed);
    if (expected && !expected.ok) throw new SaveConflictError();
    const expectedSnapshot = expected?.snapshot ?? null;
    const expectedRevision = expectedSnapshot?.saveRevision ?? 0;
    const validated = readSnapshot(snapshot);
    if (!validated.ok) throw new SaveDataError(validated.reason);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || validated.snapshot.saveRevision !== expectedRevision + 1) {
      throw new SaveConflictError();
    }
    await this.transaction('rw', this.slots, async () => {
      const primary = inspect(await this.slots.get('primary'));
      const backup = inspect(await this.slots.get('backup'));
      // Never replace a version this build cannot understand, even when the other slot is valid.
      if (primary.kind === 'unsupported-version' || backup.kind === 'unsupported-version') throw new SaveDataError('unsupported-version');
      const current = select(primary, backup);
      if (current.kind === 'corrupt') throw new SaveDataError('corrupt');
      const revision = current.kind === 'saved' ? current.snapshot.saveRevision : 0;
      if (revision !== expectedRevision || (current.kind === 'saved' &&
        JSON.stringify(current.snapshot) !== JSON.stringify(expectedSnapshot))) throw new SaveConflictError();
      // If the primary is damaged, the backup is already the last valid snapshot.
      if (primary.kind === 'valid') await this.slots.put({ slot: 'backup', value: primary.snapshot });
      await this.slots.put({ slot: 'primary', value: validated.snapshot });
    });
    this.askToPersist();
  }
}
