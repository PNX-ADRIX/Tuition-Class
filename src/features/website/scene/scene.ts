import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DirectionalLight, Fog, Group, Material, Mesh, NeutralToneMapping, PCFShadowMap, PlaneGeometry, Raycaster, Scene, ShadowMaterial, Texture, WebGLRenderer, WebGLRenderTarget } from "three";
import type { NameTile } from "../name-tiles";
import type { Week } from "../week-table";
import { Names } from "./names";
import { slab, TALL, THICK } from "./slab";
import { Spring } from "./spring";
import { studio } from "./studio";
import { PITCH, WeekTable, WIDE } from "./table";
import { fit, place, View, type Box, type Pose } from "./view";

gsap.registerPlugin(ScrollTrigger);

const QUARTER = Math.PI / 2;
/** The page's own ground: what is far away fades into it. */
const PAPER = "#eef0f3";
/** How small a thing is where the fog has hidden it. */
const HORIZON = 0.42;

const clamp = gsap.utils.clamp(0, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type SceneParts = {
  main: HTMLElement; holder: HTMLElement; tiles: NameTile[]; week: Week;
  /** The graphics card was taken away, as phones do with a page in the background. By then the page shows its flat tiles again. */
  lost: () => void;
};

/** Lets the page answer a tap or a scroll before the next piece of work. */
const breathe = () => new Promise<void>((go) => { setTimeout(go); });

/** A drawing surface on the graphics card, or nothing where only the processor could draw it, which is too slow for this. */
function drawingOn(canvas: HTMLCanvasElement) {
  return canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
}

/**
  Draws the first two parts of the page in 3D and keeps them moving: the name in six tiles, which fall over and become the front row of
  the week. The page's own buttons, list and table stay in place under it and do the work. Gives back how to stop, or nothing when this
  computer can't draw it.
*/
export async function startScene({ main, holder, tiles, week, lost }: SceneParts): Promise<(() => void) | undefined> {
  const canvas = document.createElement("canvas");
  const context = holder.clientWidth && holder.clientHeight ? drawingOn(canvas) : null;
  if (!context) return;
  const buttons = [...main.querySelectorAll<HTMLElement>(".element")];
  const plan = main.querySelector<HTMLElement>(".week__table");
  const head = main.querySelector<HTMLElement>(".week > .section-head");
  const list = main.querySelector<HTMLElement>(".courses");

  const renderer = new WebGLRenderer({ canvas, context });
  // Asking for errors makes the browser wait for each shader, which is only of use while working on them.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  // What shows through the glass is blurred anyway, so a quarter of its points will do.
  renderer.transmissionResolutionScale = 0.5;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  await breathe();
  const overlay = Object.assign(document.createElement("div"), { className: "scenery__words" });

  const scene = new Scene();
  const room = studio(renderer);
  await breathe();
  scene.environment = room;
  scene.environmentIntensity = 0.5;
  const fog = new Fog(PAPER);
  scene.fog = fog;
  const lamp = new DirectionalLight("#ffffff", 1.75);
  lamp.castShadow = true;
  scene.add(lamp, lamp.target);
  const board = new Group();
  scene.add(board);
  const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ color: "#1c2654", opacity: 0.26 }));
  floor.receiveShadow = true;
  board.add(floor);

  const family = getComputedStyle(main).fontFamily;
  const fine = holder.clientWidth >= 1024;
  const shape = slab({ width: 1, height: TALL, depth: THICK, corner: 0.085, edge: 0.03 });
  const plain = slab({ width: 1, height: TALL, depth: THICK, corner: 0.085, edge: 0.03, detail: 0.3 });
  const table = new WeekTable(week, shape, plain, { width: fine ? 256 : 128, family }, fine, board, overlay);
  await breathe();
  const names = new Names(tiles, buttons, shape, { width: fine ? 640 : 384, family }, board, WIDE, (tile) => { table.wave(tile.stood); wake(); });
  await breathe();

  // Metal shows nothing but the room around it, so it gets the whole of it.
  for (const { face } of names.tiles) if (face.metalness) Object.assign(face, { envMap: room, envMapIntensity: 0.95 });

  /* ---------- Where everything is ---------- */
  const view = new View();
  const rest = { x: 0, y: 0 };
  let first: Pose, last: Pose | undefined;
  /** On a phone the name stands in two rows, and the row it becomes is wider than the screen until it has shrunk. */
  let stacked = false;
  /** The words of the week stand above it, and not beside it. */
  let above = false;
  /** An element's place in the page's main part, which is also its place on the canvas before anything is scrolled. */
  const boxOf = (element: HTMLElement): Box => {
    let [x, y] = [0, 0];
    for (let up: HTMLElement | null = element; up && up !== main; up = up.offsetParent as HTMLElement | null) { x += up.offsetLeft; y += up.offsetTop; }
    return { x, y, width: element.offsetWidth, height: element.offsetHeight };
  };
  const measure = () => {
    const [width, height] = [holder.clientWidth, holder.clientHeight];
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height);
    view.resize(width, height);
    Object.assign(rest, { x: width / 2, y: height * 0.26 });
    view.look(rest.x, rest.y);

    const boxes = buttons.map(boxOf);
    const step = boxes[1].x - boxes[0].x;
    stacked = boxes.some(({ y }) => y > boxes[0].y);
    const ground = Math.max(...boxes.map((box) => box.y + box.height));
    // The first row of buttons stands in the page itself, right above the front row of the table.
    const front = table.down(table.rows) - (TALL / 2 + THICK) * WIDE;
    first = { x: boxes[0].x + boxes[0].width / 2 + 3 * step, y: -ground, z: front * step, tilt: -QUARTER, turn: 0, scale: step };
    names.measure(view, boxes, ground, first);
    table.layFloor(Math.ceil(width / HORIZON / step / 2) + 1, Math.ceil((view.eye.z * (1 / HORIZON - 1)) / step / PITCH) + 1, names.tiles.map(({ stood }) => stood));
    if (plan) { const box = boxOf(plan); above = !!head && boxOf(head).y + head.offsetHeight <= box.y; last = fit(view, { ...box, y: box.y - height }, table.corners(), -0.72, -0.1); }

    const reach = width * 0.75;
    Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: 5000 });
    lamp.shadow.camera.updateProjectionMatrix();
    lamp.shadow.mapSize.setScalar(fine ? 2048 : 1024);
    lamp.shadow.radius = 4;
    lamp.shadow.normalBias = 1.2;
    wake();
  };

  /* ---------- What moves it ---------- */
  const scroll = { p: 0 };
  const [across, along] = [new Spring(0, 60, 13), new Spring(0, 60, 13)];
  const caster = new Raycaster();
  let pointer: { x: number; y: number } | undefined;
  /** Where the page was when a finger last touched it. Its note stays until the page moves on. */
  let touched: number | undefined;
  /** The course of the class under the pointer. */
  let pointed: number | undefined;
  let stale = true;
  const wake = () => { stale = true; };
  /** Which course is open in the list beside the week, and null when none is. */
  const chosen = () => { const open = list?.querySelector<HTMLElement>("details[open]"); return open ? Number(open.dataset.course) : null; };
  const look = () => {
    const { p } = scroll;
    const way = last ? smooth(clamp((p - 0.16) / 0.74)) : 0;
    const to = last ?? first;
    const shrunk = stacked && last ? smooth(clamp(p / 0.36)) : way;
    const scale = Math.exp(mix(Math.log(first.scale), Math.log(to.scale), shrunk));
    // Below its words it lands in its place in the page and goes the rest of the way with it, so that it never passes over them.
    const below = above ? (1 - p) * view.height * way * way : 0;
    // Sideways and into the distance it moves in its own measure, so that it stays where it is while it shrinks.
    const [middle, half] = [(pose: Pose) => (pose.x - view.width / 2) / pose.scale, view.width / 2];
    place(board, {
      x: half + scale * mix(middle(first), middle(to), shrunk), y: mix(first.y, to.y, way) - below + Math.sin(way * Math.PI) * view.height * 0.1, z: scale * mix(first.z / first.scale, to.z / to.scale, way), scale,
      tilt: mix(first.tilt, to.tilt - along.value * 0.05, way), turn: mix(first.turn, to.turn + across.value * 0.05, way),
    });
    view.look(rest.x + across.value * view.width * 0.05, rest.y + along.value * view.height * 0.06);
    return way;
  };
  const tick = (_: number, milliseconds: number) => {
    if (scrollY > view.height * 2.2 || document.hidden) return;
    const seconds = milliseconds / 1000;
    if (touched !== undefined && Math.abs(scrollY - touched) > 8) touched = pointer = undefined;
    let moving = stale;
    stale = false;
    moving = across.step(pointer ? (pointer.x / view.width) * 2 - 1 : 0, seconds) || moving;
    moving = along.step(pointer ? (pointer.y / view.height) * 2 - 1 : 0, seconds) || moving;
    const way = look();
    table.show(way > 0.45 ? chosen() : undefined);
    const sight = pointer && view.through(pointer.x, pointer.y);
    if (sight) caster.set(sight.origin, sight.direction);
    pointed = table.point(sight && way > 0.9 ? caster : undefined);
    main.classList.toggle("is-pointing", pointed !== undefined);
    moving = names.step(seconds, scroll.p, way < 0.05 ? pointer : undefined, table.down(table.rows)) || moving;
    moving = table.step(seconds, way, sight && table.spot(sight)) || moving;
    if (!moving) return;

    const [near, far] = [view.eye.z * mix(1.08, 3, way), view.eye.z * mix(1 / HORIZON, 8, way)];
    Object.assign(fog, { near, far });
    lamp.target.position.set(view.width / 2, -view.height * 0.6, -view.width * 0.15);
    lamp.position.set(-0.5, 1, 0.55).normalize().multiplyScalar(2400).add(lamp.target.position);
    table.write(view, clamp((way - 0.86) / 0.12));
    renderer.render(scene, view.camera);
  };

  // Where the words come in depends on where they stand, so that has to be known first.
  measure();
  const moves = gsap.context(() => {
    if (!last && !plan) return;
    gsap.to(scroll, { p: 1, ease: "none", onUpdate: wake, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 0.45 } });
    // The words of the second part come in when the tiles have made room for them.
    gsap.fromTo([".week > .section-head", ".week > .courses"], { opacity: 0, y: () => (above ? 0 : 32) }, { opacity: 1, y: 0, ease: "none", stagger: 0.15, scrollTrigger: { trigger: "#courses", start: () => (above ? "top 27%" : "top 42%"), end: () => (above ? "top 10%" : "top 8%"), scrub: 0.45, invalidateOnRefresh: true } });
  }, main);

  /* ---------- The pointer ---------- */
  const at = (event: PointerEvent) => { const box = holder.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; };
  const listening = new AbortController();
  const on = <Name extends keyof HTMLElementEventMap>(name: Name, act: (event: HTMLElementEventMap[Name]) => void, options: AddEventListenerOptions = {}) => main.addEventListener(name, act, { ...options, signal: listening.signal });
  let turnedByHand = false;
  on("pointermove", (event) => { pointer = at(event); names.drag(pointer); });
  on("pointerdown", (event) => { pointer = at(event); turnedByHand = false; if ((event.target as Element).closest(".element")) names.hold(pointer); });
  const letGo = (event: PointerEvent) => { turnedByHand = names.release(); if (event.pointerType !== "mouse") { if (scroll.p > 0.9) touched = scrollY; else pointer = undefined; } wake(); };
  on("pointerup", letGo);
  on("pointercancel", letGo);
  on("pointerleave", () => { pointer = undefined; });
  on("click", (event) => {
    // The click at the end of turning a tile by hand would turn it once more.
    if (turnedByHand && event.isTrusted && (event.target as Element).closest(".element")) { event.preventDefault(); event.stopPropagation(); }
    turnedByHand = false;
  }, { capture: true });
  // A click on a class opens its course in the list, which raises the rest of its classes.
  on("click", (event) => {
    const course = pointed !== undefined && !(event.target as Element).closest("a, button, summary") && list?.querySelector<HTMLDetailsElement>(`details[data-course="${pointed}"]`);
    if (course) course.open = true;
  });
  list?.addEventListener("toggle", wake, { capture: true, signal: listening.signal });

  const watch = new ResizeObserver(measure);
  /** Gives the page its flat tiles back. */
  const end = () => {
    if (listening.signal.aborted) return;
    listening.abort();
    gsap.ticker.remove(tick);
    moves.revert();
    watch.disconnect();
    names.dispose();
    scene.traverse((thing) => {
      if (!(thing instanceof Mesh)) return;
      thing.geometry.dispose();
      for (const material of [thing.material].flat() as Material[]) { for (const value of Object.values(material)) if (value instanceof Texture) value.dispose(); material.dispose(); }
    });
    renderer.dispose();
    holder.replaceChildren();
    main.classList.remove("is-live", "is-pointing");
  };

  /* ---------- Start ---------- */
  try {
    watch.observe(holder);
    measure();
    look();
    names.step(0, 0, undefined, table.down(table.rows));
    table.step(0, 0);
    await breathe();
    await renderer.compileAsync(scene, view.camera);
    // The glass shows what stands behind it, and that picture needs shaders of its own. Without this the first drawing waits for them.
    const behind = new WebGLRenderTarget(1, 1);
    renderer.setRenderTarget(behind);
    const ready = renderer.compileAsync(scene, view.camera);
    renderer.setRenderTarget(null);
    await ready;
    behind.dispose();
    const gone = () => { end(); lost(); };
    if (context.isContextLost()) { gone(); return; }
    canvas.addEventListener("webglcontextlost", gone, { signal: listening.signal });
    holder.append(canvas, overlay);
    tick(0, 0);
    main.classList.add("is-live");
    gsap.ticker.add(tick);
    // The flat tiles of the page come alive: each one turns once, and the floor feels it.
    if (scrollY < view.height * 0.3) names.tiles.forEach((tile, i) => gsap.delayedCall(0.15 + i * 0.09, () => names.turnOver(tile, 2)));
  } catch (error) { end(); throw error; }
  return end;
}
