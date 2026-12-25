import type Phaser from 'phaser';

type Holder = 'pause' | 'viewport';
type Hold = (holder: Holder, held: boolean) => void;

const holds = new WeakMap<Phaser.Game, Hold>();

/**
 * The only place that sleeps and wakes a game's loop: it sleeps while anyone holds it.
 * A hold placed before the first draw waits for it, so there is a static frame to show.
 * Call once right after creating the game, so that the first draw is seen.
 */
export function loopHold(game: Phaser.Game): Hold {
  let hold = holds.get(game);
  if (hold) return hold;
  const holders = new Set<Holder>();
  let drawn = false;
  const apply = () => {
    if (!drawn) return;
    if (holders.size) game.loop.sleep();
    else if (!game.loop.running) {
      game.loop.resetDelta();
      game.loop.wake();
    }
  };
  game.events.once('postrender', () => { drawn = true; apply(); });
  hold = (holder, held) => {
    if (held) holders.add(holder);
    else holders.delete(holder);
    apply();
  };
  holds.set(game, hold);
  return hold;
}
