import type Phaser from 'phaser';

/**
 * The only place that sleeps and wakes a game's loop.
 * A hold placed before the first draw waits for it, so there is a static frame to show.
 * Call once right after creating the game, so that the first draw is seen.
 */
export function createLoopHold(game: Phaser.Game): (held: boolean) => void {
  let held = false;
  let drawn = false;
  const apply = () => {
    if (!drawn) return;
    if (held) game.loop.sleep();
    else if (!game.loop.running) {
      game.loop.resetDelta();
      game.loop.wake();
    }
  };
  game.events.once('postrender', () => { drawn = true; apply(); });
  return (value) => {
    held = value;
    apply();
  };
}
