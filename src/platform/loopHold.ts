import type Phaser from 'phaser';

/**
 * The only place that sleeps and wakes a game's loop.
 * A hold placed before the scene's first draw waits for it: there is a static frame to show, and Phaser's
 * loader, which starts waiting files only from a running loop, gets the pictures needed for that frame.
 * Call right after creating the game. `ready` is the game event of a scene ready to draw.
 */
export function createLoopHold(game: Phaser.Game, ready: string): (held: boolean) => void {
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
  game.events.once(ready, () => game.events.once('postrender', () => { drawn = true; apply(); }));
  return (value) => {
    held = value;
    apply();
  };
}
