import { roomGesture } from './gesture';
import Phaser from 'phaser';
import { graphics } from '../platform/settings';
import { allDishes } from '../content/dishes';
import { workOf } from '../core/tasks';
import { findOperation } from '../content/operations';
import { heroRoles } from '../content/heroes';
import { lookOf } from '../content/looks';
import { errands, findWorker } from '../content/staff';
import { startLayout, STOVE_SLOTS, type Cell, type StoveSlot } from '../content/layout';
import { decorSpots, floorColours, wallColours } from '../content/decor';
import { wholeRoom } from '../core/room';
import type { TaskStage } from '../core/state';
import { ENTRANCE_ID } from '../core/orders';
import { PREP_PLACES } from '../core/stock';
import { ASSEMBLE_ID, CHOP_ID, MIX_ID } from '../core/recipes';
import { compareDepth, depthKey, project, view } from './iso';
import { cast, facesLeft, fallbackPose, playClip, standsBefore, seatClip, taskWork, workClip, type SeatPose } from './motion';
import { atTable, guestFoot, seats, type Seat } from './seats';
import { Passing } from './passing';
import { DOOR, drawn as drawnPoses, guestApproach, poseOval, touches, type Pose } from './street';
import { lightOf } from './sky';
import { stressCast, type StressFigure } from './stress';
import type { Session } from '../app/session';
import type { Cue } from '../app/cues';
import type { WareKind } from '../content/dishes';
import { cameraTransition, zoomRoom, roomZoomLimits, resizeFreeView, clearShift, inSight, frameSilhouettes, freeShift, hiddenArea, overlap, type Box, type CameraTransform, type Framing } from './camera';
import { bounds, corners, ownSquare, picker, silhouette } from './touch';
import { worldSize } from './profile';
import { runMinutes } from '../platform/perfRun';
import { addArt, addPanel, SCALE, SIGN_EDGE, PeopleArt, artLoaded, artPlace, foodFrame, pourFrame, setArt, setFill, setFood, panFrame, inIron, stackFrame, tubFrame, standing, loadArt, loadRoom, loadTerrace, roomFor, roomLoaded, roomsHeld, textureBytes, dropPainting, showRoom, terraceLoaded, headroom, patienceMark, sinkWaterFrame, fridgeDoorFrame, doorFrame, addLane, laneBox, ROOM_RETRY, type WareState } from './art';

type Target = { id: string; image: Phaser.GameObjects.Image; moving: boolean; baseX: number; baseY: number };

/** A tap this near a place still means it, in CSS px (Playtest2 §5). Nothing on the lane moves there. */
const NEAR_TAP = 8;
/** How large a station and a person are drawn, in units of the world, for the marks over them. */
const STATION = { w: 96, h: 76 }, FIGURE = { w: 64, h: 72 };
/** A guest with the bar over them, for the views that keep every place of theirs on the screen. */
const GUEST = { w: 40, h: 84 };
/** The dry shelf and the fridge are one place for a tap, and so are the sink and its drainer. */
const placeOf = (id: string) => id === 'dry-shelf' ? 'fridge' : id === 'drainer' ? 'sink' : id;
/** A place that owns a smaller square than this in the overview, in CSS px, opens its zone instead (Playtest2 §5). */
const OVERVIEW_TAP = 28;
/** How small the room may get, of its full size, to keep the guests' places clear of the HUD and not only what is tapped. */
const SHRINK_FIRST = 0.8;
/** How far above a guest's head their bubble and their ticket hang: over the bar, or in its place when it is hidden. */
const BUBBLE = 19, BARE_BUBBLE = 2, GUEST_TAG = 31, BARE_TAG = 14;

/** How far from its own place a mark goes to lie on nothing, in units of the world: nearby first. */
const REACHES = [{ side: 48, up: 72, down: 24 }, { side: 110, up: 150, down: 60 }];
/** The one line at the top at its tallest, a hint of two lines, in CSS px. */
const LINE_HEIGHT = 48;
const HOME = { dx: 0, dy: 0 };

/** A dark track and as much of its filling as is left or done (art/signals.py). */
type Bar = { track: Phaser.GameObjects.Image; fill: Phaser.GameObjects.Image };
type GuestSprite = { id: string; /** The one they have, or have just got up from. */ seat: Seat | null; /** How high their head is above the foot. */ head: number; /** How far over the head their bar is, while there is one. */ barred: number | null; image: Phaser.GameObjects.Image; bubble: Phaser.GameObjects.Image; patience: Bar };
type Work = { operationId: string; targetId: string; stage: TaskStage; progress: number };
type Load = { dishId: string; stepsDone: number } | null;
type Tag = { key: string; box: Box; panel: ReturnType<typeof addPanel>; image: Phaser.GameObjects.Image; text: Phaser.GameObjects.Text };

/** Phaser's own empty picture, for an image that gets its texture later. */
const BLANK = '__DEFAULT';
/** A hero at work is in front of the station and all that lies on it, which is within one depth of it. */
const AT_WORK = 0.8;
/** A seated guest is over their table, which is cut out of the picture, and under the dish on it. */
const AT_TABLE = 0.4;
/** The phases a guest spends on their chair; in all others they are on their feet. */
const SEATED: ReadonlySet<string> = new Set(['ordering', 'waiting-food', 'eating']);
/** Nothing in the room may cover a guest's patience. */
const PATIENCE_DEPTH = 100010;

/** Where the stacks stand on the furniture of art/stations.py, from the station's foot. */
const wareSpots = {
  counter: { state: 'clean', plate: { x: -19, y: -49 }, cup: { x: -5, y: -57 } },
  sink: { state: 'dirty', plate: { x: 18, y: -44 }, cup: { x: 4, y: -36 } },
} as const satisfies Record<string, { state: WareState } & Record<WareKind, { x: number; y: number }>>;
const wareKinds = ['plate', 'cup'] as const;
/**
 * A place for every piece there is, so that each shows on its own on the rack and on the drainer: a
 * diamond over the top without its far corner, which lies under the dishes of the pass. From the
 * middle of the top, far places first. The cups stand in front, where they hide no plate.
 */
const SLOTS = {
  plate: [{ x: -9, y: -5 }, { x: 9, y: -5 }, { x: -18, y: 0 }, { x: 0, y: 0 }, { x: 18, y: 0 }, { x: 9, y: 5 }],
  cup: [{ x: -9, y: 5 }, { x: 0, y: 9 }],
} as const satisfies Record<WareKind, readonly { x: number; y: number }[]>;
/** The middle of each slotted top from its station's foot, and which pieces stand there. */
const slotted = { rack: { state: 'dirty', from: 'rack', x: 0, y: -40 }, drainer: { state: 'clean', from: 'drainer', x: 0, y: -44 } } as const;
/** A piece in a slot and the tub in somebody's hands, beside their frames. */
const SLOT_SIZE = 0.75, TUB_SIZE = 0.85;
/** A guest's own piece on the way to the rack, small enough to leave the pair and the table beside them in sight. */
const RETURNED_SIZE = 0.7;
/** The basin of the sink and the top of a table, from the station's foot. */
const BASIN = { x: -7, y: -45 }, TABLE_TOP = { x: 0, y: -41 };

/** The middle of a station's floor from its foot, where its fitting's picture stands (art/stations.py). */
const FLOOR_MIDDLE = { x: 0, y: -16 };
/**
 * Where each kettle of the tea corner stands on its top, beside the floor middle: apart from each other and
 * from the clean ware on the counter. The second comes with the second burner.
 */
const KETTLES = [{ x: 8, y: -24.5 }, { x: -9, y: -17.5 }];

/** How far in front of the back wall a decoration on the floor stands. */
const DECOR_ROW = 0.35;

/** Where on the deck, in cells from its far left corner, the sign of a closed terrace stands. */
const CLOSED_SIGN = project({ x: wholeRoom.terrace!.x + 2.2, y: wholeRoom.terrace!.y + 3.5 }, view);

/** Where the terrace's picture lies in the world, with room for its plants above and its edge below. */
function terraceBox() {
  const { x, y, w, h } = wholeRoom.terrace!;
  const left = project({ x, y: y + h }, view).x, top = project({ x, y }, view).y - 24;
  return { left, top, w: project({ x: x + w, y }, view).x - left, h: project({ x: x + w, y: y + h }, view).y - top + 8 };
}

/**
 * Where each dish on the pass lies, along its top from the kitchen's end, clear of Mira for the oldest; the foot
 * of the pass is its near corner. The place never follows the choice, or dishes would move with nobody near.
 * The middle one stands over the middle of the top, and the step leaves a gap between any two dishes.
 */
const passSpot = ({ x, y }: { x: number; y: number }, place: number) => ({ x: x - 8 + place * 24, y: y - 43.5 - place * 8 });

const shadesOf = ({ floor, wall }: { floor: string; wall: string }) =>
  [floorColours.find(({ id }) => id === floor)!.shades, wallColours.find(({ id }) => id === wall)!.shades] as const;

/**
 * How large a dish is drawn beside its 36×27 frame: held by a figure, lying on a table, on the narrow pass,
 * being worked on, on the counter, inside a tag and in a line of the containers. Pans, pots and kettles have one size on
 * the burner and in hands, which art/food.py counts on (`IRON_SIZE`).
 */
const FOOD = { held: 0.85, lying: 0.9, passed: 0.7, work: 1.2, counter: 1, iron: 1.1, tag: 0.75, box: 0.65 } as const;
/** Work during which the food lies on its station and is not in the hands. */
const LAID: ReadonlySet<string> = new Set([CHOP_ID, MIX_ID, ASSEMBLE_ID]);
/**
 * Where the middle of a dish being made is, from the foot of its station. On the counter it lies at the near
 * corner, before the clean stacks and short of the head of whoever leans over it.
 */
const COUNTER_FOOD = { x: -2, y: -37.5 }, BOARD_FOOD = { x: 0, y: -51 };
/** Where the middle of a food frame is over a burner, from the stove's foot, for its iron to stand on the ring. */
const PAN = { x: 0, y: -48.5 };

/**
 * The containers stand in rows of two on the wall above the shelf, their right edge and foot measured
 * from the middle of the shelf's cell, so that they lie over no station of the wall.
 */
const CONTAINERS = { x: 108, y: -68 }, CONTAINER_ROW = 31, CONTAINER_TITLE = 20;

/**
 * The colour of the words in each tag. A paid guest's box is a green pill and a lost one's a red
 * square-cornered one, so they differ by shape and by the mark in the text as well as by colour.
 */
const tagColors = { plain: '#ffdf71', paid: '#fbf8ee', lost: '#fff9df' } as const;
/**
 * Where the tables that want the dish are named, from the foot of the pass: the left end of the tag.
 * Over the hall, where no ticket reaches when the pass itself is clear. It has the narrow floor between
 * whoever stands at the pass and the marks of the guest at the first table, so it goes on in lines.
 * Any farther out it leaves the kitchen view of a 667×320 screen.
 */
const PICKUP = { x: 72, y: -65 };
const PICKUP_PER_LINE = 3;

/**
 * Where the tag of what Lev would do hangs, from the foot of its station: clear of the
 * progress bar and the work. A stove's takes the place of its stage sign. The twin stoves stand too
 * close for tags over their middles, so theirs lean apart, and the board's leans away from them.
 * The fridge and the tea corner have none: theirs stand over the model they name.
 */
const tagSpots: Record<string, { x: number; y: number }> = {
  'cutting-board': { x: -28, y: -98 }, counter: { x: 30, y: -62 },
  stove: { x: -10, y: -90 }, stove2: { x: 10, y: -90 },
};
/** Where the load stands on the shelf and where its tag hangs, from the station's foot. */
const SHELF_FOOD = { x: 0, y: -40 }, SHELF_TAG = { x: -18, y: 26 };
/** How high over a stove's foot the tag of its pan hangs, above the stage sign. */
const PAN_TAG = 116;

/** Drawn behind everything that stands, which starts at depth 1, so a sign hides nobody in the line. */
const SIGN_DEPTH = 0.9;
/** The name of a place on arrival, in CSS px, and the smallest number of a table, there and in the world. */
const NAME_SIZE = 14, NUMBER_SIZE = 12;
/** Words are made at this size and scaled to the camera. */
const WORDS_FONT = 28;
/** Where a table's number is, from its foot: on the near rim of the top, on the side away from the chair. */
const TABLE_NUMBER = { x: 17, y: -33 };
/**
 * The menu board hangs on the hall’s back wall, inside its right-hand corner.
 */
const BOARD = (() => { const { x, y } = project({ x: startLayout.size.w, y: 0 }, view); return { x: x - 148, y: y - 86 }; })();
/** A guest on the lane and the same guest inside have their feet apart. */
const laneKey = (id: string) => `lane-${id}`;
/** The leaf starts to swing this many cells before its full width is wanted. */
const DOOR_AHEAD = 0.6;
/** The table that stands before the way to the door as the screen sees it, and how much of it stays while a guest passes behind. */
const DOOR_TABLE = 'table-7', SEEN_THROUGH = 0.35;
/** Where the door sorts: over the floor behind it, under whoever sits before it on the terrace. */
const DOOR_DEPTH: Cell = { x: DOOR.x, y: DOOR.y + 0.25 };
/**
 * The middle of the top of the bistro's name: on its chains, high over the right end of the back wall
 * (art/rooms.py `sign_bracket`), where it hides nobody and nobody walks under it.
 */
const NAME_AT = (() => { const { x, y } = project({ x: startLayout.size.w, y: 0 }, view); return { x: x - 46, y: y - 137 }; })();
/** Each dish has a line of the board this high. */
const BOARD_LINE = 14;
/** Short boards sit right; wider two-column boards sit farther left on the wall. */
const boardShift = (count: number) => count >= 8 ? -60 : count >= 1 ? 40 : 0;
/** Raise longer boards to keep their lower edge clear of the entrance and tables. */
const boardRise = (count: number) => count >= 8 ? 4 * BOARD_LINE : count >= 5 ? Math.min(count - 4, 3) * BOARD_LINE : 0;
/** The availability display uses a 40 × 40 picture with its foot at (20, 34). */
const AUTO_BOARD = { left: BOARD.x - 37, top: BOARD.y + 2, right: BOARD.x + 3, bottom: BOARD.y + 42 };

/** Events of the game: the room is on the screen and can be played, or a picture of it did not arrive. */
export const SCENE_READY = 'scene-ready', SCENE_FAILED = 'scene-failed';

/** The room with core-driven heroes. */
export class BistroScene extends Phaser.Scene {
  private targets: Target[] = [];
  private actors: Target[] = [];
  private hintArrow!: Phaser.GameObjects.Image;
  /** Everything that hangs over the room now, each moved clear of what was placed before it. */
  private placed: [string, Box][] = [];
  /** What no mark may lie on: faces, what is held or on the pass, the signs and the marks placed so far. */
  private taken: Box[] = [];
  /** How far each mark was moved, so that it stays there while that place is free. */
  private shifts = new Map<string, { dx: number; dy: number }>();
  /** Marks the dish on the pass that goes next. */
  private pick!: Phaser.GameObjects.Image;
  /** One for each hero or worker busy with their hands. */
  private progress: Bar[] = [];
  /** The stage sign of each stove. */
  private heat = new Map<StoveSlot, Phaser.GameObjects.Image>();
  /** The seconds left, in the stage sign of each stove. */
  private heatTimes = new Map<string, Phaser.GameObjects.Text>();
  /** The order of work: a number and a dish over a station, a pan or a table, and by the pass. */
  private tags: Tag[] = [];
  private usedTags = 0;
  /** The name of the place the active hero has just reached. */
  private placeName!: Phaser.GameObjects.Text;
  private namedPlace = '';
  private tableNumbers = new Map<string, Phaser.GameObjects.Text>();
  /** The HUD as it was last measured, in CSS px from the canvas corner. */
  private hud: Box[] = [];
  /** The panels and messages open over the room now, measured with it. */
  private panels: Box[] = [];
  private boardPanel!: ReturnType<typeof addPanel>;
  /** The line through a dish that is off the menu for now. */
  private boardInk!: Phaser.GameObjects.Graphics;
  private boardLabels: Phaser.GameObjects.Text[] = [];
  private boardStrikes: Box[] = [];
  /** Where the board and the name sign are, in units of the world, once they are up. */
  private signBoxes: { board: Box | null; name: Box } | undefined;
  /** The containers' list, while there is one. */
  private containerBox: Box | undefined;
  /** The boxes of `extras` that the view aimed at makes room for, and what `extras` were then. */
  private extrasShown: Box[] = [];
  private extrasAimed = '';
  /** «Повна посадка» at the entrance, while nobody new is let in. */
  private fullSign!: Phaser.GameObjects.Text;
  private containerTitle!: Phaser.GameObjects.Text;
  private containerHead!: ReturnType<typeof addPanel>;
  private containerRows: { panel: ReturnType<typeof addPanel>; box: Phaser.GameObjects.Image; image: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; cell: Box }[] = [];
  private people!: PeopleArt;
  private guests = new Map<string, GuestSprite>();
  /** Who is on the lane, on the way to the door or from it. */
  private onLane = new Map<string, Phaser.GameObjects.Image>();
  /** One at every seat, empty ones too, sorted by depth with the rest of the room. */
  private chairs = new Map<string, { id: string; image: Phaser.GameObjects.Image }>();
  /** The table each seated guest is drawn over. */
  private seated = new Map<string, string>();
  private readonly passing = new Passing();
  /** The figures of the harness's stress scene, as last drawn; none in any other. */
  private staged: StressFigure[] = [];
  private stressed = false;
  /** Hired staff on the shift. They are no tap targets. */
  private staff = new Map<string, { id: string; image: Phaser.GameObjects.Image }>();
  /** Small pictures that follow the state: food in hands and on the pass, dishes on tables, work at stations. */
  private props = new Map<string, Phaser.GameObjects.Image>();
  private cameraMotion!: ReturnType<typeof cameraTransition>;
  private framing!: Framing;
  private cameraSize = '';
  private freeCamera = false;
  private cameraCssRatio = 1;
  /** The view last aimed at, in CSS px. */
  private fitted?: CameraTransform;
  private roomImage!: Phaser.GameObjects.Image;
  /** The deck outside, and the sign on it while the weather keeps it closed. */
  private terraceImage!: Phaser.GameObjects.Image;
  private terraceSign!: Phaser.GameObjects.Text;
  private worksSign!: Phaser.GameObjects.Text;
  /** Hangs on the station that broke today (T36). */
  private brokenSign!: Phaser.GameObjects.Text;
  private roomKey = '';
  /** The room on the screen and its colours. */
  private paintKey = '';
  private retryRoomAt = 0;
  /** Whether the lane behind the room has arrived. */
  private laneShown = false;
  private laneArt?: ReturnType<typeof addLane>;
  /** The leaf of the door to the lane, which opens and shuts apart from its frame. */
  private doorLeaf!: Phaser.GameObjects.Image;
  /** The bistro's name and the wood it is written on. */
  private nameSign!: Phaser.GameObjects.Text;
  private namePanel!: ReturnType<typeof addPanel>;
  private feet = new Map<string, { x: number; y: number }>();
  /** The station each hero with a clip for their work leans over. */
  private atWork = new Map<string, string>();

  /** A paused session keeps the world still and rejects taps. */
  constructor(private readonly session: Session) { super('bistro'); }

  preload() {
    loadArt(this, this.session.room());
  }

  create() {
    if (!artLoaded(this, this.session.room())) {
      // Stopped before its first update; the page says what is wrong.
      this.scene.stop();
      this.game.events.emit(SCENE_FAILED);
      return;
    }
    // Painted anew, also when the scene restarts.
    this.roomKey = this.paintKey = '';
    this.framing = this.desiredFraming();
    // The signs and the containers go up first: the view makes room for them, and a restored game is
    // drawn only once.
    this.signBoxes = this.containerBox = undefined;
    this.extrasAimed = '';
    this.boardPanel = addPanel(this, 'chalkboard', SIGN_DEPTH);
    this.boardInk = this.add.graphics().setDepth(SIGN_DEPTH + 0.02);
    this.boardLabels = Array.from({ length: allDishes.length }, (_, i) => this.add.text(BOARD.x + SIGN_EDGE, BOARD.y + 9 + i * BOARD_LINE, '', { fontSize: '11px', color: '#fff9df', resolution: 2 }).setDepth(SIGN_DEPTH + 0.01));
    this.fullSign = this.add.text(BOARD.x, 0, 'Повна посадка', { fontFamily: 'sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#fff9df', backgroundColor: '#9c2a12', padding: { x: 6, y: 3 }, resolution: 2 })
      .setOrigin(0, 1).setDepth(99999).setVisible(false);
    this.namePanel = addPanel(this, 'name-sign', SIGN_DEPTH);
    this.nameSign = this.add.text(0, 0, this.session.bistro().name, { fontFamily: 'Georgia, serif', fontSize: '13px', fontStyle: 'bold', color: '#fff3d0', align: 'center', resolution: 2 })
      .setOrigin(0.5).setDepth(SIGN_DEPTH + 0.01);
    this.addContainers();
    this.syncContainers();
    this.cameraMotion = cameraTransition({ x: 0, y: 0, zoom: 1 });
    // A scene object is reused when it restarts; the old sprites are gone with the old display list.
    this.guests.clear();
    this.onLane.clear();
    this.chairs.clear();
    this.seated.clear();
    this.staff.clear();
    this.people = new PeopleArt(this.textures);
    const people = this.people;
    const cleanupPeople = () => {
      this.events.off('shutdown', cleanupPeople);
      this.events.off('destroy', cleanupPeople);
      people.destroy();
    };
    this.events.once('shutdown', cleanupPeople);
    this.events.once('destroy', cleanupPeople);
    this.atWork.clear();
    this.props.clear();
    this.tags = [];
    this.shifts.clear();
    this.progress = [];
    this.heat.clear();
    this.heatTimes.clear();
    this.tableNumbers.clear();
    this.fitted = undefined;
    this.freeCamera = false;
    const resize = () => { this.cameraSize = ''; this.updateCamera(0, true); this.lookAround(); };
    this.scale.on('resize', resize);
    const cleanupResize = () => {
      this.events.off('shutdown', cleanupResize);
      this.events.off('destroy', cleanupResize);
      this.scale.off('resize', resize);
    };
    this.events.once('shutdown', cleanupResize);
    this.events.once('destroy', cleanupResize);
    this.laneShown = false;
    const laneArt = this.laneArt = addLane(this, ready => {
      // What has just arrived is laid clear of places and marks, though a paused game takes no step.
      const arrived = ready && !this.laneShown;
      this.laneShown = ready;
      if (arrived) this.syncStreet(true);
      this.drawStill();
    });
    const cleanupLane = () => {
      this.events.off('shutdown', cleanupLane);
      this.events.off('destroy', cleanupLane);
      laneArt.destroy();
      this.laneArt = undefined;
    };
    this.events.once('shutdown', cleanupLane);
    this.events.once('destroy', cleanupLane);
    this.syncSky();
    this.roomImage = this.add.image(0, 0, BLANK);
    this.syncRoomPicture();
    const deck = terraceBox();
    // Above the room's picture and under everything that stands on a floor.
    this.terraceImage = this.add.image(deck.left, deck.top, BLANK).setDepth(0.1);
    // Between the two tables, off the way in from the lane.
    this.terraceSign = this.add.text(CLOSED_SIGN.x, CLOSED_SIGN.y, 'Тераса\nзачинена', { fontFamily: 'sans-serif', fontSize: '13px', fontStyle: 'bold', align: 'center', color: '#fff9df', backgroundColor: '#33546b', padding: { x: 6, y: 3 }, resolution: 2 })
      .setOrigin(0.5).setDepth(99996);
    this.worksSign = this.add.text(500, 310, 'Будівельні роботи', { fontSize: '16px', color: '#fff', backgroundColor: '#85481f', padding: { x: 6, y: 4 } }).setDepth(99999);
    const step = project(DOOR, view);
    this.doorLeaf = addArt(this, step.x, step.y, 'entrance-leaf-1');
    for (const entry of wholeRoom.entries) {
      const x = entry.position.x + entry.footprint.w, y = entry.position.y + entry.footprint.h;
      // The door is not in the middle of its cell, whose floor stays empty.
      const door = entry.id === ENTRANCE_ID;
      const p = door ? step : project({ x, y }, view);
      this.feet.set(entry.id, door ? DOOR_DEPTH : { x, y });
      const image = addArt(this, p.x, p.y, entry.id);
      this.targets.push({ id: entry.id, image, moving: false, baseX: x, baseY: y });
      const seat = seats.get(entry.id);
      if (!seat) continue;
      // The place is laid towards the chair, and a round table may be mirrored.
      image.setFlipX(seat.left);
      this.tableNumbers.set(entry.id, this.words(entry.id.split('-')[1]!).setStroke('#29343a', 8).setPosition(p.x + (seat.left ? 1 : -1) * TABLE_NUMBER.x, p.y + TABLE_NUMBER.y));
      const id = `chair-${entry.id}`, at = project(seat.chair, view);
      this.feet.set(id, seat.chair);
      this.chairs.set(entry.id, { id, image: addArt(this, at.x, at.y, 'chair').setFlipX(seat.left) });
    }
    this.placeName = this.words('').setBackgroundColor('#29343a').setPadding(12, 4).setDepth(100004).setVisible(false);
    this.syncBoard();
    this.syncRoom();
    // The view fits the models, and a restored game is drawn only once.
    this.aimCamera(true, false);
    this.applyCamera();
    this.cameraSize = this.viewKey();
    // Figures beside the heroes only load the harness: the stress scene's animated cast, and standing ones in timed runs.
    this.stressed = __HARNESS__ && new URLSearchParams(location.search).get('scene') === 'stress';
    this.staged = [];
    const heroes = this.session.heroes();
    const extra = this.stressed ? stressCast(this.session.walkTime()).map(({ id, person, foot }) => ({ id, person, foot }))
      : Array.from({ length: __HARNESS__ && runMinutes(location.search) !== null ? 10 : 0 }, (_, i) => ({
        id: `npc-${i + 1}`, person: ['student', 'grandma', 'office', 'couple', 'gourmet'][(i + 2) % 5]!,
        foot: { x: 6.4 + ((i + 2) % 5) * 0.85, y: 0.8 + Math.floor(i / 5) * 1.5 },
      }));
    for (const { id, foot, frame, hero } of [
      ...heroes.map(hero => ({ id: hero.id as string, foot: hero.foot, frame: heroRoles[hero.id].frame as string, hero: true })),
      ...extra.map(({ id, foot, person }) => ({ id, foot, frame: standing(person), hero: false })),
    ]) {
      const p = project(foot, view);
      this.feet.set(id, { x: foot.x, y: foot.y });
      const image = addArt(this, p.x, p.y, frame);
      const actor = { id, image, moving: true, baseX: foot.x, baseY: foot.y };
      this.actors.push(actor);
      if (hero) this.targets.push(actor);
    }
    this.brokenSign = this.add.text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#fff9df', backgroundColor: '#9c2a12', padding: { x: 4, y: 2 }, resolution: 2 })
      .setOrigin(0.5, 0.5).setDepth(99999).setVisible(false);
    this.syncPeople();
    this.sortDepth();
    this.syncKitchen();
    // Drawn for a dish on a table, so smaller round one on the pass.
    this.pick = addArt(this, 0, 0, 'frame-pick').setScale(FOOD.passed / FOOD.lying / SCALE).setVisible(false);
    this.hintArrow = addArt(this, 0, 0, 'hint-arrow').setDepth(99997).setVisible(false);
    // A Phaser text owns a texture. Reuse these by position in the draw, never by guest ID.
    // Start with room for the stress scene's 20 guests and the station and pass signs.
    for (let i = 0; i < 20 + wholeRoom.entries.length; i++) this.addTag();
    for (const slot of STOVE_SLOTS) {
      this.heat.set(slot, addArt(this, 0, 0, 'heat-heating').setDepth(100002).setVisible(false));
      this.heatTimes.set(slot, this.add.text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '11px', fontStyle: 'bold', resolution: 2 }).setOrigin(0.5).setDepth(100003));
    }
    const canvas = this.game.canvas;
    const gesture = roomGesture<{ id: string; small: boolean } | null>();
    const modalOpen = () => !!document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]');
    const down = (event: PointerEvent) => {
      if (this.session.paused() || modalOpen() || event.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      // The camera matrix is the one used for the last drawn frame.
      const p = this.cameras.main.getWorldPoint((event.clientX - rect.left) * this.scale.width / rect.width, (event.clientY - rect.top) * this.scale.height / rect.height);
      const hit = this.hit(p.x, p.y);
      const target = hit ? { id: hit.id, small: !hit.moving && this.session.overview() && this.ownedSquare(hit.id) < OVERVIEW_TAP } : null;
      if (gesture.down(event.pointerId, event.clientX, event.clientY, target)) canvas.setPointerCapture(event.pointerId);
    };
    const changeView = (from: { x: number; y: number }, to: { x: number; y: number }, scale: number) => {
      const rect = canvas.getBoundingClientRect(), { width, height } = this.canvasBox();
      const local = (p: { x: number; y: number }) => ({ x: p.x - rect.left, y: p.y - rect.top });
      const current = this.cameraMotion.current(), zoom = this.onScreen(), layout = this.session.room();
      const next = zoomRoom({ ...current, zoom }, local(from), local(to), scale, width, height, layout, roomZoomLimits(width, height, layout, this.outlines()));
      this.freeCamera = true;
      this.cameraMotion.retarget({ ...next, zoom: next.zoom * this.scale.height / height }, true);
      this.applyCamera();
    };
    const move = (event: PointerEvent) => {
      if (this.session.paused() || modalOpen()) { cancel(); return; }
      const change = gesture.move(event.pointerId, event.clientX, event.clientY);
      if (change && (change.scale !== 1 || change.from.x !== change.to.x || change.from.y !== change.to.y)) changeView(change.from, change.to, change.scale);
    };
    const wheel = (event: WheelEvent) => {
      if (this.session.paused() || modalOpen()) return;
      event.preventDefault();
      const point = { x: event.clientX, y: event.clientY };
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.canvasBox().height : 1);
      changeView(point, point, Math.exp(-Math.max(-500, Math.min(500, delta)) * 0.002));
    };
    const up = (event: PointerEvent) => {
      if (this.session.paused() || modalOpen()) { cancel(); return; }
      const tap = gesture.up(event.pointerId, event.clientX, event.clientY);
      if (!tap) return;
      const target = tap.target;
      if (__HARNESS__ && window.__bistro) window.__bistro.tapped = target?.id ?? null;
      if (target?.small) this.session.openZone(target.id);
      else if (target?.id.startsWith('hero-')) this.session.selectHero(target.id);
      else if (target) this.session.walkTo(target.id);
      if (__HARNESS__ && window.__bistro) window.__bistro.selected = target?.small ? null : target?.id ?? null;
    };
    const cancel = () => {
      for (const id of gesture.cancel()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    };
    const stopPause = this.session.onPause(cancel);
    const stopCamera = this.session.onCameraRequest(() => {
      cancel();
      this.freeCamera = false;
      this.framing = this.desiredFraming();
      this.aimCamera(graphics.reducedMotion(), false);
      this.cameraSize = this.viewKey();
    });
    const observer = new MutationObserver(() => { if (modalOpen()) cancel(); });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'role'] });
    this.scale.on('resize', cancel);
    window.addEventListener('resize', cancel);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancel);
    const lost = (event: PointerEvent) => { if (gesture.has(event.pointerId)) cancel(); };
    canvas.addEventListener('lostpointercapture', lost);
    canvas.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('blur', cancel);
    const cleanupGesture = () => {
      cancel();
      stopPause();
      stopCamera();
      observer.disconnect();
      this.scale.off('resize', cancel);
      window.removeEventListener('resize', cancel);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', cancel);
      canvas.removeEventListener('lostpointercapture', lost);
      canvas.removeEventListener('wheel', wheel);
      window.removeEventListener('blur', cancel);
      this.events.off('shutdown', cleanupGesture);
      this.events.off('destroy', cleanupGesture);
    };
    this.events.once('shutdown', cleanupGesture);
    this.events.once('destroy', cleanupGesture);
    if (__HARNESS__ && window.__bistro) {
      window.__bistro.touch = (cell) => this.touchView(cell);
      window.__bistro.placeName = () => {
        const { visible, text, alpha } = this.placeName;
        return visible ? { id: this.namedPlace, text, alpha, box: this.screenBox(this.placeName.getBounds()) } : null;
      };
      window.__bistro.words = () => this.children.list.flatMap(object => object instanceof Phaser.GameObjects.Text && object.visible && object.text ? [object.text] : []);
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
      // The middle of what is drawn of a target: where a player aims.
      window.__bistro.picturePoint = (id) => {
        const target = this.targets.find(item => item.id === id);
        if (!target?.image.visible) return null;
        const { left, top, right, bottom } = bounds(silhouette(target.image));
        return this.screenPoint((left + right) / 2, (top + bottom) / 2);
      };
      // A place, a hero or a guest.
      window.__bistro.targetRect = (id) => {
        const target = this.targets.find(item => item.id === id) ?? this.guests.get(id) ?? (this.onLane.has(id) ? { image: this.onLane.get(id)! } : undefined);
        if (!target) return null;
        return this.screenBox(this.bounds(target));
      };
      window.__bistro.heroes = () => this.session.heroes();
      window.__bistro.spritePosition = (id) => {
        const actor = this.actors.find(item => item.id === id) ?? this.guests.get(id) ?? this.staff.get(id) ?? (this.onLane.has(id) ? { image: this.onLane.get(id)! } : undefined);
        return actor ? { x: actor.image.x, y: actor.image.y } : null;
      };
      // What is opaque of a dish lying in this place of the pass, in world units.
      window.__bistro.passOutline = (dishId, place) => {
        const { x, y } = passSpot(this.station('pass'), place);
        const image = setFood(this.add.image(x, y, BLANK), foodFrame(dishId), FOOD.passed), outline = silhouette(image);
        image.destroy();
        return outline;
      };
      // The drawn width of a figure's picture without its shadow, in world units.
      window.__bistro.bodyWidth = (frame) => {
        const image = addArt(this, 0, 0, frame), { left, right } = bounds(silhouette(image));
        image.destroy();
        return right - left;
      };
      window.__bistro.spriteFlip = (id) => (this.actors.find(item => item.id === id) ?? this.guests.get(id) ?? this.staff.get(id))?.image.flipX ?? null;
      window.__bistro.stress = () => this.staged.map(({ id, person, live, foot }) => ({ id, person, live, at: project(foot, view) }));
      window.__bistro.spriteClip = (id) => (this.actors.find(item => item.id === id) ?? this.guests.get(id) ?? this.staff.get(id))?.image.frame.name ?? null;
      window.__bistro.spriteFrame = (id) => {
        const clip = window.__bistro?.spriteClip?.(id);
        if (!clip) return null;
        return clip.startsWith('standing-') ? clip.split('-')[1]! : artPlace(clip)!.sheet.replace(/-[1-4]$/, '');
      };
      window.__bistro.figureSize = (id) => {
        const image = this.actors.find(actor => actor.id === id)?.image;
        if (!image) return null;
        const { foot, chin, crown } = artPlace(image.frame.name)!.frame;
        if (!chin || !crown) return null;
        const y = (point: [number, number]) => this.screenPoint(image.x, image.y + (point[1] - foot[1]) * image.scaleY).y;
        return { height: y(foot) - y(crown), head: y(chin) - y(crown) };
      };
      window.__bistro.staff = () => this.session.workers().map(({ id, task, carrying, waits }) => {
        const job = task ? errands[task.operationId][task.stage === 'walking' ? 0 : 1] : waits;
        const dishId = task?.dishId ?? carrying?.dishId;
        return { id, says: [findWorker(id)!.name, job, dishId && this.session.dishName(dishId).toLowerCase()].filter(Boolean).join(' · ') };
      });
      window.__bistro.roomSignals = () => {
        const bars = new Set<unknown>([...this.guests.values()].flatMap(({ patience }) => [patience.track, patience.fill]));
        const images = this.children.list.filter(object => object instanceof Phaser.GameObjects.Image && object.visible) as Phaser.GameObjects.Image[];
        // A part of a panel is named after the panel.
        const names = images.map(image => image.frame.name.replace(/-\d\d$/, '')).filter(name => artPlace(name)?.sheet === 'signals');
        const onScreen = (marks: Iterable<readonly [string, Box]>) => Object.fromEntries([...marks].map(([key, box]) => [key, this.screenBox(box)]));
        return {
          patienceFront: this.children.list.every(object => bars.has(object) || !('depth' in object) || (object.depth as number) < PATIENCE_DEPTH),
          shown: [...new Set(names)].sort(),
          boxes: onScreen([
            ...this.placed,
            ...[...this.tableNumbers].filter(([, text]) => text.visible).map(([id, text]) => [`number-${id}`, text.getBounds()] as const),
          ]),
          // What no mark may lie on.
          clear: onScreen(this.keepClear()),
          figures: onScreen([...this.actors, ...this.guests.values(), ...this.staff.values()]
            .filter(({ image }) => image.visible).map(({ id, image }) => [id, bounds(silhouette(image))] as const)),
        };
      };
      window.__bistro.marks = () => [
        ...this.tags.slice(0, this.usedTags).map(({ key, image, text }) => ({ key, text: text.text, dish: image.visible ? image.frame.name.replace('food-', '') : null })),
        ...[...this.heatTimes].filter(([, text]) => text.visible).map(([slot, text]) => ({ key: `time-${slot}`, text: text.text, dish: null })),
      ];
      // Every picture of food on the screen, by what it is the picture of.
      window.__bistro.food = () => {
        const places = new Map([
          ...[...this.props].map(([key, image]) => [image, key] as const),
          ...this.tags.slice(0, this.usedTags).map(({ key, image }) => [image, `tag-${key}`] as const),
        ]);
        return this.children.list.flatMap(object => object instanceof Phaser.GameObjects.Image && object.visible && object.frame.name.startsWith('food-')
          ? [{ at: places.get(object) ?? 'list', frame: object.frame.name }] : []);
      };
      window.__bistro.ware = () => ({
        shown: Object.fromEntries([...this.props].filter(([, { frame }]) => artPlace(frame.name)?.sheet === 'ware').map(([key, { frame }]) => [key, frame.name])),
      });
      window.__bistro.passLayers = () => {
        const place = this.session.roomMarks().pass?.place;
        const dish = place === undefined ? undefined : this.props.get(`pass-${place}`);
        const mira = this.actors.find(actor => actor.id === 'hero-2');
        return dish && mira && this.pick.visible ? { dish: dish.depth, pick: this.pick.depth, mira: mira.image.depth } : null;
      };
      window.__bistro.doorSign = () => this.fullSign.visible ? this.fullSign.text : null;
      window.__bistro.doorSignRect = () => this.fullSign.visible ? this.screenBox(this.fullSign.getBounds()) : null;
      window.__bistro.rooms = () => roomsHeld(this);
      window.__bistro.textureBytes = () => textureBytes(this);
      window.__bistro.lane = () => this.laneShown;
      window.__bistro.sky = () => this.laneArt?.sky() ?? null;
      window.__bistro.laneRests = () => this.laneArt?.rests() ?? false;
      // Each part that moves outside, and which places and marks it lies under now.
      window.__bistro.street = () => {
        const over = [
          ...this.tapShapes().map(({ id, points }) => ({ id, points, near: NEAR_TAP })),
          ...Object.entries(window.__bistro!.roomSignals!()).flatMap(([kind, marks]) => kind === 'boxes' || kind === 'clear'
            ? Object.entries(marks as Record<string, Box>).map(([id, box]) => ({ id, points: corners(box), near: 0 })) : []),
        ];
        const onScreen = (pose: Pose) => {
          const oval = poseOval(pose, laneBox);
          if (!oval) return [];
          const at = this.screenPoint(oval.x, oval.y), scale = this.onScreen();
          return [{ ...at, rx: oval.rx * scale, ry: oval.ry * scale }];
        };
        const { width, height } = this.canvasBox();
        return (this.laneArt?.street() ?? []).map(part => {
          const shown = drawnPoses(part).flatMap(onScreen);
          return {
            id: part.id, area: this.screenBox(part.area), pose: JSON.stringify(part.poses(part.age)),
            inView: shown.some(({ x, y, rx, ry }) => x + rx > 0 && x - rx < width && y + ry > 0 && y - ry < height),
            under: shown.flatMap(oval => over.filter(cover => touches(oval, cover)).map(({ id }) => id)),
          };
        });
      };
      window.__bistro.terrace = () => this.terraceImage.visible ? this.terraceImage.frame.name : null;
      window.__bistro.terraceSign = () => this.terraceSign.visible ? this.terraceSign.text.replace('\n', ' ') : null;
      window.__bistro.nameSign = () => this.nameSign.text;
      window.__bistro.door = () => this.doorLeaf.frame.name;
      window.__bistro.decorProp = id => {
        const prop = this.props.get(id);
        return prop ? { sheet: artPlace(prop.frame.name)?.sheet ?? '', frame: prop.frame.name, x: prop.x, y: prop.y, box: bounds(silhouette(prop)) } : null;
      };
      window.__bistro.hallDecor = () => {
        const [, floor, wall] = this.paintKey.split(',') as [string, string, string];
        return { floor, wall, pieces: Object.keys(decorSpots).filter(id => this.props.has(id)) };
      };
      window.__bistro.brokenSign = () => this.brokenSign.visible ? this.brokenSign.text : null;
      window.__bistro.signs = () => {
        const screen = (box: Box) => this.screenBox(box);
        const { board, name } = this.signBoxes!;
        return {
          name: screen(name),
          board: board && screen(board),
          automatic: this.props.has('auto-stop-list') ? screen(bounds(silhouette(this.props.get('auto-stop-list')!))) : null,
          obstacles: Object.fromEntries(['entrance', 'table-1', 'table-7'].map(id => [id, screen(bounds(silhouette(this.station(id))))])),
          lines: this.boardLabels.filter(label => label.visible).map(label => label.text),
          strikes: this.boardStrikes.map(screen),
          lineBoxes: this.boardLabels.filter(label => label.visible).map(label => screen(label.getBounds())),
          boxes: this.containerRows.filter(({ box }) => box.visible).map(({ cell }) => screen(cell)),
        };
      };
      // Each tub as the dish in its picture, then what is written beside it.
      window.__bistro.containers = () => [
        ...this.containerTitle.visible ? [this.containerTitle.text] : [],
        ...this.containerRows.filter(({ box }) => box.visible)
          .map(({ image, label }) => `${this.session.dishName(image.frame.name.replace('food-', ''))}\n${label.text.replace('\n', ' · ')}`),
      ];
      // Screen points are right only once the current transform has been drawn.
      let drawn: unknown;
      this.events.on('render', () => { drawn = this.cameraMotion.current(); });
      window.__bistro.camera = () => ({ ...this.cameraMotion.current(), framing: this.framing, settled: drawn === this.cameraMotion.current() && this.cameraMotion.settled() && this.desiredFraming() === this.framing });
      window.__bistro.setCamera = (zoom, x, y) => { this.cameraMotion.retarget({ zoom: zoom * this.scale.height / worldSize.height, x: x + worldSize.width / 2, y: y + worldSize.height / 2 }, true); this.applyCamera(); };
      window.__bistro.actorCount = this.actors.length;
      window.__bistro.selected = null;
      const cleanupHarness = () => {
        this.events.off('shutdown', cleanupHarness);
        this.events.off('destroy', cleanupHarness);
        if (window.__bistro) { window.__bistro.touch = undefined; window.__bistro.placeName = undefined; window.__bistro.words = undefined; window.__bistro.targetPoint = undefined; window.__bistro.picturePoint = undefined; window.__bistro.targetRect = undefined; window.__bistro.setCamera = undefined; window.__bistro.camera = undefined; window.__bistro.spritePosition = undefined; window.__bistro.spriteFrame = undefined; window.__bistro.spriteClip = undefined; window.__bistro.spriteFlip = undefined; window.__bistro.stress = undefined; window.__bistro.bodyWidth = undefined; window.__bistro.passOutline = undefined; window.__bistro.figureSize = undefined; window.__bistro.staff = undefined; window.__bistro.containers = undefined; window.__bistro.signs = undefined; window.__bistro.ware = undefined; window.__bistro.passLayers = undefined; window.__bistro.food = undefined; window.__bistro.doorSign = undefined; window.__bistro.doorSignRect = undefined; window.__bistro.marks = undefined; window.__bistro.roomSignals = undefined; window.__bistro.rooms = undefined; window.__bistro.textureBytes = undefined; window.__bistro.lane = undefined; window.__bistro.sky = undefined; window.__bistro.laneRests = undefined; window.__bistro.street = undefined; window.__bistro.terrace = undefined; window.__bistro.terraceSign = undefined; window.__bistro.nameSign = undefined; window.__bistro.door = undefined; window.__bistro.hallDecor = undefined; window.__bistro.decorProp = undefined; window.__bistro.brokenSign = undefined; window.__bistro.heroes = undefined; window.__bistro.selected = null; window.__bistro.actorCount = 0; }
      };
      this.events.once('shutdown', cleanupHarness);
      this.events.once('destroy', cleanupHarness);
    }
    this.lookAround();
    this.game.events.emit(SCENE_READY);
  }

  private syncRoom() {
    const layout = this.session.room();
    const closed = this.session.closedTables();
    const terrace = !!layout.terrace && terraceLoaded(this);
    const key = `${layout.entries.map(entry => entry.id).join(',')};${closed.join(',')};${terrace}`;
    if (key !== this.roomKey) {
      this.roomKey = key;
      this.terraceImage.setVisible(terrace);
      if (terrace) setArt(this.terraceImage, closed.length ? 'terrace-closed' : 'terrace');
      this.terraceSign.setVisible(terrace && closed.length > 0);
      for (const target of this.targets) {
        if (target.moving) continue;
        const there = layout.entries.some(entry => entry.id === target.id), chair = this.chairs.get(target.id)?.image;
        for (const image of chair ? [target.image, chair] : [target.image]) {
          image.setVisible(there);
          // A closed table stands as it was, dulled.
          if (closed.includes(target.id)) image.setTint(0x8f9ba6);
          else image.clearTint();
        }
        this.tableNumbers.get(target.id)?.setVisible(there);
      }
      this.cameraSize = '';
    }
    this.worksSign.setVisible(this.session.building());
  }
  /** Repaints the room after a night's choice of colours, or shows the other one after the works. */
  private syncRoomPicture() {
    const colours = this.session.bistro();
    const layout = this.session.room(), room = roomFor(layout);
    this.laneArt?.sync(room === 'room-large', !!layout.terrace);
    const paint = `${room},${colours.floor},${colours.wall}`;
    if (paint !== this.paintKey && roomLoaded(this, room)) {
      showRoom(this, this.roomImage, room, ...shadesOf(colours));
      this.paintKey = paint;
    }
    const repaint = paint !== this.paintKey;
    if (!repaint && (!layout.terrace || terraceLoaded(this))) return;
    if (this.load.isLoading() || performance.now() < this.retryRoomAt) return;
    this.retryRoomAt = performance.now() + ROOM_RETRY;
    if (repaint) {
      // Detach the image before freeing its canvas. The ground shows through while the files arrive.
      this.roomImage.setTexture(BLANK);
      dropPainting(this);
      this.laneArt?.release();
      this.paintKey = '';
      loadRoom(this, room);
    }
    if (layout.terrace) loadTerrace(this);
    this.load.start();
  }
  /** A held loop is asleep: a late picture is drawn by itself, without a step, so that nothing moves. */
  private drawStill() {
    const { loop, renderer, scene } = this.game;
    if (loop.running) return;
    renderer.preRender();
    scene.render(renderer);
    renderer.postRender();
  }
  private desiredFraming(): Framing {
    return __HARNESS__ && runMinutes(location.search) !== null ? 'overview' : this.session.framing();
  }
  /**
   * The HUD in CSS px from the canvas corner. The view keeps clear of the `hard` boxes, and of a `talk` of the
   * heroes unless that would make the room much smaller. It would like to leave free the `soft` ones, where
   * answers and the work panel come up, so that the room stands still when they do.
   * `panels` open and close over the room and never move it.
   */
  private hudBoxes(padding = 3) {
    const origin = this.game.canvas.getBoundingClientRect();
    const boxes = (selector: string) => Array.from(document.querySelectorAll(selector), element => element.getBoundingClientRect())
      .filter(box => box.width && box.height)
      .map(box => ({ left: Math.round(box.left - origin.left) - padding, top: Math.round(box.top - origin.top) - padding, right: Math.round(box.right - origin.left) + padding, bottom: Math.round(box.bottom - origin.top) + padding }));
    const hard = boxes('.hud-info, .hud-buttons button, .hud-bottom button, .hud-actions button, .side-column > :not(details, .tickets), .ticket, .ticket-more, .side-column > details > summary, .fullscreen-note, .dev-panel > button');
    const work = boxes('.task-panel');
    if (work.length) hard.push(...work);
    const strip = document.querySelector('.toasts')?.getBoundingClientRect();
    const line = strip ? [{ left: strip.left - origin.left, top: strip.top - origin.top, right: strip.right - origin.left, bottom: strip.top - origin.top + LINE_HEIGHT }] : [];
    const soft = work.length ? line : [...line, ...boxes('.panel-spot')];
    return { hard, talk: boxes('.toast-story > .story-lines'), soft, panels: boxes('.prep-panel, .ui-panel, .toasts > *, .side-column > details') };
  }
  /**
   * The bistro's name, and every place where a guest sits or pays, taken or not, so that the room stands still
   * while they come and go. The `line` joins a view that has room for it at full size. Never where the heroes are now: a return to a
   * zone has to find each place where it was.
   */
  private guestSpots(): { guests: Box[]; line: Box[] } {
    if (this.framing === 'kitchen') return { guests: [], line: [] };
    const { seats: chairs, queue, desk, deskNext } = this.session.room().guestCells;
    const box = (foot: Cell): Box => {
      const { x, y } = project(foot, view);
      return { left: x - GUEST.w / 2, right: x + GUEST.w / 2, top: y - GUEST.h, bottom: y };
    };
    const standing = ({ x, y }: Cell) => box({ x: x + 0.5, y: y + 0.5 });
    const name = this.signBoxes ? [this.signBoxes.name] : [];
    return { guests: [...name, ...Object.keys(chairs).map(id => box(seats.get(id)!.chair)), ...[desk, ...deskNext].map(standing)], line: queue.map(standing) };
  }
  /** The outlines of everything that stands in the room, for the camera. */
  private outlines() {
    const owned = this.session.equipment();
    return new Map(this.session.room().entries.filter(({ item }) => !item || owned.includes(item)).map(({ id }) => [id, bounds(silhouette(this.station(id)))]));
  }
  /** What a view should also show if it can: the board with the hall, the containers with the kitchen. */
  private extras(): Box[] {
    const { signBoxes, containerBox } = this;
    const hall = this.framing === 'kitchen' || !signBoxes?.board ? [] : [signBoxes.board];
    return this.framing !== 'dining' && containerBox ? [...hall, containerBox] : hall;
  }
  /** The view in CSS px. */
  private fitRoom(): CameraTransform {
    const { width, height } = this.canvasBox();
    const layout = this.session.room(), places = this.outlines(), { guests, line } = this.guestSpots();
    const fit = () => {
      const { hard, talk, soft } = this.hudBoxes(), taken = [...hard, ...talk];
      // Keep the line clear even when the work panel cannot fit at full size.
      for (const boxes of [[...taken, ...soft], [...taken, ...soft.slice(0, 1)]]) for (const people of line.length ? [[...guests, ...line], guests] : [guests]) {
        const room = frameSilhouettes(this.framing, width, height, boxes, layout, places, people, 1);
        if (room) return room;
      }
      return null;
    };
    const target = fit();
    const { hard, talk, soft } = this.hudBoxes(), taken = [...hard, ...talk, ...soft.slice(0, 1)];
    const room = target ?? frameSilhouettes(this.framing, width, height, taken, layout, places, guests, SHRINK_FIRST)
      // Then the tables matter more than the heads of those who sit there.
      ?? frameSilhouettes(this.framing, width, height, taken, layout, places, [], 0)
      ?? frameSilhouettes(this.framing, width, height, hard, layout, places, guests);
    // The extras join the view when nothing more that is tapped gets covered and the room stays nearly as
    // large: the overview, which is for looking around, may shrink more than a zone view.
    const extras = this.extras();
    this.extrasShown = [];
    if (!extras.length) return room;
    const all = [...guests, ...extras], least = this.framing === 'overview' ? 0.6 : 0.93;
    const wider = frameSilhouettes(this.framing, width, height, taken, layout, places, all, 0.6);
    if (!wider || wider.zoom < room.zoom * least
      || hiddenArea(wider, this.framing, width, height, taken, layout, places, all) > hiddenArea(room, this.framing, width, height, taken, layout, places, guests) + 0.01) return room;
    this.extrasShown = extras;
    return wider;
  }
  private canvasBox() {
    const { width, height } = this.game.canvas.getBoundingClientRect();
    return { width: width || this.scale.width, height: height || this.scale.height };
  }
  private aimCamera(snap: boolean, again: boolean) {
    const { width, height } = this.canvasBox();
    const next = this.fitRoom();
    // A new word on a button or another order moves the room only when it would be covered.
    // A sign that has changed or just gone up is framed as at a fresh start.
    const extras = JSON.stringify(this.extras()), same = extras === this.extrasAimed;
    this.extrasAimed = extras;
    const kept = this.fitted, { hard, talk, soft } = this.hudBoxes();
    const shown = [...this.guestSpots().guests, ...this.extrasShown];
    const hidden = (view: CameraTransform, boxes: Box[]) => hiddenArea(view, this.framing, width, height, boxes, this.session.room(), this.outlines(), shown);
    // Nor may the old view give up the place of the work panel that the new one leaves free, or the panel would move it.
    if (again && same && kept && kept.zoom === next.zoom && hidden(kept, [...hard, ...talk, ...soft.slice(0, 1)]) <= hidden(next, [...hard, ...talk, ...soft.slice(0, 1)]) + 0.01 && hidden(kept, soft.slice(1)) <= hidden(next, soft.slice(1)) + 0.01) return;
    this.fitted = next;
    this.cameraMotion.retarget({ ...next, zoom: next.zoom * this.scale.height / height }, snap);
  }
  /** Changes whenever the room may have to be framed anew for the same view. */
  private viewKey() {
    const { width, height } = this.canvasBox();
    const { hard, talk, soft, panels } = this.hudBoxes();
    this.hud = [...hard, ...talk];
    this.panels = panels;
    return JSON.stringify([this.scale.width, this.scale.height, width, height, hard, talk, soft, this.signBoxes?.name, this.extras()]);
  }
  private applyCamera() {
    const { x, y, zoom } = this.cameraMotion.current();
    this.cameras.main.setZoom(zoom).centerOn(x, y);
    const w = this.scale.width / zoom / 2, h = this.scale.height / zoom / 2;
    this.laneArt?.cover({ left: x - w, right: x + w, top: y - h, bottom: y + h });
    this.cameraCssRatio = this.canvasBox().height / this.scale.height;
  }
  private updateCamera(delta: number, resize = false) {
    const framing = this.desiredFraming();
    const moved = framing !== this.framing || resize || this.cameraSize === '';
    if (moved || this.viewKey() !== this.cameraSize) {
      this.framing = framing;
      if (this.freeCamera && (resize || this.cameraSize === '')) {
        const { width, height } = this.canvasBox();
        const current = this.cameraMotion.current();
        const next = resizeFreeView({ ...current, zoom: current.zoom * this.cameraCssRatio }, width, height, this.session.room(), this.outlines());
        this.cameraMotion.retarget({ ...next, zoom: next.zoom * this.scale.height / height }, true);
      } else if (!this.freeCamera) {
        this.aimCamera(resize || graphics.reducedMotion() || this.session.paused(), !moved);
      }
      // The fit may have moved what the key reads.
      this.cameraSize = this.viewKey();
    }
    this.cameraMotion.step(delta);
    this.applyCamera();
  }
  /** Bold words in the room, centred on their place. */
  private words(value: string) {
    return this.add.text(0, 0, value, { fontFamily: 'sans-serif', fontSize: `${WORDS_FONT}px`, fontStyle: 'bold', color: '#fbf8ee' }).setOrigin(0.5);
  }
  /** CSS px on the screen for one unit of the world. */
  private onScreen() {
    return this.cameras.main.zoom * (this.game.canvas.getBoundingClientRect().height || this.scale.height) / this.scale.height;
  }
  /** The faces, and whatever is held, cooked or lies on the pass. */
  private keepClear(): [string, Box][] {
    const figures = [
      ...this.actors.map(({ id, image }) => [id, image] as const),
      ...[...this.guests, ...this.staff].map(([id, { image }]) => [id, image] as const),
    ];
    const faces = figures.flatMap(([id, image]): [string, Box][] => {
      const { foot, chin, crown } = artPlace(image.frame.name)!.frame;
      if (!chin || !crown || !image.visible) return [];
      const x = image.x + (chin[0] - foot[0]) * image.scaleX * (image.flipX ? -1 : 1);
      const top = image.y + (crown[1] - foot[1]) * image.scaleY, bottom = image.y + (chin[1] - foot[1]) * image.scaleY;
      const half = (bottom - top) * 0.45;
      return [[`face-${id}`, { left: x - half, right: x + half, top, bottom }]];
    });
    const people = new Set<string>(figures.map(([id]) => id));
    const held = [...this.props].filter(([key, image]) => people.has(key) || /^(return|load|work|pour|pan|pass)-/.test(key) || artPlace(image.frame.name)?.sheet === 'food')
      .map(([key, image]): [string, Box] => [`held-${key}`, bounds(silhouette(image))]);
    // A label over a hero's body obscures who can act, even when their face is clear.
    const heroes = this.actors.filter(({ image }) => image.visible)
      .map(({ id, image }): [string, Box] => [`figure-${id}`, bounds(silhouette(image))]);
    return [...faces, ...heroes, ...held];
  }
  /**
   * Finds room for a mark that would hang at `box`: there if nothing is, else where it was moved to last, else
   * the nearest free place, else there all the same. Returns the move, and keeps later marks off it.
   */
  private settle(key: string, box: Box, within?: Box, avoid: readonly Box[] = []) {
    const taken = avoid.length ? [...this.taken, ...avoid] : this.taken;
    const at = ({ dx, dy }: typeof HOME) => ({ left: box.left + dx, right: box.right + dx, top: box.top + dy, bottom: box.bottom + dy });
    const free = (shift: typeof HOME) => {
      const moved = at(shift);
      return (!within || (moved.left >= within.left && moved.right <= within.right && moved.top >= within.top && moved.bottom <= within.bottom))
        && !taken.some(other => overlap(moved, other) > 0.01);
    };
    let shift = [HOME, this.shifts.get(key)].find(candidate => candidate && free(candidate)) ?? null;
    for (const reach of REACHES) shift ??= freeShift(box, taken, reach, within);
    // Rather half off the screen with its owner than on a face.
    if (within) shift ??= freeShift(box, taken, REACHES[0]!);
    shift ??= HOME;
    this.shifts.set(key, shift);
    this.taken.push(at(shift));
    this.placed.push([key, at(shift)]);
    return shift;
  }
  /** Settles a picture that would hang at (x, y), with what goes with it. */
  private hang(key: string, x: number, y: number, [image, ...others]: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[], avoid: readonly Box[] = []) {
    image!.setPosition(x, y);
    const { dx, dy } = this.settle(key, image instanceof Phaser.GameObjects.Image ? bounds(silhouette(image)) : image!.getBounds(), undefined, avoid);
    for (const object of [image!, ...others]) object.setPosition(x + dx, y + dy);
  }
  /** Lays out everything over the room, from what matters most to what can best be moved. */
  private layMarks() {
    const onScreen = this.onScreen();
    const figures = [...this.actors, ...this.guests.values(), ...this.staff.values()]
      .filter(({ image }) => image.visible).map(({ image }) => bounds(silhouette(image)));
    for (const [id, number] of this.tableNumbers) {
      const table = this.station(id), seat = seats.get(id)!;
      number.setScale(Math.max(NUMBER_SIZE, NUMBER_SIZE / onScreen) / WORDS_FONT)
        .setPosition(table.x + (seat.left ? 1 : -1) * TABLE_NUMBER.x, table.y + TABLE_NUMBER.y);
      // Keep the number on its table when someone passes in front of it.
      const reach = { side: 40, up: 25, down: 25 };
      const shift = freeShift(number.getBounds(), figures, reach, bounds(silhouette(table)))
        ?? freeShift(number.getBounds(), figures, reach);
      if (shift) number.setPosition(number.x + shift.dx, number.y + shift.dy);
    }
    const marks = this.session.roomMarks();
    this.placed = [];
    // The dish that goes next is marked where it lies.
    this.pick.setVisible(!!marks.pass);
    if (marks.pass) {
      const shelf = this.station('pass'), { x, y } = passSpot(shelf, marks.pass.place);
      this.pick.setPosition(x, y).setDepth(this.passPickDepth(marks.pass.place) + 0.01);
      this.placed.push(['pick', bounds(silhouette(this.pick))]);
    }
    const signs = [...this.tableNumbers.values(), this.nameSign, this.worksSign]
      .filter(text => text.visible).map(text => text.getBounds() as Box);
    this.taken = [...this.keepClear().map(([, box]) => box), ...this.placed.map(([, box]) => box), ...signs, ...this.panels.map(box => this.worldBox(box)),
      ...[this.signBoxes?.name, this.signBoxes?.board, this.containerBox].flatMap(box => box ?? [])];
    if (this.fullSign.visible) {
      // Guests read this at the entrance, regardless of whether a menu board is owned.
      const entrance = this.station('entrance');
      const sign = this.fullSign.setOrigin(0.5, 1).setPosition(entrance.x, entrance.y - STATION.h - 4);
      const { width, height } = this.canvasBox();
      // A refused guest turns on the lane; the notice must also leave table 1 visible.
      const walkers = [...this.onLane.values()].filter(image => image.visible).map(image => bounds(silhouette(image)));
      if (overlap(this.screenBox(sign.getBounds()), { left: 0, top: 0, right: width, bottom: height })) this.keepOnScreen(sign, [...this.taken, ...walkers, bounds(silhouette(this.station('table-1')))]);
      this.taken.push(sign.getBounds());
    }
    if (this.terraceSign.visible) {
      // Start at the rail on every draw. A camera move can put the sign under a control or over a table.
      const sign = this.terraceSign.setPosition(CLOSED_SIGN.x, CLOSED_SIGN.y).setScale(Math.max(1, 12 / (13 * onScreen)));
      const { width, height } = this.canvasBox();
      const deck = this.screenBox(this.terraceImage.getBounds());
      if (overlap(deck, { left: 0, top: 0, right: width, bottom: height })) {
        const avoid = ['entrance', 'table-7', 'table-8'].map(id => bounds(silhouette(this.station(id))));
        this.keepOnScreen(sign, [...this.taken, ...avoid]);
        this.taken.push(sign.getBounds());
      }
    }
    this.layBars();
    this.layHint();
    this.layHeat(marks.pans);
    this.layProgress();
    this.layBroken();
    this.layBubbles();
    this.layTags(marks);
    const keys = new Set(this.placed.map(([key]) => key));
    for (const key of this.shifts.keys()) if (!keys.has(key)) this.shifts.delete(key);
    this.syncPlaceName();
  }
  /** The bars of patience. The lowest on the screen keeps its place over its head; others are stacked. */
  private layBars() {
    for (const { id, image, head, barred, patience: { track, fill } } of [...this.guests.values()].sort((a, b) => b.image.y - a.image.y)) {
      if (barred !== null) this.hang(`patience-${id}`, image.x, image.y - head - barred, [track, fill]);
    }
  }
  private layBubbles() {
    const hud = this.seesHall() ? this.hud.map(panel => this.worldBox(panel)) : [];
    for (const { id, image, head, barred, bubble } of this.guests.values()) {
      if (bubble.visible) this.hang(`bubble-${id}`, image.x, image.y - head - (barred === null ? BARE_BUBBLE : BUBBLE), [bubble], hud);
    }
  }
  /** The arrow over the station the hint is about. */
  private layHint() {
    const id = this.session.hintTarget();
    const target = id && this.targets.find(item => item.id === id);
    this.hintArrow.setVisible(!!target);
    if (!target) return;
    const { left, right, top } = this.bounds(target);
    this.hang('hint', (left + right) / 2, top - 7, [this.hintArrow]);
  }
  /** The board stands next to the stoves, and what hangs over them would hide the work on it. */
  private besideStoves() {
    return [bounds(silhouette(this.station('cutting-board')))];
  }
  /** The stage sign of each stove, with the seconds left in its disc. */
  private layHeat(pans: ReturnType<Session['roomMarks']>['pans']) {
    for (const [slot, sign] of this.heat) {
      const stage = this.session.stoveStage(slot), text = this.heatTimes.get(slot)!;
      const counts = stage === 'heating' || stage === 'soon';
      sign.setVisible(!!stage);
      text.setVisible(counts);
      if (!stage) continue;
      const stove = this.station(slot);
      setArt(sign, `heat-${stage}`);
      if (counts) text.setText(`${pans.find(pan => pan.slot === slot)!.seconds}с`).setColor(stage === 'soon' ? '#fbf8ee' : '#172126');
      this.hang(`heat-${slot}`, stove.x, stove.y - STATION.h - 14, [sign, text], this.besideStoves());
    }
  }
  private layProgress() {
    // A pan has its own sign, and a worker's way to the pass takes no work.
    const busy = [...this.session.heroes(), ...this.session.workers()].flatMap(({ task }) => task?.stage === 'working' && findOperation(task.operationId) ? [task] : []);
    while (this.progress.length < busy.length) this.progress.push(this.addBar('progress-track', 'progress-fill', 100001));
    this.progress.forEach(({ track, fill }, i) => {
      const task = busy[i];
      track.setVisible(!!task);
      fill.setVisible(!!task);
      if (!task) return;
      const station = this.station(task.targetId);
      setFill(fill, 'progress-fill', task.progress / workOf(task.operationId, this.session.equipment(), 'portions' in task ? task.portions : 1));
      this.hang(`progress-${i}`, station.x, station.y - STATION.h - 9, [track, fill]);
    });
  }
  private layBroken() {
    const broken = this.session.broken();
    const panel = document.querySelector<HTMLElement>('.repair-panel');
    if (panel && broken) {
      // Stay on the side with more space even if the camera is still travelling.
      const { left, right } = this.screenBox(bounds(silhouette(this.station(broken.targetId))));
      const side = left > this.canvasBox().width - right ? 'left' : 'right';
      if (panel.dataset.side !== side) panel.dataset.side = side;
    }
    this.brokenSign.setVisible(!!broken);
    if (!broken) return;
    const { x, y } = this.station(broken.targetId);
    this.brokenSign.setText(broken.out ? '⚠ Зламано' : '⚠ Барахлить');
    this.hang('broken', x, y + (broken.targetId in wareSpots ? 15 : -14), [this.brokenSign]);
  }
  /** For a moment, the name of the place the active hero has reached. */
  private syncPlaceName() {
    const onScreen = this.onScreen();
    const place = this.session.placeName();
    this.placeName.setVisible(!!place);
    if (!place) return;
    this.namedPlace = place.targetId;
    const entry = wholeRoom.entries.find(({ id }) => id === place.targetId)!, target = this.targets.find(({ id }) => id === entry.id)!;
    if (this.placeName.text !== entry.name) this.placeName.setText(entry.name);
    this.placeName.setScale(NAME_SIZE / WORDS_FONT / onScreen).setAlpha(graphics.reducedMotion() ? 1 : place.strength);
    const { left, right, top } = this.bounds(target);
    this.placeName.setPosition((left + right) / 2, top - 4 - this.placeName.displayHeight / 2);
    this.keepOnScreen(this.placeName, this.taken);
  }
  /** Move a label the shortest way off the HUD and its neighbours, in CSS pixels. */
  private keepOnScreen(label: Phaser.GameObjects.Text, taken: Box[]) {
    const { width, height } = this.canvasBox();
    const blocked = [...this.hud, ...this.panels, ...taken.map(box => this.screenBox(box))];
    const { dx, dy } = clearShift(this.screenBox(label.getBounds()), width, height, blocked);
    const scale = this.onScreen();
    label.setPosition(label.x + dx / scale, label.y + dy / scale);
  }
  /** The work of a task as it looks, while it is worked on. */
  private taskShown(task: Work | null | undefined, food: Load | undefined) {
    return task?.stage === 'working' ? { operationId: taskWork(task.operationId, food ?? null), targetId: task.targetId } : null;
  }
  /** Shows what a person is doing. The food in their hands follows the picture (`syncKitchen`). */
  private pose(image: Phaser.GameObjects.Image, person: string, { step, task, cell, cue, carrying, loaded, returning, ahead = 0, ...state }: {
    step: ReturnType<Session['heroes']>[number]['step']; cell?: Cell; carrying?: Load; loaded?: boolean; seat?: SeatPose | null;
    /** A guest with their own ware for the rack. */
    returning?: boolean;
    /** Ticks ahead of the clock, so that a full room does not move as one. */
    ahead?: number;
    task?: Work | null;
    /** Work that ended at once, played from its first frame in place of the task's. */
    cue?: Cue | null;
  }) {
    if (person.startsWith('standing-')) {
      // Only the stress scene takes a look away from somebody who stays.
      if (!image.frame.name.startsWith('standing-')) setArt(image, person);
      const { frame, flip } = fallbackPose(person, state.seat, step, { frame: image.frame.name, flip: image.flipX });
      if (image.frame.name !== frame) image.setFrame(frame);
      image.setFlipX(flip);
      return;
    }
    if (image.frame.name.startsWith('standing-')) setArt(image, person);
    const { x, y, zoom } = this.cameraMotion.current();
    const halfWidth = this.scale.width / (2 * zoom), halfHeight = this.scale.height / (2 * zoom);
    if (Math.abs(image.x - x) > halfWidth + FIGURE.w / 2 ||
        image.y < y - halfHeight - 5 || image.y > y + halfHeight + FIGURE.h) return;
    const previous = { frame: image.frame.name, flip: image.flipX };
    const doing = cue ?? this.taskShown(task, carrying);
    const station = doing && wholeRoom.entries.find(({ id }) => id === doing.targetId);
    // Taking products lasts one clip, which goes with the work from its first touch.
    const tick = cue ? cue.age : doing?.operationId === 'gather' ? task!.progress : this.session.snapshot().tick + ahead;
    const { frame, flip } = playClip(person, tick, {
      ...state, carrying: !!carrying || returning, loaded, step, work: doing && cell ? { operationId: doing.operationId, left: station ? facesLeft(cell, station) : previous.flip } : null,
      reduced: graphics.reducedMotion(), previous,
    });
    if (frame !== previous.frame) image.setFrame(frame);
    image.setFlipX(flip);
  }
  /** Release departed sprites before their pictures become eligible for eviction. */
  private syncPeople() {
    const guests = this.session.guests(), workers = this.session.workers();
    const approaching = this.session.approaching();
    const outgoing = this.session.outgoing();
    const lanePeople = [...approaching.map((person, ahead) => ({ ...person, ahead, away: false })), ...outgoing.map(person => ({ ...person, ahead: 0, away: true }))];
    const look = ({ id, type }: Pick<typeof guests[number], 'id' | 'type'>) => lookOf(type, id);
    const heroes = this.session.heroes();
    const feet = this.passing.feet([...heroes, ...workers, ...guests], this.session.walkTime());
    const moved = this.syncGuests(guests, feet);
    const laneMoved = this.syncLane(lanePeople.map(person => ({ ...person, picture: this.people.picture(look(person)) })));
    const staffMoved = this.syncStaff(workers, feet);
    // Posed before the sheets are asked for, so that nobody holds one that is dropped.
    const stageMoved = this.stressed && this.syncStress();
    const staged = this.staged.filter(figure => figure.live);
    this.people.sync(
      [...workers.map(({ id }) => findWorker(id)!.frame), ...staged.filter(figure => figure.staff).map(({ person }) => person)],
      [...guests.map(look), ...lanePeople.map(look), ...staged.filter(figure => !figure.staff).map(({ person }) => person)],
      this.session.arrivals().map(look));
    return { moved: moved || laneMoved || staffMoved || stageMoved, feet };
  }
  /** Walks the figures of the lane, who sort with the room by their feet. Returns whether depths may have changed. */
  private syncLane(people: { id: string; picture: string; share: number; ahead: number; away: boolean }[]) {
    let moved = false;
    for (const [id, image] of this.onLane) {
      if (people.some(person => person.id === id)) continue;
      image.destroy();
      this.onLane.delete(id);
      this.feet.delete(laneKey(id));
      moved = true;
    }
    const terrace = !!this.session.room().terrace, still = graphics.reducedMotion();
    for (const { id, picture, share, ahead, away } of people) {
      const { foot, step, halted } = guestApproach(still ? 1 : share, terrace, ahead), p = project(foot, view);
      if (away) { step.dx *= -1; step.dy *= -1; }
      let image = this.onLane.get(id);
      if (!image) this.onLane.set(id, image = addArt(this, p.x, p.y, picture));
      const previous = this.feet.get(laneKey(id));
      if (previous?.x !== foot.x || previous.y !== foot.y) {
        this.feet.set(laneKey(id), foot);
        image.setPosition(p.x, p.y);
        moved = true;
      }
      this.pose(image, picture, { step: !still && (away || !halted) ? step : null });
    }
    return moved;
  }
  /** Plays the stress scene's cast through the same poses as the game's people. Returns whether depths may have changed. */
  private syncStress() {
    let moved = false;
    this.staged = stressCast(this.session.walkTime());
    for (const { id, person, live, foot, step, seat, work, left, carrying, load, returning } of this.staged) {
      const image = this.actors.find(actor => actor.id === id)!.image;
      const previous = this.feet.get(id)!;
      if (previous.x !== foot.x || previous.y !== foot.y) {
        const p = project(foot, view);
        this.feet.set(id, foot);
        image.setPosition(p.x, p.y);
        moved = true;
      }
      // A cell far to one side or the other of the stove turns their work that way.
      this.pose(image, live ? this.people.picture(person) : standing(person), {
        step, seat, carrying, loaded: load.length > 0, returning: !!returning,
        cell: left ? { x: 99, y: 0 } : { x: 0, y: 99 }, cue: work && { ...work, targetId: 'stove' },
      });
    }
    return moved;
  }
  /** Makes, moves and destroys guest sprites to match the state. Returns whether depths may have changed. */
  private syncGuests(guests: ReturnType<Session['guests']>, feet: Map<string, Cell>) {
    let moved = false;
    for (const [id, sprite] of this.guests) {
      if (guests.some(guest => guest.id === id)) continue;
      sprite.image.destroy();
      for (const part of [sprite.bubble, sprite.patience.track, sprite.patience.fill]) part.destroy();
      this.guests.delete(id);
      this.seated.delete(id);
      this.feet.delete(id);
    }
    for (const guest of guests) {
      const look = this.people.picture(lookOf(guest.type, guest.id));
      let sprite = this.guests.get(guest.id);
      const seat = (guest.tableId ? seats.get(guest.tableId) : sprite?.seat) ?? null;
      const sits = !!cast[look]?.includes('sit') || look.startsWith('standing-');
      const base = guestFoot(guest, seat, seat && (sits ? seat.chair : seat.stand));
      const offset = feet.get(guest.id)!;
      const foot = { x: base.x + (offset.x - guest.foot.x), y: base.y + (offset.y - guest.foot.y) };
      const p = project(foot, view);
      if (!sprite) {
        sprite = { id: guest.id, seat, head: 0, barred: null, image: addArt(this, p.x, p.y, look), bubble: addArt(this, p.x, p.y, 'bubble-order').setDepth(99998), patience: this.addBar('patience-track', 'patience-good', PATIENCE_DEPTH) };
        this.guests.set(guest.id, sprite);
      }
      // Once off the cell beside the table, they walk as the core has it.
      sprite.seat = guest.tableId || (seat && guest.cell.x === seat.cell.x && guest.cell.y === seat.cell.y) ? seat : null;
      const previous = this.feet.get(guest.id);
      if (previous?.x !== foot.x || previous.y !== foot.y) {
        this.feet.set(guest.id, foot);
        sprite.image.setPosition(p.x, p.y);
        moved = true;
      }
      const clip = seatClip(guest);
      const table = clip && sits ? guest.tableId : null;
      if (table !== (this.seated.get(guest.id) ?? null)) {
        if (table) this.seated.set(guest.id, table);
        else this.seated.delete(guest.id);
        moved = true;
      }
      this.pose(sprite.image, look, { step: guest.step, returning: !!guest.returning, seat: clip && seat && { clip, left: seat.left }, ahead: 5 * Number(guest.id.split('-')[1]) });
      // The height of the pose, not of each frame, or the marks would bob with every step.
      sprite.head = headroom(clip && sits ? look.startsWith('standing-') ? look.replace('-front', '-sit-front') : `${look}-sit-front-01` : look);
      sprite.barred = this.showPatience(sprite.patience, guest.phase === 'leaving' ? null : guest.patience, !SEATED.has(guest.phase));
      setArt(sprite.bubble, guest.smiling ? 'bubble-smile' : 'bubble-order').setVisible(guest.smiling || guest.phase === 'ordering');
    }
    return moved;
  }
  /** Makes, moves and destroys the sprites of the staff. Returns whether depths may have changed. */
  private syncStaff(workers: ReturnType<Session['workers']>, feet: Map<string, Cell>) {
    let moved = false;
    for (const [id, sprite] of this.staff) {
      if (workers.some(worker => worker.id === id)) continue;
      sprite.image.destroy();
      this.staff.delete(id);
      this.feet.delete(id);
      this.atWork.delete(id);
      moved = true;
    }
    for (const { id, task, carrying, load, foot, step, cell, cue } of workers) {
      const drawn = feet.get(id) ?? foot;
      const p = project(drawn, view);
      const person = this.people.picture(findWorker(id)!.frame);
      let sprite = this.staff.get(id);
      if (!sprite) {
        sprite = { id, image: addArt(this, p.x, p.y, person) };
        this.staff.set(id, sprite);
      }
      const previous = this.feet.get(id);
      if (previous?.x !== drawn.x || previous.y !== drawn.y) {
        this.feet.set(id, drawn);
        sprite.image.setPosition(p.x, p.y);
        moved = true;
      }
      this.pose(sprite.image, person, { step, cell, task, cue, carrying, loaded: load.length > 0 });
      const doing = cue ?? this.taskShown(task, carrying);
      const at = doing && workClip(person, doing.operationId) ? doing.targetId : undefined;
      if (at !== this.atWork.get(id)) {
        if (at) this.atWork.set(id, at);
        else this.atWork.delete(id);
        moved = true;
      }
    }
    return moved;
  }
  private station(id: string) {
    return this.targets.find(target => target.id === id)!.image;
  }
  /** The containers and their contents above the shelf. */
  private addContainers() {
    const style = { fontFamily: 'sans-serif', fontSize: '12px', fontStyle: 'bold', color: tagColors.plain, resolution: 2 };
    this.containerHead = addPanel(this, 'tag-plain', 0.65);
    this.containerTitle = this.add.text(0, 0, '', style).setOrigin(0.5).setDepth(0.7);
    // `syncContainers` puts each where it belongs.
    this.containerRows = Array.from({ length: PREP_PLACES }, () => ({
      panel: addPanel(this, 'tag-plain', 0.75),
      box: addArt(this, 0, 0, 'container').setDepth(0.8),
      image: setFood(this.add.image(0, 0, BLANK), foodFrame('salad'), FOOD.box).setDepth(0.81),
      label: this.add.text(0, 0, '', style).setOrigin(0, 0.5).setDepth(0.81),
      cell: { left: 0, top: 0, right: 0, bottom: 0 },
    }));
  }
  /**
   * Each prep is an open tub with the picture of its food and the portions left, so no colour is needed
   * to tell them apart. A mark and a word say which goes tonight.
   */
  private syncContainers() {
    const preps = this.session.containers();
    this.containerTitle.setVisible(preps !== null).setText(preps?.length ? 'Контейнери' : 'Контейнери порожні');
    const lines = this.containerRows.map((row, i) => {
      const prep = preps?.[i];
      row.box.setVisible(!!prep);
      row.image.setVisible(!!prep);
      row.label.setVisible(!!prep);
      if (prep) {
        row.image.setFrame(foodFrame(prep.dishId));
        row.label.setText(`×${prep.portions}${prep.last ? '\n⚠ сьогодні' : ''}`);
      } else row.panel(null);
      return prep ? row : null;
    }).filter(line => line !== null);
    // Two columns, so that six preps stay low.
    const columns = lines.length > 1 ? 2 : 1;
    const wide = 47 + Math.max(0, ...lines.map(({ label }) => label.width));
    const head = this.containerTitle.width + 10, width = Math.max(head, lines.length ? wide * columns + 3 * (columns - 1) : 0);
    // They go up before the stations do.
    const shelf = project(startLayout.entries.find(({ id }) => id === 'shelf')!.position, view);
    const right = shelf.x + CONTAINERS.x, left = right - width;
    const top = shelf.y + CONTAINERS.y - Math.ceil(lines.length / columns) * CONTAINER_ROW - CONTAINER_TITLE;
    this.containerBox = lines.length ? { left, right, top, bottom: shelf.y + CONTAINERS.y } : undefined;
    if (preps === null) this.containerHead(null);
    else this.containerHead({ left: left + (width - head) / 2, top, width: head, height: CONTAINER_TITLE - 1 });
    this.containerTitle.setPosition(left + width / 2, top + CONTAINER_TITLE / 2);
    lines.forEach((row, i) => {
      const x = left + (i % columns) * (wide + 3), y = top + CONTAINER_TITLE + Math.floor(i / columns) * CONTAINER_ROW;
      row.cell = { left: x, top: y, right: x + wide, bottom: y + CONTAINER_ROW - 2 };
      row.panel({ left: x, top: y, width: wide, height: CONTAINER_ROW - 2 });
      row.box.setPosition(x + 20, y + CONTAINER_ROW / 2 + 3);
      row.image.setPosition(x + 20, y + CONTAINER_ROW / 2 - 2);
      row.label.setPosition(x + 39, y + CONTAINER_ROW / 2 - 1);
    });
  }
  /** Draws the food and ware in hands, on the pass, the rack and the drainer, what lies on the tables, the work at stations and the equipment. */
  private syncKitchen() {
    /** Without a `size` a picture is as large as it was drawn. */
    const wanted = new Map<string, { x: number; y: number; frame: string; depth: number; size?: number; flip?: boolean }>();
    const inHand = (image: Phaser.GameObjects.Image) => {
      const { hand, foot } = artPlace(image.frame.name)!.frame;
      const dx = hand ? (hand[0] - foot[0]) * image.scaleX : 18;
      const dy = hand ? (hand[1] - foot[1]) * image.scaleY : -22;
      // Just over its holder, and so under whatever stands in front of them.
      return { x: image.x + (image.flipX ? -dx : dx), y: image.y + dy, depth: image.depth + 0.1 };
    };
    for (const { id, returning } of [...this.session.guests(), ...this.staged]) {
      const image = this.guests.get(id)?.image ?? this.actors.find(actor => actor.id === id)?.image;
      if (returning && image) wanted.set(`return-${id}`, { ...inHand(image), frame: `dirty-${returning}`, size: RETURNED_SIZE });
    }
    const wares = this.session.wares();
    // Each food has one picture: in the hands, or on the station where it is worked on.
    for (const { id, task, carrying, load } of [...this.session.heroes(), ...this.session.workers(), ...this.staged]) {
      const image = this.actors.find(actor => actor.id === id)?.image ?? this.staff.get(id)?.image;
      const working = task?.stage === 'working' ? task : null;
      const laid = !!carrying && !!working && LAID.has(working.operationId);
      if (carrying && image && !laid) wanted.set(id, { ...inHand(image), frame: foodFrame(carrying.dishId, carrying.stepsDone), size: inIron(carrying.dishId, carrying.stepsDone) ? FOOD.iron : FOOD.held });
      // With the tub in both hands or on the hip it lies the other way than in its picture, or as that when they turn.
      if (load.length && image) wanted.set(`load-${id}`, { ...inHand(image), frame: tubFrame(load), size: TUB_SIZE, flip: image.frame.name.includes('-haul-') && !image.flipX });
      if (image && wares.held?.id === id) wanted.set(`stack-${id}`, { ...inHand(image), frame: stackFrame('clean', wares.held.kind, 1)!, size: SLOT_SIZE });
      // Only the fridge has a door: the dry shelf and the tea corner share the work of taking.
      if (working?.operationId === 'take' && working.targetId === 'fridge') {
        const { x, y, depth } = this.station('fridge'), at = { x: x + FLOOR_MIDDLE.x, y: y + FLOOR_MIDDLE.y };
        const moving = !graphics.reducedMotion(), visible = this.inSight(this.props.get('fridge-door'));
        const frame = moving && !visible ? this.props.get('fridge-door')?.frame.name ?? 'fridge-door-1'
          : fridgeDoorFrame(working.progress / findOperation('take')!.work, moving);
        // Over the books beside it, under whoever stands before it.
        wanted.set('fridge-door', { ...at, frame, depth: depth + 0.2 });
      }
      if (!working || (!laid && working.operationId !== 'wash')) continue;
      const station = this.station(working.targetId), key = `work-${id}`;
      // For whoever has no clip for the work yet, the work itself moves as it advances.
      const beat = this.atWork.has(id) || graphics.reducedMotion() ? 0 : Math.floor(working.progress / 12) % 2;
      if (laid) {
        // A dish is shown as this work will leave it: chopped, assembled, mixed or on its plate. What is
        // poured is no larger than in the hands a moment later, or the vessel over it would look like a toy.
        const atCounter = working.targetId === 'counter', pour = pourFrame(carrying.dishId, carrying.stepsDone);
        const at = atCounter ? COUNTER_FOOD : BOARD_FOOD;
        wanted.set(key, { x: station.x + at.x, y: station.y + at.y - beat * 4, frame: foodFrame(carrying.dishId, carrying.stepsDone + 1), depth: station.depth + 0.7, size: pour ? FOOD.held : atCounter ? FOOD.counter : FOOD.work });
        if (pour && image && this.atWork.get(id) === working.targetId) wanted.set(`pour-${id}`, { ...inHand(image), frame: pour, flip: image.flipX });
      } else {
        if (wares.washing) {
          wanted.set(key, { x: station.x + BASIN.x, y: station.y + BASIN.y - beat * 2, frame: `work-wash-${wares.washing}`, depth: station.depth + 0.2 });
          const visible = this.inSight(this.props.get('sink-water'));
          const frame = !visible && !graphics.reducedMotion() ? this.props.get('sink-water')?.frame.name ?? 'sink-water-0'
            : sinkWaterFrame(working.progress, !graphics.reducedMotion());
          wanted.set('sink-water', { x: station.x + BASIN.x, y: station.y + BASIN.y - 10, frame, depth: station.depth + 0.25 });
        }
      }
    }
    // Under whoever leans over the stove.
    for (const { slot, dishId, stepsDone, tick } of this.session.roomMarks().pans) {
      const stove = this.station(slot);
      const key = `burner-${slot}`, visible = this.inSight(this.props.get(key));
      const frame = graphics.reducedMotion() ? 'burner-heat-0' : !visible ? this.props.get(key)?.frame.name ?? 'burner-heat-0' : `burner-heat-${Math.floor(tick / 6) % 2}`;
      wanted.set(key, { x: stove.x + PAN.x, y: stove.y + PAN.y, frame, depth: stove.depth + 0.71 });
      wanted.set(`pan-${slot}`, { x: stove.x + PAN.x, y: stove.y + PAN.y, frame: panFrame(dishId, stepsDone, this.session.stoveStage(slot)!), depth: stove.depth + 0.7, size: FOOD.iron });
    }
    for (const [id, spot] of Object.entries(wareSpots)) {
      const station = this.station(id);
      wareKinds.forEach(kind => {
        const frame = stackFrame(spot.state, kind, wares[kind][spot.state]);
        // At the counter the plates stand before the cups, at the sink behind them.
        const front = (kind === 'plate') === (id === 'counter');
        if (frame) wanted.set(`${spot.state}-${kind}`, { x: station.x + spot[kind].x, y: station.y + spot[kind].y, frame, depth: station.depth + (front ? 0.4 : 0.3) });
      });
    }
    for (const [id, { state, from, x, y }] of Object.entries(slotted)) {
      const station = this.station(id);
      for (const kind of wareKinds) SLOTS[kind].slice(0, wares[kind][from]).forEach((slot, i) => {
        wanted.set(`${id}-${kind}-${i}`, { x: station.x + x + slot.x, y: station.y + y + slot.y, frame: stackFrame(state, kind, 1)!,
          // Over the station and its fitting, a nearer place over a farther one.
          depth: station.depth + 0.4 + slot.y / 100, size: SLOT_SIZE });
      });
    }
    // One in Lev's hands, on a burner or set aside is not in the tea corner.
    const teaCorner = this.station('tea-corner');
    KETTLES.slice(0, this.session.kettles()).forEach(({ x, y }, i) => {
      wanted.set(`kettle-${i}`, { x: teaCorner.x + FLOOR_MIDDLE.x + x, y: teaCorner.y + FLOOR_MIDDLE.y + y, frame: 'kettle', depth: teaCorner.depth + 0.4 + i / 100 });
    });
    const { aside } = this.session.roomMarks();
    if (aside) {
      const shelf = this.station('shelf');
      wanted.set('aside', { x: shelf.x + SHELF_FOOD.x, y: shelf.y + SHELF_FOOD.y, frame: foodFrame(aside.dishId, aside.stepsDone), depth: shelf.depth + 0.18, size: FOOD.box + 0.1 });
    }
    const pass = this.station('pass');
    const picked = this.session.roomMarks().pass?.place;
    this.session.passFood().forEach((dishId, place) => {
      wanted.set(`pass-${place}`, { ...passSpot(pass, place), frame: foodFrame(dishId), depth: place === picked ? this.passPickDepth(place) : pass.depth + 0.7 - place / 10, size: FOOD.passed });
    });
    for (const { id, dirty, eating } of this.session.tables()) {
      const table = this.station(id);
      if (dirty) wanted.set(`dirty-${id}`, { x: table.x + TABLE_TOP.x, y: table.y + TABLE_TOP.y, frame: `dirty-${dirty}`, depth: table.depth + 0.5 });
      if (eating) wanted.set(`meal-${id}`, { x: table.x, y: table.y - 46, frame: foodFrame(eating), depth: table.depth + 0.5, size: FOOD.lying });
    }
    const owned = this.session.equipment();
    for (const { id, item } of startLayout.entries) if (item) this.station(id).setVisible(owned.includes(item));
    for (const [id, { x, wall }] of Object.entries(decorSpots)) {
      if (!owned.includes(id)) continue;
      // A wall piece has its height in its picture, above the foot of the wall.
      const foot = project({ x, y: wall ? 0 : DECOR_ROW }, view);
      // Above the floor and below everybody, so it never hides a hero or a guest; the wall's behind the floor's.
      wanted.set(id, { x: foot.x, y: foot.y, frame: id, depth: wall ? 0.3 : 0.5 });
    }
    // Books sit on separate kitchen shelves, independently of each other.
    const fridge = this.station('fridge');
    for (const [item, dx] of [['italian-book', -22], ['breakfast-book', 0]] as const) {
      if (owned.includes(item)) wanted.set(item, { x: fridge.x + dx, y: fridge.y - 60, frame: item, depth: fridge.depth + 0.1 });
    }
    if (owned.includes('auto-stop-list')) {
      wanted.set('auto-stop-list', { x: BOARD.x + boardShift(this.session.board().menu.length) - 17, y: BOARD.y + 36 - boardRise(this.session.board().menu.length), frame: 'auto-stop-list', depth: SIGN_DEPTH + 0.1 });
    }
    if (owned.includes('e-queue')) {
      const desk = this.station('cash-desk');
      wanted.set('e-queue', { x: desk.x + 8, y: desk.y - 42, frame: 'e-queue', depth: desk.depth + 0.2 });
    }
    // A couple shares a bench, which takes the chair's place while they sit.
    const benched = new Set(this.session.guests().filter(guest => guest.type === 'couple' && atTable(guest.phase)).map(guest => guest.tableId));
    const [chair, bench] = owned.includes('comfy-chairs') ? ['comfy-chairs', 'comfy-bench'] : ['chair', 'bench'];
    for (const [table, { image }] of this.chairs) setArt(image, benched.has(table) ? bench! : chair!);
    if (owned.includes('dishwasher')) {
      const drainer = this.station('drainer');
      const state = this.session.dishwasherState();
      const frame = state === 'empty' ? 'dishwasher' : `dishwasher-${state}`;
      wanted.set('dishwasher', { x: drainer.x + FLOOR_MIDDLE.x, y: drainer.y + FLOOR_MIDDLE.y, frame, depth: drainer.depth + 0.1 });
    }
    // Over its station or machine, and under the ware, the dish and the washing up there.
    for (const [id, fitting] of Object.entries(this.session.fitted())) {
      const machine = id === 'dishwasher';
      const station = this.station(machine ? 'drainer' : id);
      if (!station.visible) continue;
      wanted.set(`fitting-${id}`, { x: station.x + FLOOR_MIDDLE.x, y: station.y + FLOOR_MIDDLE.y, frame: fitting, depth: station.depth + 0.15 });
    }
    if (owned.includes('pro-knife')) {
      // On the right of the top: the food of the work hides the middle and a fitted blade swings on the left.
      const board = this.station('cutting-board');
      wanted.set('pro-knife', { x: board.x + 13, y: board.y - 35, frame: 'pro-knife', depth: board.depth + 0.6 });
    }
    for (const [key, prop] of this.props) {
      if (wanted.has(key)) continue;
      prop.destroy();
      this.props.delete(key);
    }
    for (const [key, { x, y, frame, depth, size, flip = false }] of wanted) {
      let prop = this.props.get(key);
      if (!prop) this.props.set(key, prop = this.add.image(x, y, BLANK));
      if (size && artPlace(frame)?.sheet === 'food') setFood(prop, frame, size);
      else setArt(prop, frame).setScale((size ?? 1) / SCALE);
      prop.setPosition(x, y).setDepth(depth).setFlipX(flip);
    }
    this.syncContainers();
  }
  /** Keep the selected dish and its frame visible when a person stands in front of the pass. */
  private passPickDepth(place: number) {
    const pass = this.station('pass'), point = passSpot(pass, place);
    const box = { left: point.x - 18, right: point.x + 18, top: point.y - 14, bottom: point.y + 14 };
    const people = [...this.actors, ...this.staff.values(), ...this.guests.values()];
    return Math.max(pass.depth + 0.9, ...people.filter(({ image }) => overlap(box, bounds(silhouette(image))) > 0).map(({ image }) => image.depth + 0.1));
  }
  private addBar(track: string, fill: string, depth: number): Bar {
    return { track: addArt(this, 0, 0, track).setDepth(depth), fill: setFill(this.add.image(0, 0, BLANK), fill, 1).setDepth(depth + 1) };
  }
  private addTag() {
    const tag: Tag = {
      key: '', box: { left: 0, top: 0, right: 0, bottom: 0 },
      panel: addPanel(this, 'tag-plain', 99995),
      image: setFood(this.add.image(0, 0, BLANK), foodFrame('tea'), FOOD.tag).setOrigin(0, 0.5).setDepth(99996).setVisible(false),
      text: this.add.text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '13px', fontStyle: 'bold', resolution: 2 }).setOrigin(0, 0.5).setDepth(99996).setVisible(false),
    };
    this.tags.push(tag);
    return tag;
  }
  /** A tag in a box: its text, then the dish. It hangs with its middle at `x`, or starts there. */
  private tag(key: string, x: number, y: number, value: string, dishId: string | null, kind: keyof typeof tagColors = 'plain', from: 'middle' | 'left' = 'middle') {
    const tag = this.tags[this.usedTags++] ?? this.addTag();
    tag.key = key;
    const { image, text, panel } = tag, color = tagColors[kind];
    if (text.style.color !== color) text.setColor(color);
    if (text.text !== value) text.setText(value);
    const words = value ? text.width : 0, picture = dishId ? 36 * FOOD.tag : 0;
    const width = words + picture + (words && picture ? 2 : 0) + 10;
    const height = value.includes('\n') ? text.height + 4 : 20;
    const home = from === 'left' ? x : x - width / 2;
    const box = { left: home, top: y - height / 2, right: home + width, bottom: y + height / 2 };
    // What tells of a guest or is for Mira stays on the screen and clear of the HUD, unless the view is elsewhere.
    const read = key === 'pass' || (/^(guest|door|table)-/.test(key) && this.seesHall());
    const { width: wide, height: high } = this.canvasBox();
    const screen = this.worldBox({ left: 2, top: 2, right: wide - 2, bottom: high - 2 });
    const source = key === 'station-fridge' || key === 'station-tea-corner';
    const avoid = read || source ? this.hud.map(panel => this.worldBox(panel)) : key.startsWith('pan-') ? this.besideStoves() : [];
    const subject = source && this.sourceModel(key.slice('station-'.length));
    if (subject) avoid.push(bounds(silhouette(subject)));
    const { dx, dy } = this.settle(key, box, overlap(box, screen) > 0 ? screen : undefined, avoid);
    const left = box.left + dx, top = box.top + dy;
    // If the camera puts the kettle behind the HUD, do not detach its tag and float it across the room.
    if (key === 'station-tea-corner' && (Math.hypot(dx, dy) * this.onScreen() > 80 || this.hud.some(panel => overlap(this.screenBox({ left, top, right: left + width, bottom: top + height }), panel) > 1))) {
      this.taken.pop();
      this.placed.pop();
      this.usedTags--;
      panel(null);
      text.setVisible(false);
      image.setVisible(false);
      return;
    }
    y += dy;
    tag.box = { left, top, right: left + width, bottom: top + height };
    panel({ left, top, width, height }, `tag-${kind}`);
    text.setPosition(left + 5, y).setVisible(true);
    image.setVisible(!!dishId);
    if (dishId) image.setFrame(foodFrame(dishId)).setPosition(left + width - picture - 5, y);
  }
  /** Whether the hall is what is being looked at: its own view, the overview, or wherever a finger has taken it. */
  private seesHall() {
    return this.framing !== 'kitchen' || this.freeCamera;
  }
  /** What the tag of a source is about: the fridge, or the kettle on the tea corner while one stands there. */
  private sourceModel(id: string) {
    return (id === 'tea-corner' ? this.props.get('kettle-0') : undefined) ?? this.station(id);
  }
  /**
   * The top of all a source tag must clear: the model, the clean stacks that stand beside the tea corner and have
   * to stay countable, and the arrow of a hint about this place.
   */
  private sourceTop(id: string, model: Box) {
    const stacks = id === 'tea-corner' ? wareKinds.flatMap(kind => this.props.get(`clean-${kind}`) ?? []) : [];
    const arrow = this.session.hintTarget() === id && this.hintArrow.visible ? [this.hintArrow] : [];
    return Math.min(model.top, ...[...stacks, ...arrow].map(image => bounds(silhouette(image)).top));
  }
  /** The order of work as the room shows it, with hints on or off. */
  private layTags({ stations, pans, pass, served, aside }: ReturnType<Session['roomMarks']>) {
    const previous = this.usedTags;
    this.usedTags = 0;
    const { over, door } = this.session.departures();
    for (const guest of this.session.guests()) {
      const sprite = this.guests.get(guest.id);
      const p = sprite?.image ?? project(guest.foot, view), up = (sprite?.head ?? FIGURE.h) + (sprite?.patience.track.visible ? GUEST_TAG : BARE_TAG);
      const gone = over.find(({ guestId }) => guestId === guest.id);
      // Where Mira can take what she holds, the arrow joins the order over the guest's head.
      if (served && guest.tableId && guest.phase === 'waiting-food' && served.tableIds.includes(guest.tableId)) this.tag(`table-${guest.tableId}`, p.x, p.y - up, '▼', served.dishId);
      else if (gone) this.tag(`guest-${guest.id}`, p.x, p.y - up, gone.text, null, gone.paid ? 'paid' : 'lost');
      // One coin for the till: over whoever pays next, not over those waiting behind them.
      else if (guest.atTill || guest.wantsToPay) this.tag(`guest-${guest.id}`, p.x - 28, p.y - up, '● ₴', null);
      else if (guest.dishId) this.tag(`guest-${guest.id}`, p.x, p.y - up, '', guest.dishId);
    }
    if (pass?.tableIds.length) {
      const shelf = this.station('pass'), numbers = pass.tableIds.map(id => id.split('-')[1]!);
      const lines = Array.from({ length: Math.ceil(numbers.length / PICKUP_PER_LINE) }, (_, i) => numbers.slice(i * PICKUP_PER_LINE, (i + 1) * PICKUP_PER_LINE).join(', '));
      this.tag('pass', shelf.x + PICKUP.x, shelf.y + PICKUP.y, ['→ стіл', ...lines].join('\n'), null, 'plain', 'left');
    }
    const entrance = this.station('entrance');
    door.forEach(({ paid, text, count }, place) => {
      // The permanent door notice already explains this refusal.
      if (this.fullSign.visible && text === '✕ Повна посадка') return;
      this.tag(`door-${place}`, entrance.x, entrance.y - STATION.h - 40 - place * 24, count > 1 ? `${text} ×${count}` : text, null, paid ? 'paid' : 'lost');
    });
    // The load on the shelf is named with its ticket, under it.
    if (aside) {
      const shelf = this.station('shelf');
      this.tag('aside', shelf.x + SHELF_TAG.x, shelf.y + SHELF_TAG.y, aside.number === null ? 'Відкладено' : `Відкладено №${aside.number}`, null);
    }
    const payment = this.session.payment();
    if (payment !== null) {
      const desk = this.station('cash-desk');
      this.tag('payment', desk.x, desk.y - STATION.h - 25, `+${payment / 100} ₴`, null);
    }
    // The food itself is in the pan, so its tag has only the ticket's number.
    for (const { slot, number } of pans) {
      const stove = this.station(slot);
      if (number !== null) this.tag(`pan-${slot}`, stove.x + tagSpots[slot]!.x, stove.y - PAN_TAG, String(number), null);
    }
    for (const { stationId, kind, dishId, number } of stations) {
      // Where his load can go needs no picture: the load is in his hands.
      if (kind === 'put') continue;
      // What he would only lift is the pan's own tag.
      if (kind === 'take' && pans.some(({ slot }) => slot === stationId)) continue;
      // The shelf names its own load, and it is no step of any dish.
      if (stationId === 'shelf') continue;
      // At the counter the tag would cover him at the very work it names.
      if (stationId === 'counter' && this.atWork.get('hero-1') === stationId) continue;
      const station = this.station(stationId), spot = tagSpots[stationId];
      // Without a spot of its own the tag stands right over its model, never on the floor before it.
      const model = spot ? null : bounds(silhouette(this.sourceModel(stationId)));
      const x = model ? (model.left + model.right) / 2 : station.x + spot!.x;
      const y = model ? this.sourceTop(stationId, model) - 12 : station.y + spot!.y;
      this.tag(`station-${stationId}`, x, y, number === null ? '' : String(number), dishId);
    }
    for (let i = this.usedTags; i < previous; i++) {
      const { image, text, panel } = this.tags[i]!;
      panel(null);
      image.setVisible(false);
      text.setVisible(false);
    }
  }
  /** The bistro's name and, once a board is bought, the menu with its prices. */
  private syncBoard() {
    const { name } = this.session.bistro();
    if (this.nameSign.text !== name) this.nameSign.setText(name);
    const board = this.session.board();
    const shift = boardShift(board.menu.length), rise = boardRise(board.menu.length);
    const columns = board.menu.length > 7 ? 2 : 1;
    const rows = Math.max(1, Math.ceil(board.menu.length / columns));
    this.boardLabels.forEach((label, i) => {
      const id = board.menu[i];
      const line = board.owned && id ? `${this.session.dishName(id)} · ${board.prices[id]! / 100} ₴` : '';
      if (label.text !== line) label.setText(line);
      label.setVisible(!!line);
    });
    const columnWidths = Array.from({ length: columns }, (_, col) => Math.max(0,
      ...this.boardLabels.slice(col * rows, (col + 1) * rows).map(label => label.visible ? label.width : 0)));
    // Keep the complete menu in the same wall space as a seven-line board.
    const scale = columns === 1 ? 1 : Math.min(1, 7 / rows, 180 / columnWidths.reduce((a, b) => a + b, 0));
    const width = Math.max(90, columnWidths.reduce((a, b) => a + b, 0) * scale + 2 * SIGN_EDGE + (columns - 1) * SIGN_EDGE);
    this.boardLabels.forEach((label, i) => {
      const col = Math.floor(i / rows);
      label.setScale(scale).setPosition(BOARD.x + shift + SIGN_EDGE + (col ? columnWidths[0]! * scale + SIGN_EDGE : 0),
        BOARD.y - rise + 9 + (i % rows) * BOARD_LINE * scale);
    });
    // A long unbroken name stays on one line and cannot grow down over menu prices.
    this.nameSign.setScale(Math.min(1, 200 / this.nameSign.width));
    const plate = { width: Math.max(90, this.nameSign.displayWidth + 2 * SIGN_EDGE), height: Math.max(2 * SIGN_EDGE + 8, this.nameSign.displayHeight + 14) };
    const left = NAME_AT.x - plate.width / 2;
    const top = Math.min(NAME_AT.y, BOARD.y - rise - plate.height - 2);
    this.namePanel({ left, top, ...plate });
    this.nameSign.setPosition(left + plate.width / 2, top + plate.height / 2);
    const height = 18 + BOARD_LINE * (board.menu.length ? rows : 0) * scale;
    this.boardPanel(board.owned ? { left: BOARD.x + shift, top: BOARD.y - rise, width, height } : null);
    this.boardInk.clear().lineStyle(2, 0xff7768);
    this.boardStrikes = [];
    if (board.owned) board.menu.forEach((id, i) => {
      const label = this.boardLabels[i]!, y = label.y + label.displayHeight / 2;
      if (board.stopList.includes(id)) {
        // Leave the price readable even when the dish cannot be ordered.
        const right = label.x + label.context.measureText(this.session.dishName(id)).width * scale;
        this.boardInk.lineBetween(label.x - 1, y, right, y);
        this.boardStrikes.push({ left: label.x - 1, top: y - 1, right, bottom: y + 1 });
      }
    });
    this.signBoxes = {
      name: { left, top, right: left + plate.width, bottom: top + plate.height },
      // The availability display hangs beside the board.
      board: board.owned ? { left: this.session.equipment().includes('auto-stop-list') ? AUTO_BOARD.left + shift : BOARD.x + shift, top: BOARD.y - rise, right: BOARD.x + shift + width, bottom: Math.max(BOARD.y - rise + height, this.session.equipment().includes('auto-stop-list') ? AUTO_BOARD.bottom - rise : BOARD.y - rise) } : null,
    };
  }
  /** Draws the bar of a guest, `null` for one who is on the way out. Returns how far over the head it goes, or null if it is hidden. */
  private showPatience({ track, fill }: Bar, share: number | null, queued: boolean) {
    const mark = share === null ? null : patienceMark(share, queued);
    track.setVisible(!!mark);
    fill.setVisible(!!mark);
    if (!mark) return null;
    setArt(track, mark.track).setScale(mark.size / SCALE);
    setFill(fill, mark.fill, share!).setScale(mark.size / SCALE);
    return mark.above;
  }
  private sortDepth() {
    const lane = Array.from(this.onLane, ([id, image]) => ({ id: laneKey(id), image }));
    const objects = [...new Set([...this.targets, ...this.actors]), ...this.chairs.values(), ...this.guests.values(), ...this.staff.values(), ...lane];
    // The foot of a table or station is its near corner. A figure standing there is in front of it.
    const furniture = new Set(wholeRoom.entries.map(entry => entry.id));
    const key = (id: string) => depthKey(this.feet.get(id)!, furniture.has(id) ? `0-${id}` : id);
    objects.sort((a, b) => compareDepth(key(a.id), key(b.id)));
    objects.forEach((object, index) => object.image.setDepth(index + 1));
    for (const [id, station] of this.atWork) {
      (this.actors.find(actor => actor.id === id)?.image ?? this.staff.get(id)?.image)?.setDepth(this.station(station).depth + AT_WORK);
    }
    // Whoever stands on the open side of a piece is over it, those nearer the camera over those behind.
    for (const { id, image } of [...this.actors, ...this.staff.values(), ...this.guests.values()]) {
      if (this.seated.has(id)) continue;
      const foot = this.feet.get(id)!;
      for (const entry of wholeRoom.entries) {
        if (entry.id !== ENTRANCE_ID && standsBefore(foot, entry)) image.setDepth(Math.max(image.depth, this.station(entry.id).depth + AT_WORK + (foot.x + foot.y) / 10_000));
      }
    }
    // The leaf swings out in front of its frame.
    this.doorLeaf.setDepth(this.station(ENTRANCE_ID).depth + 0.2);
    // Over the dish and the chair, under whoever stands before the table.
    for (const [id, number] of this.tableNumbers) number.setDepth(this.station(id).depth + 0.6);
    for (const [id, table] of this.seated) this.guests.get(id)?.image.setDepth(this.station(table).depth + AT_TABLE);
  }
  /** The box round what is drawn of a target: its frames keep to the model and leave the neighbours alone. */
  private bounds(target: Pick<Target, 'image'>) {
    const box = bounds(silhouette(target.image));
    return { ...box, height: box.bottom - box.top };
  }
  /** What a tap can land on. The hero in front has no tap area; a seated guest stands for their table. */
  private tapImages() {
    const active = this.session.activeHero();
    const shapes = this.targets.filter(t => t.image.visible && t.id !== active).map(({ id, image }) => ({ id, image }));
    for (const [guest, id] of this.seated) {
      const image = this.guests.get(guest)?.image;
      if (image) shapes.push({ id, image });
    }
    return shapes;
  }
  /** The same as drawn, in CSS px. */
  private tapShapes() {
    return this.tapImages().map(({ id, image }) => ({ id, depth: image.depth, points: silhouette(image).map(p => this.screenPoint(p.x, p.y)) }));
  }
  /** Freeze the drawn frame for a sweep of taps. Try another standing cell without advancing the shift. */
  private touchView(cell?: Cell) {
    const lev = this.actors[0].image;
    const foot = this.feet.get('hero-1')!;
    const stand = (at: Cell) => {
      const p = project(at, view);
      lev.setPosition(p.x, p.y);
      this.feet.set('hero-1', at);
      this.sortDepth();
    };
    if (cell) stand(cell);
    const shapes = this.tapShapes();
    const screen = this.game.canvas.getBoundingClientRect();
    const pick = picker(shapes.map(shape => ({ ...shape, id: placeOf(shape.id) })), screen);
    if (cell) stand(foot);
    return { pick, rawPick: picker(shapes, screen), hud: this.coveredBoxes(), places: shapes.map(({ id, points }) => ({ id, box: bounds(points) })) };
  }
  /** All that lies over the room now, without a margin. */
  private coveredBoxes() {
    const { hard, talk, panels } = this.hudBoxes(0);
    return [...hard, ...talk, ...panels];
  }
  /** Which place a tap at a point of the screen means, with the shared ones as one. */
  private placePicker() {
    return picker(this.tapShapes().map(shape => ({ ...shape, id: placeOf(shape.id) })), this.game.canvas.getBoundingClientRect());
  }
  /** The side of the largest square on the screen where a tap means this place, up to `OVERVIEW_TAP`. */
  private ownedSquare(id: string) {
    const place = placeOf(id), pick = this.placePicker(), hud = this.coveredBoxes();
    const parts = this.tapShapes().filter(shape => placeOf(shape.id) === place).flatMap(({ points }) => points), { left, right, top, bottom } = bounds(parts);
    return ownSquare((x, y) => pick(x, y) === place && !hud.some(box => x >= box.left && x < box.right && y >= box.top && y < box.bottom),
      { left: left - 8, right: right + 8, top: top - 8, bottom: bottom + 8 }, OVERVIEW_TAP);
  }
  /** The frontmost silhouette under the finger, else the nearest within 8 CSS px (TR §3.3). */
  private hit(x: number, y: number) {
    const point = this.screenPoint(x, y);
    const id = picker(this.tapShapes(), this.game.canvas.getBoundingClientRect())(point.x, point.y);
    return this.targets.find(t => t.id === id);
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
  /** The box of the world under a box of the screen. */
  private worldBox({ left, top, right, bottom }: Box): Box {
    const origin = this.screenPoint(0, 0), scale = this.onScreen();
    return { left: (left - origin.x) / scale, top: (top - origin.y) / scale, right: (right - origin.x) / scale, bottom: (bottom - origin.y) / scale };
  }
  private screenBox({ left, top, right, bottom }: Box): Box {
    const from = this.screenPoint(left, top), to = this.screenPoint(right, bottom);
    return { left: from.x, top: from.y, right: to.x, bottom: to.y };
  }
  update(_time: number, delta: number) {
    this.syncRoom();
    this.syncRoomPicture();
    this.syncBoard();
    this.updateCamera(delta);
    this.fullSign.setVisible(this.session.seatingStopped());
    // Paused, nobody moves, but what hangs over them is still laid out.
    if (!this.session.paused()) this.syncRoomLife();
    this.layMarks();
    this.syncSky();
    this.syncStreet();
    this.lookAround();
  }
  /** Tells the session which stoves and guests the player does not see now, for the notices about them. */
  private lookAround() {
    const { width, height } = this.canvasBox();
    const { x, y, zoom } = this.cameraMotion.current();
    const camera = { x, y, zoom: zoom * this.cameraCssRatio };
    const models = [
      ...STOVE_SLOTS.map(slot => [slot as string, this.station(slot), [this.heat.get(slot)!]] as const),
      ...[...this.guests].map(([id, { image, bubble, patience }]) => [id, image, [bubble, patience.track]] as const),
    ];
    this.session.sight(models.filter(([, image, signs]) => {
      // With what tells its state: the stage of a pan, a guest's bubble and patience.
      const boxes: Box[] = [bounds(silhouette(image)), ...signs.filter(sign => sign.visible).map(sign => sign.getBounds())];
      const whole = {
        left: Math.min(...boxes.map(box => box.left)), right: Math.max(...boxes.map(box => box.right)),
        top: Math.min(...boxes.map(box => box.top)), bottom: Math.max(...boxes.map(box => box.bottom)),
      };
      return !inSight(whole, camera, width, height, this.hud);
    }).map(([id]) => id));
  }
  /** The hour and the day's weather, over the lane. */
  private syncSky() {
    this.laneArt?.light(lightOf(this.session.sky()));
  }
  /**
   * Moves what lives on the lane, by the game's time. Paused it stands as it was, unless it has only now `arrived`;
   * with reduced motion it is a still picture.
   */
  private syncStreet(arrived = false) {
    const paused = this.session.paused(), calm = graphics.reducedMotion();
    if (!this.laneArt?.street().length || paused && !arrived) return;
    const { left, right, top, bottom } = this.cameras.main.worldView, near = NEAR_TAP / this.onScreen();
    const places = this.tapImages().map(({ image }) => ({ points: silhouette(image), near }));
    const covered = [...places, ...this.taken.map(box => ({ points: corners(box), near: 0 }))];
    if (paused || calm) this.laneArt.still(covered, calm);
    else this.laneArt.move(this.session.walkTime(), { left, right, top, bottom }, covered);
  }
  /** Whether any of what this picture shows is on the screen. One that is not there yet counts as seen. */
  private inSight(image: Phaser.GameObjects.Image | undefined) {
    return !image || overlap(bounds(silhouette(image)), this.cameras.main.worldView) > 0;
  }
  /** Moves the people to where the state has them, with all they hold and work on. */
  private syncRoomLife() {
    const heroes = this.session.heroes();
    const people = this.syncPeople();
    let moved = people.moved;
    for (const actor of this.actors) {
      const hero = heroes.find(item => item.id === actor.id);
      // The stress scene has moved its own.
      if (!hero && this.stressed) continue;
      const { x, y } = people.feet.get(actor.id) ?? { x: actor.baseX, y: actor.baseY };
      const p = project({ x, y }, view);
      const previous = this.feet.get(actor.id)!;
      if (previous.x !== x || previous.y !== y) {
        this.feet.set(actor.id, { x, y });
        actor.image.setPosition(p.x, p.y);
        moved = true;
      }
      if (!hero) continue;
      const { step, cell, task, carrying, cue } = hero;
      this.pose(actor.image, heroRoles[hero.id].frame, { step, cell, task, cue, carrying, loaded: hero.load.length > 0 });
      // Whoever plays their work leans over the station, so it is drawn behind them until they stop.
      const doing = cue ?? this.taskShown(task, carrying);
      const at = doing?.targetId && workClip(heroRoles[hero.id].frame, doing.operationId) ? doing.targetId : undefined;
      if (at === this.atWork.get(hero.id)) continue;
      if (at) this.atWork.set(hero.id, at);
      else this.atWork.delete(hero.id);
      moved = true;
    }
    if (moved) this.sortDepth();
    this.syncKitchen();
    this.syncDoor();
    this.syncDoorway();
  }
  /** The door opens for whoever comes or goes, not for who walks past on the way to a table. Off screen it stays as it was, and paused nothing calls this. */
  private syncDoor() {
    const moving = !graphics.reducedMotion(), leaf = this.doorLeaf;
    const away = [
      ...this.session.guests().filter(({ comesIn, phase }) => comesIn || phase === 'leaving').map(({ id }) => this.feet.get(id)!),
      ...Array.from(this.onLane.keys(), id => this.feet.get(laneKey(id))!),
    ].map(foot => Math.hypot(foot.x - DOOR.x, foot.y - DOOR.y));
    if (moving && !this.inSight(leaf)) return;
    // With reduced motion nobody walks up to it: it stands open while anybody is on the lane.
    const frame = doorFrame(!moving && this.onLane.size ? 0 : Math.min(...away) - DOOR_AHEAD, moving);
    if (leaf.frame.name !== frame) setArt(leaf, frame);
  }
  /**
   * The table by the door and whoever sits there are in front of the way in. While somebody on the lane is
   * behind them they thin out, so that the guest is seen to go through.
   */
  private syncDoorway() {
    const table = this.targets.find(({ id }) => id === DOOR_TABLE);
    if (!table) return;
    const inFront = [table.image, this.chairs.get(DOOR_TABLE)!.image,
      ...Array.from(this.seated, ([guest, at]) => at === DOOR_TABLE ? this.guests.get(guest)?.image : undefined).flatMap(image => image ?? [])];
    const walkers = Array.from(this.onLane.values(), image => ({ depth: image.depth, box: bounds(silhouette(image)) }));
    const hides = walkers.some(({ depth, box }) => inFront.some(image => image.visible && image.depth > depth && overlap(box, bounds(silhouette(image))) > 0));
    for (const image of inFront) image.setAlpha(hides ? SEEN_THROUGH : 1);
  }
}
