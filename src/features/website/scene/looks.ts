/** What a tile is made of. `rough` 0 is a mirror and 1 is chalk. */
export type Look = {
  paint: string; ink: string; rough: number; metal?: boolean;
  /** Fine lines in the surface, as brushing leaves them. */ brushed?: boolean;
  /** Light comes through it, in this colour. */ glass?: string;
  /** How much it shines by itself. */ glow?: number;
  /** The big letters are pressed into it. */ pressed?: boolean;
};

const INK = "#0b0c0e", WHITE = "#ffffff";

/** Each tile of the name is made of what it says: three metals, blue ice, green uranium glass and yellow sulphur. */
export const NAME_LOOKS: Look[] = [
  { paint: "#e4e8ee", ink: INK, rough: 0.16, metal: true, pressed: true },
  { paint: "#4d535e", ink: WHITE, rough: 0.26, metal: true, pressed: true },
  { paint: "#d8c4a2", ink: INK, rough: 0.34, metal: true, brushed: true, pressed: true },
  { paint: "#d5ecff", ink: "#0a2a5c", rough: 0.07, glass: "#8fcbff", pressed: true },
  { paint: "#b6ef35", ink: "#17330a", rough: 0.12, glow: 0.18, pressed: true },
  { paint: "#ffd11a", ink: INK, rough: 0.9, pressed: true },
];

/** A colour for each subject, in this order. The two letters say which subject it is, so nobody has to tell the colours apart. */
export const SUBJECT_COLOURS: { paint: string; ink: string }[] = [
  { paint: "#12b76a", ink: INK }, { paint: "#ffd11a", ink: INK }, { paint: "#1f2de6", ink: WHITE }, { paint: "#ff5a36", ink: INK },
  { paint: "#7cc6ff", ink: INK }, { paint: "#17181c", ink: WHITE }, { paint: "#f3a6c8", ink: INK }, { paint: "#8a5a2b", ink: WHITE },
];
export const subjectColour = (i: number) => SUBJECT_COLOURS[i % SUBJECT_COLOURS.length];
export const subjectLook = (i: number): Look => ({ ...subjectColour(i), rough: 0.5 });
/** An hour without a class, and a class of another course. */
export const QUIET: Look = { paint: "#f7f8fa", ink: "#a4aab5", rough: 0.6 };
