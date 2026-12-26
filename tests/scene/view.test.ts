import { Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { fit, place, stand, View, type Pose } from "@/features/website/scene/view";

const view = () => new View().resize(1440, 900).look(720, 270);
/** Where the camera draws a point, in pixels of the page. */
const drawn = ({ camera, width, height }: View, point: Vector3) => {
  const seen = point.clone().project(camera);
  return { x: ((seen.x + 1) / 2) * width, y: ((1 - seen.y) / 2) * height };
};

describe("the camera in front of the page", () => {
  it("draws what lies in the page on its own place, wherever the eye is", () => {
    for (const [x, y] of [[720, 270], [900, 100], [0, 900]]) {
      const seen = drawn(view().look(x, y), new Vector3(200, -650, 0));
      expect(seen.x).toBeCloseTo(200, 3);
      expect(seen.y).toBeCloseTo(650, 3);
    }
  });

  it("draws nearer things further from the eye, and says where", () => {
    const from = view();
    const near = new Vector3(1000, -700, 300);
    expect(from.onPage(near)).toEqual({ x: expect.closeTo(drawn(from, near).x, 3), y: expect.closeTo(drawn(from, near).y, 3) });
    expect(from.onPage(near).x).toBeGreaterThan(1000);
    expect(from.onPage(near).y).toBeGreaterThan(700);
  });

  it("looks from the eye through the place under the pointer", () => {
    const ray = view().through(300, 800);
    const onPage = ray.at(-ray.origin.z / ray.direction.z, new Vector3());
    expect(onPage.x).toBeCloseTo(300, 3);
    expect(onPage.y).toBeCloseTo(-800, 3);
  });
});

describe("a tile that stands behind its button", () => {
  const floor = 835;

  it("stands in the page itself when its button is on the floor", () => {
    expect(stand(view(), { x: 80, y: 607, width: 196, height: 228 }, floor)).toEqual({ x: expect.closeTo(178, 6), z: expect.closeTo(0, 6), width: expect.closeTo(196, 6) });
  });

  it("is larger and further away for an upper row, and still falls on its button", () => {
    const button = { x: 400, y: 500, width: 100, height: 116 };
    const { x, z, width } = stand(view(), button, floor);
    expect(z).toBeLessThan(0);
    expect(width).toBeGreaterThan(100);
    const [left, right] = [-1, 1].map((side) => view().onPage(new Vector3(x + (side * width) / 2, -floor, z)));
    expect(left.x).toBeCloseTo(400, 3);
    expect(right.x).toBeCloseTo(500, 3);
    expect(left.y).toBeCloseTo(616, 3);
  });
});

describe("a table that fills a place in the page", () => {
  const corners = [[-4, 4], [3.5, 4], [-4, -4.6], [3.5, -4.6]].map(([x, y]) => new Vector3(x, y, 0));
  const edges = (pose: Pose) => {
    const thing = place(new Object3D(), pose);
    const seen = corners.map((corner) => view().onPage(corner.clone().applyMatrix4(thing.matrixWorld)));
    const [xs, ys] = [seen.map(({ x }) => x), seen.map(({ y }) => y)];
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  };

  it.each([["wide", { x: 600, y: 120, width: 760, height: 400 }], ["tall", { x: 24, y: 200, width: 342, height: 700 }]])("touches the sides of a %s place, or its top and bottom, in the middle of it", (_, box) => {
    const { left, right, top, bottom } = edges(fit(view(), box, corners, -0.8, -0.12));
    expect((left + right) / 2).toBeCloseTo(box.x + box.width / 2, 0);
    expect((top + bottom) / 2).toBeCloseTo(box.y + box.height / 2, 0);
    expect(right - left).toBeLessThan(box.width + 1);
    expect(bottom - top).toBeLessThan(box.height + 1);
    expect(Math.max((right - left) / box.width, (bottom - top) / box.height)).toBeCloseTo(1, 2);
  });
});
