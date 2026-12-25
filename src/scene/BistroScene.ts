import Phaser from 'phaser';
import { findOperation } from '../content/operations';
import { startLayout } from '../content/layout';
import { compareDepth, depthKey, project } from './iso';
import type { Session } from '../app/session';
import { cameraTransition, frameCamera, type Framing } from './camera';
import { runMinutes } from '../platform/perfRun';
import { atlasKey, createGrayboxAtlas, view } from './grayboxAtlas';

type Target = { id: string; image: Phaser.GameObjects.Image; moving: boolean; baseX: number; baseY: number };

/** Graybox scene with core-driven heroes. */
export class BistroScene extends Phaser.Scene {
  private targets: Target[] = [];
  private actors: Target[] = [];
  private outline!: Phaser.GameObjects.Graphics;
  private progress!: Phaser.GameObjects.Graphics;
  private heat!: Phaser.GameObjects.Graphics;
  private selected: Target | undefined;
  private cameraMotion!: ReturnType<typeof cameraTransition>;
  private framing!: Framing;
  private cameraSize = '';
  private feet = new Map<string, { x: number; y: number }>();

  /** A paused session keeps the world still and rejects taps. */
  constructor(private readonly session: Session) { super('bistro'); }

  create() {
    createGrayboxAtlas(this);
    this.framing = this.desiredFraming();
    this.cameraMotion = cameraTransition(this.cameraTarget());
    this.applyCamera();
    const rect = this.game.canvas.getBoundingClientRect();
    this.cameraSize = `${rect.width},${rect.height},${rect.left},${rect.top}`;
    const resize = () => { this.cameraSize = ''; this.updateCamera(0, true); };
    window.addEventListener('resize', resize);
    this.events.once('shutdown', () => window.removeEventListener('resize', resize));
    this.add.image(0, 0, atlasKey, 'room').setOrigin(0);
    for (const entry of startLayout.entries) {
      const x = entry.position.x + entry.footprint.w, y = entry.position.y + entry.footprint.h;
      const p = project({ x, y }, view);
      this.feet.set(entry.id, { x, y });
      const image = this.add.image(p.x, p.y, atlasKey, entry.id).setOrigin(0.5, 1);
      this.targets.push({ id: entry.id, image, moving: false, baseX: x, baseY: y });
    }
    const count = __HARNESS__ && new URLSearchParams(location.search).get('scene') === 'stress' ? 22 : 12;
    const heroes = this.session.heroes();
    for (let i = 0; i < count; i++) {
      const hero = heroes[i];
      const id = hero?.id ?? `npc-${i - 1}`;
      const baseX = hero?.foot.x ?? 6.4 + (i % 5) * 0.85;
      const baseY = hero?.foot.y ?? 0.8 + Math.floor((i - 2) / 5) * 1.5;
      const p = project({ x: baseX, y: baseY }, view);
      this.feet.set(id, { x: baseX, y: baseY });
      const image = this.add.image(p.x, p.y, atlasKey, hero ? 'hero' : 'npc').setOrigin(0.5, 1);
      const actor = { id, image, moving: true, baseX, baseY };
      this.actors.push(actor);
      if (hero) this.targets.push(actor);
    }
    this.sortDepth();
    this.outline = this.add.graphics().setDepth(100000);
    this.progress = this.add.graphics().setDepth(100001);
    this.heat = this.add.graphics().setDepth(100002);
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.session.paused()) return;
      // Phaser rebuilds the camera matrix only when it draws, so a tap mid-switch hits what is on screen.
      const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const target = this.hit(p.x, p.y);
      this.select(target);
      if (target?.id.startsWith('hero-')) this.session.selectHero(target.id);
      else if (target) this.session.walkTo(target.id);
    });
    if (__HARNESS__ && window.__bistro) {
      window.__bistro.targetPoint = (id) => {
        const target = this.targets.find(item => item.id === id);
        if (!target) return null;
        const bounds = this.bounds(target);
        const cx = (bounds.left + bounds.right) / 2, cy = (bounds.top + bounds.bottom) / 2;
        for (let radius = 0; radius < Math.max(bounds.right - bounds.left, bounds.height) / 2; radius += 3) {
          for (let angle = 0; angle < 8; angle++) {
            const x = cx + Math.cos(angle * Math.PI / 4) * radius, y = cy + Math.sin(angle * Math.PI / 4) * radius;
            if (this.hit(x, y) !== target) continue;
            const point = this.screenPoint(x, y);
            if (document.elementFromPoint(point.x, point.y) === this.game.canvas) return point;
          }
        }
        return null;
      };
      window.__bistro.targetRect = (id) => {
        const target = this.targets.find(item => item.id === id);
        if (!target) return null;
        const bounds = this.bounds(target);
        const from = this.screenPoint(bounds.left, bounds.top), to = this.screenPoint(bounds.right, bounds.bottom);
        return { left: from.x, top: from.y, right: to.x, bottom: to.y };
      };
      window.__bistro.overlap = () => {
        for (let y = 60; y < 500; y += 2) for (let x = 100; x < 850; x += 2) {
          const hits = this.hits(x, y);
          if (![[0, 0], [-5, -5], [5, 5]].every(([dx, dy]) => this.hit(x + dx, y + dy)?.id === 'cutting-board' && this.hits(x + dx, y + dy).some(t => t.id === 'fridge'))) continue;
          const point = this.screenPoint(x, y);
          if (document.elementFromPoint(point.x, point.y) === this.game.canvas) return { ...point, front: hits[0].id, behind: hits[1].id };
        }
        return null;
      };
      window.__bistro.heroes = () => this.session.heroes();
      window.__bistro.spritePosition = (id) => {
        const actor = this.actors.find(item => item.id === id);
        return actor ? { x: actor.image.x, y: actor.image.y } : null;
      };
      // Screen points are right only once the current transform has been drawn.
      let drawn: unknown;
      this.events.on('render', () => { drawn = this.cameraMotion.current(); });
      window.__bistro.camera = () => ({ ...this.cameraMotion.current(), framing: this.framing, settled: drawn === this.cameraMotion.current() && this.cameraMotion.settled() && this.desiredFraming() === this.framing });
      window.__bistro.setCamera = (zoom, x, y) => { this.cameraMotion.retarget({ zoom, x: x + this.scale.width / 2, y: y + this.scale.height / 2 }, true); this.applyCamera(); };
      window.__bistro.actorCount = this.actors.length;
      window.__bistro.selected = null;
      this.events.once('shutdown', () => {
        if (window.__bistro) { window.__bistro.targetPoint = undefined; window.__bistro.targetRect = undefined; window.__bistro.overlap = undefined; window.__bistro.setCamera = undefined; window.__bistro.camera = undefined; window.__bistro.spritePosition = undefined; window.__bistro.heroes = undefined; window.__bistro.selected = null; window.__bistro.actorCount = 0; }
      });
    }
  }

  private desiredFraming(): Framing {
    return __HARNESS__ && runMinutes(location.search) !== null ? 'overview' : this.session.framing();
  }
  private cameraTarget() {
    const rect = this.game.canvas.getBoundingClientRect();
    const scale = this.scale.height / (rect.height || this.scale.height);
    const top = document.querySelector('.hud-top')?.getBoundingClientRect();
    const bottom = document.querySelector('.hud-bottom')?.getBoundingClientRect();
    return frameCamera(this.framing, this.scale.width, this.scale.height, {
      left: 8 * scale, right: 8 * scale,
      top: Math.max(8, (top?.bottom ?? rect.top) - rect.top + 8) * scale,
      bottom: Math.max(8, rect.bottom - (bottom?.top ?? rect.bottom) + 8) * scale,
    });
  }
  private applyCamera() {
    const { x, y, zoom } = this.cameraMotion.current();
    this.cameras.main.setZoom(zoom).centerOn(x, y);
  }
  private updateCamera(delta: number, resize = false) {
    const framing = this.desiredFraming();
    const rect = this.game.canvas.getBoundingClientRect();
    const size = `${rect.width},${rect.height},${rect.left},${rect.top}`;
    if (framing !== this.framing || size !== this.cameraSize || resize) {
      this.framing = framing;
      this.cameraSize = size;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.cameraMotion.retarget(this.cameraTarget(), resize || reduced || this.session.paused());
    }
    this.cameraMotion.step(delta);
    this.applyCamera();
  }
  private sortDepth() {
    const objects = [...new Set([...this.targets, ...this.actors])];
    objects.sort((a, b) => compareDepth(depthKey(this.feet.get(a.id)!, a.id), depthKey(this.feet.get(b.id)!, b.id)));
    objects.forEach((object, index) => object.image.setDepth(index + 1));
  }
  private bounds(target: Target) {
    const { image } = target;
    const width = image.width + 12, height = image.height + 12;
    return { left: image.x - width / 2, right: image.x + width / 2, top: image.y - image.height - 6, bottom: image.y + 6, height };
  }
  private hits(x: number, y: number) {
    return this.targets.filter(t => { const b = this.bounds(t); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; }).sort((a, b) => b.image.depth - a.image.depth);
  }
  /** The frontmost target, except that the active hero wins over any station drawn across them. */
  private hit(x: number, y: number) {
    const hits = this.hits(x, y);
    if (hits[0]?.id.startsWith('hero-')) return hits[0];
    return hits.find(t => t.id === this.session.activeHero()) ?? hits[0];
  }
  private screenPoint(x: number, y: number) {
    const camera = this.cameras.main;
    // Invert the camera's screen-to-world affine transform, including rotation and zoom.
    const origin = camera.getWorldPoint(0, 0), dx = camera.getWorldPoint(1, 0), dy = camera.getWorldPoint(0, 1);
    const a = dx.x - origin.x, b = dy.x - origin.x, c = dx.y - origin.y, d = dy.y - origin.y;
    const determinant = a * d - b * c;
    const point = { x: (d * (x - origin.x) - b * (y - origin.y)) / determinant, y: (a * (y - origin.y) - c * (x - origin.x)) / determinant };
    const rect = this.game.canvas.getBoundingClientRect();
    return { x: rect.left + point.x * rect.width / this.scale.width, y: rect.top + point.y * rect.height / this.scale.height };
  }
  private select(target: Target | undefined) {
    this.selected = target;
    if (__HARNESS__ && window.__bistro) window.__bistro.selected = target?.id ?? null;
    this.drawOutline();
  }
  private drawOutline() {
    this.outline.clear();
    if (!this.selected) return;
    const b = this.bounds(this.selected);
    this.outline.lineStyle(3, 0xffdf71).strokeRect(b.left + 3, b.top + 3, b.right - b.left - 6, b.height - 6);
  }
  update(_time: number, delta: number) {
    this.updateCamera(delta);
    this.heat.clear();
    const stage = this.session.stoveStage();
    const stove = this.targets.find(({ id }) => id === 'stove');
    if (stage && stove) {
      const x = stove.image.x, y = stove.image.y - stove.image.height - 14;
      this.heat.fillStyle(0x29343a, 0.95).fillCircle(x, y, 14);
      if (stage === 'heating') this.heat.fillStyle(0x83c9f4).fillCircle(x, y, 8);
      else if (stage === 'ready') this.heat.fillStyle(0x8edb83).fillTriangle(x, y - 9, x - 9, y + 7, x + 9, y + 7);
      else if (stage === 'overcooking') this.heat.fillStyle(0xffc35a).fillRect(x - 8, y - 8, 16, 16);
      else this.heat.lineStyle(4, 0xff7d70).lineBetween(x - 7, y - 7, x + 7, y + 7).lineBetween(x + 7, y - 7, x - 7, y + 7);
    }
    if (this.session.paused()) return;
    const heroes = this.session.heroes();
    this.progress.clear();
    for (const hero of heroes) {
      if (hero.task?.stage !== 'working') continue;
      const operation = findOperation(hero.task.operationId);
      const station = this.targets.find(({ id }) => id === operation?.stationId);
      if (!station || !operation) continue;
      const x = station.image.x - 25, y = station.image.y - station.image.height - 12;
      this.progress.fillStyle(0x29343a, 0.95).fillRoundedRect(x - 2, y - 2, 54, 10, 3);
      this.progress.fillStyle(0xffdf71).fillRoundedRect(x, y, 50 * hero.task.progress / operation.work, 6, 2);
    }
    let moved = false;
    for (const actor of this.actors) {
      const hero = heroes.find(item => item.id === actor.id);
      const { x, y } = hero?.foot ?? { x: actor.baseX, y: actor.baseY };
      const p = project({ x, y }, view);
      const previous = this.feet.get(actor.id)!;
      if (previous.x !== x || previous.y !== y) {
        this.feet.set(actor.id, { x, y });
        actor.image.setPosition(p.x, p.y);
        moved = true;
      }
    }
    if (moved) this.sortDepth();
    if (this.selected?.moving) this.drawOutline();
  }
}
