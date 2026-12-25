import type Phaser from 'phaser';

/** Temporary orientation handling; T09 will own pause reasons. */
export function watchGameViewport(element: HTMLElement, game: Phaser.Game, setPortrait: (portrait: boolean) => void): () => void {
  let ready = false;
  let sleeping = false;
  const update = () => {
    const viewport = window.visualViewport;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
    element.style.left = `${viewport?.offsetLeft ?? 0}px`;
    element.style.top = `${viewport?.offsetTop ?? 0}px`;
    const portrait = height > width;
    setPortrait(portrait);
    if (!ready) return;
    game.scale.refresh();
    if (portrait && !sleeping) {
      game.events.emit('viewport-sleep');
      game.loop.sleep();
      sleeping = true;
    } else if (!portrait && sleeping) {
      sleeping = false;
      game.loop.resetDelta();
      game.loop.wake();
    }
  };
  // Phaser emits ready before starting its loop. Wait for the first draw so
  // sleep also takes effect when the game opens in portrait.
  const onFirstDraw = () => { ready = true; update(); };
  game.events.once('postrender', onFirstDraw);
  window.addEventListener('resize', update);
  window.visualViewport?.addEventListener('resize', update);
  window.visualViewport?.addEventListener('scroll', update);
  update();
  return () => {
    window.removeEventListener('resize', update);
    window.visualViewport?.removeEventListener('resize', update);
    window.visualViewport?.removeEventListener('scroll', update);
    game.events.off('postrender', onFirstDraw);
    if (sleeping) game.loop.wake();
  };
}
