import Phaser from 'phaser';
import { BistroScene } from './BistroScene';

export type RendererProfile = 'webgl' | 'canvas';

export function createGame(parent: HTMLElement, profile: RendererProfile): Phaser.Game {
  return new Phaser.Game({
    type: profile === 'canvas' ? Phaser.CANVAS : Phaser.WEBGL,
    parent,
    width: 960,
    height: 540,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [BistroScene],
  });
}
