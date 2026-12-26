import gsap from "gsap";
import { Group, Mesh, type BufferGeometry, type MeshPhysicalMaterial, type Object3D } from "three";
import type { NameTile } from "../name-tiles";
import { elementFace, factFace, printed, type Print } from "./faces";
import { NAME_LOOKS } from "./looks";
import { TALL, THICK } from "./slab";
import { Spring } from "./spring";
import { stand, type Box, type Pose, type View } from "./view";

const QUARTER = Math.PI / 2, FULL = Math.PI * 2;
/** Narrower than this, a turned tile comes nearer until its fact can be read. */
const READABLE = 168;

type Spot = { x: number; y: number };
type Tile = {
  button: HTMLElement; box: Box; face: MeshPhysicalMaterial;
  /** Stands or falls on its back edge. */ foot: Group;
  /** Leans on the middle of its underside. */ body: Group;
  mesh: Mesh;
  /** Where it stands on the first screen and how large, in the table's measure. */ stood: Spot & { scale: number; near: number; aside: number };
  goal: number; hop: number;
  turn: Spring; nod: Spring; sway: Spring; near: Spring;
};

const clamp = gsap.utils.clamp(0, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = gsap.utils.interpolate as (a: number, b: number, t: number) => number;

/** The six tiles of the name. They stand on the first screen, and fall over to become the front row of the week. */
export class Names {
  readonly tiles: Tile[];
  /** The tile someone is turning by hand, and how far. */
  private held?: { tile: Tile; from: number; start: number; moved: number };
  /** Which way round the next turn goes. */
  private way: 1 | -1 = 1;
  private readonly watch: MutationObserver;

  constructor(names: NameTile[], buttons: HTMLElement[], shape: BufferGeometry, print: Print, private readonly table: Object3D, private readonly wide: number, private readonly onTurn: (tile: Tile) => void) {
    this.tiles = names.map((name, i) => {
      const face = printed(print, NAME_LOOKS[i % NAME_LOOKS.length], elementFace(name), factFace(name));
      const [foot, body, mesh] = [new Group(), new Group(), new Mesh(shape, face)];
      mesh.castShadow = mesh.receiveShadow = true;
      body.add(mesh);
      foot.add(body);
      table.add(foot);
      const turned = buttons[i].getAttribute("aria-pressed") === "true" ? Math.PI : 0;
      return {
        button: buttons[i], box: { x: 0, y: 0, width: 0, height: 0 }, face, foot, body, mesh, stood: { x: 0, y: 0, scale: 1, near: 1, aside: 0 }, goal: turned, hop: 0,
        turn: new Spring(turned, 90, 14), nod: new Spring(0, 120, 12), sway: new Spring(0, 120, 12), near: new Spring(0, 140, 18),
      };
    });
    // The buttons say which tile is turned, for the mouse, the keyboard and a screen reader alike.
    this.watch = new MutationObserver((changes) => { for (const { target } of changes) { const tile = this.tiles.find(({ button }) => button === target); if (tile) this.turnOver(tile); } });
    for (const button of buttons) this.watch.observe(button, { attributeFilter: ["aria-pressed"] });
  }

  /** Finds the place on the floor for each tile, so that it covers its button. */
  measure(view: View, boxes: Box[], floor: number, table: Pose) {
    this.tiles.forEach((tile, i) => {
      const { x, z, width } = stand(view, boxes[i], floor);
      const scale = width / table.scale;
      const near = Math.min(Math.max(READABLE / boxes[i].width, 1), 1.75);
      const spare = (boxes[i].width * near) / 2 + 12, middle = boxes[i].x + boxes[i].width / 2;
      tile.box = boxes[i];
      tile.stood = { x: (x - table.x) / table.scale, y: (table.z - z) / table.scale + THICK * scale, scale, near, aside: (Math.min(Math.max(middle, spare), view.width - spare) - middle) / table.scale };
    });
  }

  turnOver(tile: Tile, halves = 1) {
    tile.goal += this.way * halves * Math.PI;
    this.way = 1;
    gsap.fromTo(tile, { hop: 0 }, { hop: 0.34, duration: 0.25, ease: "power2.out", yoyo: true, repeat: 1 });
    this.onTurn(tile);
  }

  /** The tile whose button is under a place of the page. */
  at({ x, y }: Spot): Tile | undefined {
    return this.tiles.find(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height);
  }

  hold(at: Spot) {
    const tile = this.at(at);
    if (!tile) return;
    this.way = at.x < tile.box.x + tile.box.width / 2 ? -1 : 1;
    this.held = { tile, from: tile.turn.value, start: at.x, moved: 0 };
  }

  drag({ x }: Spot) { if (this.held) this.held.moved = (x - this.held.start) / this.held.tile.box.width; }

  /** Lets go of the tile. True when it was turned by hand, so that the click that follows isn't one. */
  release(): boolean {
    const held = this.held;
    this.held = undefined;
    if (!held || Math.abs(held.moved) < 0.06) return false;
    if (Math.abs(held.moved) > 0.3) { this.way = held.moved < 0 ? -1 : 1; held.tile.button.click(); }
    return true;
  }

  /** Moves everything on by some seconds. `fall` is how far the page was scrolled, 0 to 1. True while something moves. */
  step(seconds: number, fall: number, pointer: Spot | undefined, frontRow: number): boolean {
    let moving = false;
    this.tiles.forEach((tile, i) => {
      const { box, stood, face, foot, body, mesh, turn, nod, sway, near } = tile;
      const fallen = smooth(clamp((fall - 0.02 - i * 0.03) / 0.26));
      // A whole turn more or less looks the same, so at rest it is forgotten.
      if (!turn.speed && Math.abs(tile.goal) >= FULL) turn.value = tile.goal %= FULL;
      const [dx, dy] = pointer ? [(pointer.x - box.x - box.width / 2) / box.width, (pointer.y - box.y - box.height / 2) / box.height] : [0, 0];
      const close = pointer ? Math.exp(-(dx * dx + dy * dy) * 0.18) : 0;
      if (this.held?.tile === tile) { turn.value = this.held.from + this.held.moved * Math.PI; turn.speed = 0; moving = true; } else moving = turn.step(tile.goal, seconds) || moving;
      // They all turn to look at the pointer, the nearest ones most.
      moving = sway.step(pointer ? Math.atan(dx * 0.8) * 0.1 + Math.atan(dx * 1.6) * 0.3 * close : 0, seconds) || moving;
      moving = nod.step(pointer ? Math.atan(dy) * 0.14 * close : 0, seconds) || moving;
      const turned = Math.round(tile.goal / Math.PI) % 2 !== 0;
      moving = near.step(turned && stood.near > 1 ? 1 : 0, seconds) || moving || gsap.isTweening(tile);

      const up = 1 - fallen;
      const scale = mix(this.wide, stood.scale * mix(1, stood.near, near.value), up);
      const [height, depth] = [TALL * scale, THICK * scale];
      foot.position.set(mix(i - 3, stood.x + stood.aside * near.value, up), mix(frontRow - (TALL * this.wide) / 2, stood.y, up) - near.value * up * 0.5, 0);
      foot.rotation.x = up * QUARTER;
      body.position.set(0, 0, depth / 2);
      body.rotation.x = nod.value * up;
      mesh.position.y = height / 2 + tile.hop * scale;
      // On its way down it turns round once, and lands with its symbol up.
      mesh.rotation.y = (turn.value + sway.value) * up + FULL * fallen;
      mesh.scale.setScalar(scale);
      // The depth of a letter and how far light gets through the glass are lengths, so they grow with the tile.
      face.bumpScale = scale * this.table.scale.x * 0.012;
      face.attenuationDistance = scale * this.table.scale.x * 0.45;
    });
    return moving;
  }

  dispose() { this.watch.disconnect(); }
}
