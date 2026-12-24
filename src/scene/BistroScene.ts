import Phaser from 'phaser';
import { startLayout } from '../content/layout';
import { compareDepth, depthKey, project } from './iso';
import { atlasKey, createGrayboxAtlas, view } from './grayboxAtlas';

export class BistroScene extends Phaser.Scene {
  constructor() { super('bistro'); }

  create() {
    createGrayboxAtlas(this);
    this.add.image(0, 0, atlasKey, 'room').setOrigin(0);
    const ordered = startLayout.entries.map(entry => {
      const foot = { x: entry.position.x + entry.footprint.w, y: entry.position.y + entry.footprint.h };
      return { entry, foot, key: depthKey(foot, entry.id) };
    }).sort((a, b) => compareDepth(a.key, b.key));
    ordered.forEach(({ entry, foot }, depth) => {
      const p = project(foot, view);
      this.add.image(p.x, p.y, atlasKey, entry.id).setOrigin(0.5, 1).setDepth(depth + 1);
    });
  }
}
