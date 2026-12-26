/** The longest step that stays steady. A longer pause is walked in steps of this. */
const STEP = 1 / 120;
/** After a longer pause, such as a hidden tab, it simply goes on from where it was. */
const LONGEST = 1 / 15;

/** A number that swings to its target the way a pushed thing does. */
export class Spring {
  speed = 0;
  constructor(public value = 0, private readonly pull = 170, private readonly drag = 15) {}

  /** Moves on by some seconds. False once it rests on the target. */
  step(target: number, seconds: number): boolean {
    for (let left = Math.min(seconds, LONGEST); left > 0; left -= STEP) {
      const time = Math.min(left, STEP);
      this.speed += ((target - this.value) * this.pull - this.speed * this.drag) * time;
      this.value += this.speed * time;
    }
    if (Math.abs(target - this.value) > 5e-4 || Math.abs(this.speed) > 5e-3) return true;
    [this.value, this.speed] = [target, 0];
    return false;
  }
}
