import { Object3D, PerspectiveCamera, Ray, Vector3 } from "three";

/** A place in the page, in its pixels from the top left. */
export type Box = { x: number; y: number; width: number; height: number };
/** Where a table is and how it lies: `tilt` leans it back, `turn` turns it on its own middle, `scale` is the width of one column. */
export type Pose = { x: number; y: number; z: number; tilt: number; turn: number; scale: number };

const NEAR = 20, FAR = 12000;

/**
  The camera in front of the page. The scene is measured in the page's pixels, with y upwards, and what lies in the page itself
  (z = 0) is drawn exactly on its own place, wherever the eye is.
*/
export class View {
  readonly camera = new PerspectiveCamera();
  readonly eye = new Vector3(0, 0, 1000);
  width = 1;
  height = 1;

  resize(width: number, height: number): this {
    Object.assign(this, { width, height });
    // Close enough to see depth, far enough that tiles at the sides of a wide page aren't seen from their side.
    this.eye.z = Math.max(width * 1.1, 760);
    return this;
  }

  /** Puts the eye over a place of the page. */
  look(x: number, y: number): this {
    const { camera, eye, width, height } = this;
    eye.x = x;
    eye.y = -y;
    const nearer = NEAR / eye.z;
    camera.position.copy(eye);
    camera.updateMatrixWorld();
    camera.projectionMatrix.makePerspective(-x * nearer, (width - x) * nearer, y * nearer, (y - height) * nearer, NEAR, FAR);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    return this;
  }

  /** Where a point of the scene is seen on the page. */
  onPage({ x, y, z }: Vector3): { x: number; y: number } {
    const nearer = this.eye.z / (this.eye.z - z);
    return { x: this.eye.x + (x - this.eye.x) * nearer, y: -(this.eye.y + (y - this.eye.y) * nearer) };
  }

  /** The line of sight through a place of the page. */
  through(x: number, y: number): Ray {
    return new Ray(this.eye.clone(), new Vector3(x, -y, 0).sub(this.eye).normalize());
  }
}

/** Lays a thing where a pose says. */
export function place<Thing extends Object3D>(thing: Thing, { x, y, z, tilt, turn, scale }: Pose): Thing {
  thing.position.set(x, y, z);
  thing.rotation.set(tilt, 0, turn);
  thing.scale.setScalar(scale);
  thing.updateMatrixWorld();
  return thing;
}

/** Where a tile has to stand on a floor, and how wide it has to be, to cover a button. The higher the button, the further back. */
export function stand({ eye }: View, { x, y, width, height }: Box, floor: number): { x: number; z: number; width: number } {
  const nearer = (y + height + eye.y) / (floor + eye.y);
  return { x: eye.x + (x + width / 2 - eye.x) / nearer, z: eye.z * (1 - 1 / nearer), width: width / nearer };
}

/** The pose in which a table with these corners fills a box of the page. */
export function fit(view: View, box: Box, corners: Vector3[], tilt: number, turn: number): Pose {
  const pose = { x: box.x + box.width / 2, y: -box.y - box.height / 2, z: 0, tilt, turn, scale: box.width / 8 };
  const probe = new Object3D(), point = new Vector3();
  // The nearer edge grows faster than the far one, so the size is found in a few steps.
  for (let step = 0; step < 12; step++) {
    place(probe, pose);
    const seen = corners.map((corner) => view.onPage(point.copy(corner).applyMatrix4(probe.matrixWorld)));
    const [xs, ys] = [seen.map(({ x }) => x), seen.map(({ y }) => y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    pose.scale *= Math.min(box.width / (right - left), box.height / (bottom - top));
    pose.x += box.x + (box.width - left - right) / 2;
    pose.y -= box.y + (box.height - top - bottom) / 2;
  }
  return pose;
}
