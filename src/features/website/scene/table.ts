import gsap from "gsap";
import { InstancedMesh, Matrix4, Mesh, Object3D, Plane, Ray, Vector3, type BufferGeometry, type MeshPhysicalMaterial, type Raycaster } from "three";
import { WEEKDAYS } from "@/lib/dates";
import type { Week, WeekSlot } from "../week-table";
import { hourName, hours } from "../words";
import { lessonFace, printed, type Print } from "./faces";
import { QUIET, subjectLook } from "./looks";
import { TALL, THICK } from "./slab";
import { Spring } from "./spring";
import type { View } from "./view";

/** A tile is a little narrower than its column, and the gap above it is as wide as the gap beside it. */
export const WIDE = 0.905;
export const PITCH = WIDE * TALL + 1 - WIDE;
/** How thick a tile is that lies low, against one that stands up. */
const LOW = 0.2, HIGH = 1.2;
const QUARTER = Math.PI / 2;

type Lesson = { col: number; row: number; hill: number; slots: WeekSlot[]; mesh: Mesh; face: MeshPhysicalMaterial; up: number; flip: number; lift: Spring };
type Plate = { col: number; row: number; /** Belongs to the week, not only to the first screen's floor. */ stays: boolean; hill: number; height: number };
type Spot = { x: number; y: number };

/** The week's tiles, and the floor of plates they grow out of. One column is 1 wide: x goes across the days, y up the hours and z out of the table. */
export class WeekTable {
  readonly rows: number;
  private readonly lessons = new Map<string, Lesson>();
  private readonly blank: MeshPhysicalMaterial;
  private readonly faces: { on: MeshPhysicalMaterial; off: MeshPhysicalMaterial }[];
  private field?: InstancedMesh;
  private plates: Plate[] = [];
  private waves: { x: number; y: number; age: number }[] = [];
  private hovered?: Lesson;
  /** The course whose classes stand up. Null raises all of them, undefined none. */
  private shown: number | null | undefined;
  private readonly labels: { element: HTMLElement; at: Vector3 }[] = [];
  private readonly tip = document.createElement("div");

  constructor(private readonly week: Week, private readonly shape: BufferGeometry, private readonly plain: BufferGeometry, print: Print, private readonly named: boolean, private readonly board: Object3D, overlay: HTMLElement) {
    this.rows = week.hours.length;
    this.blank = printed({ ...print, width: 32 }, QUIET);
    this.faces = week.subjects.map(({ symbol, name }, i) => {
      const face = lessonFace(symbol, named ? name : undefined);
      return { on: printed(print, subjectLook(i), face), off: printed(print, QUIET, face) };
    });
    for (const slot of week.slots) {
      const [col, row] = [slot.weekday - 1, week.hours.indexOf(slot.hour)];
      const known = this.lessons.get(`${col} ${row}`);
      if (known) { known.slots.push(slot); continue; }
      const mesh = new Mesh(shape, this.blank);
      mesh.castShadow = mesh.receiveShadow = true;
      board.add(mesh);
      this.lessons.set(`${col} ${row}`, { col, row, hill: this.hill(col, row), slots: [slot], mesh, face: this.blank, up: 0, flip: 0, lift: new Spring(0, 260, 20) });
    }
    const label = (text: string, side: string, at: Vector3) => {
      const element = Object.assign(document.createElement("span"), { textContent: text, className: `scenery__label scenery__label--${side}` });
      overlay.append(element);
      this.labels.push({ element, at });
    };
    if (this.rows) {
      WEEKDAYS.forEach((day, col) => label(day.slice(0, 3), "day", new Vector3(col - 3, this.down(0) + PITCH * 0.6, 0)));
      week.hours.forEach((hour, row) => label(hourName(hour), "hour", new Vector3(-3.58, this.down(row), 0)));
    }
    this.tip.className = "scenery__tip";
    overlay.append(this.tip);
  }

  /** The middle of a row, from the top one down. The row after the last one is the academy's name. */
  down(row: number) { return ((this.rows - 1) / 2 - row) * PITCH; }

  /** On the first screen the floor rises towards the back, in uneven steps. */
  private hill(col: number, row: number) {
    const uneven = Math.abs(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1;
    return Math.max(this.rows - row - 1, 0) ** 0.9 * (0.1 + 0.6 * uneven);
  }

  /** The outline of the week with room for its labels. */
  corners(): Vector3[] {
    const [top, bottom] = [this.down(0) + PITCH * 0.86, this.down(this.rows) - PITCH * 0.52];
    return [[-4.05, top], [3.5, top], [-4.05, bottom], [3.5, bottom]].map(([x, y]) => new Vector3(x, y, 0.08));
  }

  /** Lays the floor: so many columns to each side and so many rows behind the front one. `front` holds the tiles of the name. */
  layFloor(sides: number, back: number, front: Spot[]) {
    if (this.field) { this.board.remove(this.field); this.field.dispose(); }
    this.plates = [];
    for (let row = this.rows - back; row <= this.rows; row++) for (let col = 3 - sides; col <= 3 + sides; col++) {
      if (this.lessons.has(`${col} ${row}`) || front.some(({ x, y }) => Math.abs(x - col + 3) < 0.9 && Math.abs(y - this.down(row)) < 0.9)) continue;
      this.plates.push({ col, row, stays: row >= 0 && row < this.rows && col >= 0 && col < 7, hill: this.hill(col, row), height: 0 });
    }
    this.field = Object.assign(new InstancedMesh(this.plain, this.blank, this.plates.length), { castShadow: true, receiveShadow: true, frustumCulled: false });
    this.board.add(this.field);
  }

  /** Sends a wave through the floor from a place on it. */
  wave({ x, y }: Spot) { this.waves.push({ x, y, age: 0 }); }

  /** How high the floor swells at a place: under the pointer, and where a wave goes by. */
  private swell(x: number, y: number, pointer?: Spot): number {
    let height = pointer ? 0.85 * Math.exp(-((x - pointer.x) ** 2 + (y - pointer.y) ** 2) * 0.42) : 0;
    for (const wave of this.waves) {
      const away = Math.hypot(x - wave.x, y - wave.y);
      height += 1.25 * Math.exp(-((away - wave.age * 7.5) ** 2) * 0.9 - away * 0.2);
    }
    return height;
  }

  /** Raises the classes of one course, or of all for null. Undefined lays every tile flat and blank. */
  show(course: number | null | undefined) {
    if (course === this.shown) return;
    this.shown = course;
    for (const lesson of this.lessons.values()) {
      const slot = this.slotOf(lesson);
      const { on, off } = this.faces[this.week.subjects.findIndex(({ name }) => name === (slot ?? lesson.slots[0]).subject)];
      const face = course === undefined ? this.blank : slot ? on : off;
      const delay = (lesson.col + lesson.row) * 0.035;
      gsap.to(lesson, { up: slot ? 1 : 0, duration: 0.75, delay: delay + 0.14, ease: slot ? "back.out(2)" : "power2.out", overwrite: "auto" });
      if (face === lesson.face) continue;
      // A tile turns over to show its new side, as the boards in a railway station do.
      gsap.timeline({ delay })
        .to(lesson, { flip: QUARTER, duration: 0.18, ease: "power2.in" })
        .add(() => { lesson.face = face; lesson.flip = -QUARTER; })
        .to(lesson, { flip: 0, duration: 0.3, ease: "power2.out" });
    }
  }

  /** The class to speak of in a cell: the shown course's, or the first one while all are shown. */
  private slotOf({ slots }: Lesson) { return this.shown === undefined ? undefined : this.shown === null ? slots[0] : slots.find(({ courseId }) => courseId === this.shown); }

  /** Lifts the class under the pointer and says what it is. Gives its course back. */
  point(by: Raycaster | undefined): number | undefined {
    const hit = by && this.shown !== undefined ? by.intersectObjects([...this.lessons.values()].map(({ mesh }) => mesh), false)[0] : undefined;
    const lesson = hit && [...this.lessons.values()].find(({ mesh }) => mesh === hit.object);
    if (lesson !== this.hovered) {
      this.hovered = lesson;
      const slot = lesson && (this.slotOf(lesson) ?? lesson.slots[0]);
      if (slot) this.tip.replaceChildren(...[slot.subject, `${WEEKDAYS[slot.weekday - 1]}, ${hours(slot.from, slot.to)}`, `${slot.batchName}, ${slot.branchName}`].map((text, i) => Object.assign(document.createElement(i ? "span" : "b"), { textContent: text })));
      this.tip.classList.toggle("is-shown", Boolean(slot));
    }
    return lesson && (this.slotOf(lesson) ?? lesson.slots[0]).courseId;
  }

  /** Where a line of sight meets the table. */
  spot(ray: Ray): Spot | undefined {
    const here = ray.clone().applyMatrix4(new Matrix4().copy(this.board.matrixWorld).invert());
    return here.intersectPlane(new Plane(new Vector3(0, 0, 1), 0), new Vector3()) ?? undefined;
  }

  /** Moves everything on by some seconds. `way` is how far the floor has become the week, 0 to 1. True while something moves. */
  step(seconds: number, way: number, pointer?: Spot): boolean {
    for (const wave of this.waves) wave.age += seconds;
    this.waves = this.waves.filter(({ age }) => age < 2);
    let moving = this.waves.length > 0;
    const calm = 1 - way;
    const near = calm > 0.02 ? pointer : undefined;
    const ease = 1 - Math.exp(-seconds * 10);

    for (const lesson of this.lessons.values()) {
      const { mesh, col, row, hill, up, flip, lift } = lesson;
      moving = lift.step(lesson === this.hovered ? 0.16 : 0, seconds) || moving || gsap.isTweening(lesson) || flip !== 0;
      const swell = (hill + this.swell(col - 3, this.down(row), near)) * calm;
      const deep = (LOW + (HIGH - LOW) * up) * WIDE + swell;
      mesh.material = lesson.face;
      mesh.scale.set(WIDE, WIDE, deep);
      mesh.rotation.x = flip;
      mesh.position.set(col - 3, this.down(row), (deep * THICK) / 2 + Math.abs(Math.sin(flip)) * 0.6 + lift.value);
    }

    const thing = new Object3D();
    this.plates.forEach((plate, i) => {
      const { col, row, stays, hill } = plate;
      const [x, y] = [col - 3, this.down(row)];
      const target = (hill + this.swell(x, y, near)) * (stays ? calm : 1);
      plate.height += (target - plate.height) * ease;
      if (Math.abs(target - plate.height) > 2e-3) moving = true;
      // What isn't part of the week sinks away, the furthest plates first.
      const left = stays ? 1 : 1 - gsap.utils.clamp(0, 1, way * 2.4 - 0.1 * ((col * 7 + row * 13 + 200) % 10));
      const deep = (LOW * WIDE + plate.height) * left;
      thing.scale.set(WIDE * left, WIDE * left, Math.max(deep, 1e-4));
      thing.position.set(x, y, (deep * THICK) / 2 - (1 - left) * 0.1);
      thing.updateMatrix();
      this.field!.setMatrixAt(i, thing.matrix);
    });
    if (this.field) this.field.instanceMatrix.needsUpdate = true;
    return moving;
  }

  /** Puts the names of the days and hours, and the note on a class, where the camera sees their places. */
  write(view: View, shown: number) {
    const point = new Vector3();
    for (const { element, at } of this.labels) {
      element.style.opacity = String(shown);
      if (!shown) continue;
      const { x, y } = view.onPage(point.copy(at).applyMatrix4(this.board.matrixWorld));
      element.style.translate = `${x}px ${y}px`;
    }
    if (!this.hovered) return;
    const { col, row } = this.hovered;
    const { x, y } = view.onPage(point.set(col - 3, this.down(row) + PITCH / 2, HIGH * THICK + 0.1).applyMatrix4(this.board.matrixWorld));
    this.tip.style.translate = `${Math.min(Math.max(x, 130), view.width - 130)}px ${y}px`;
  }
}
