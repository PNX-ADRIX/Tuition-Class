import { describe, expect, it } from "vitest";
import { Spring } from "@/features/website/scene/spring";

/** Frames until it rests, at most ten seconds of them. */
const settle = (spring: Spring, target: number, frame = 1 / 60) => { let frames = 0; while (spring.step(target, frame) && frames < 10 / frame) frames++; return frames * frame; };

describe("a spring", () => {
  it("comes to rest exactly on its target, within a few seconds", () => {
    const spring = new Spring();
    expect(settle(spring, 1)).toBeLessThan(3);
    expect(spring.value).toBe(1);
  });

  it("swings past the target before it rests", () => {
    const spring = new Spring();
    let highest = 0;
    for (let i = 0; i < 120; i++) { spring.step(1, 1 / 60); highest = Math.max(highest, spring.value); }
    expect(highest).toBeGreaterThan(1.02);
    expect(highest).toBeLessThan(1.4);
  });

  it("doesn't run wild after a long pause", () => {
    const spring = new Spring();
    spring.step(1, 1.5);
    expect(Math.abs(spring.value)).toBeLessThan(1.5);
  });

  it("says when it has nothing to do", () => {
    expect(new Spring(3).step(3, 1 / 60)).toBe(false);
  });
});
