import type { PublicSite } from "./public";
import { weekOf } from "./week-table";
import { classRange } from "./words";

export type NameTile = { symbol: string; number: number; name: string; /** An element's atomic mass. */ mass?: string; /** Written on its back. */ fact: string };

/** The academy's name is made of elements: In, Ge, Ni, O, U and S. */
const INGENIOUS: NameTile[] = [
  { symbol: "In", number: 49, name: "Indium", mass: "114.82", fact: "It lets a touch screen feel your finger." },
  { symbol: "Ge", number: 32, name: "Germanium", mass: "72.63", fact: "The first transistor was made from it, in 1947." },
  { symbol: "Ni", number: 28, name: "Nickel", mass: "58.69", fact: "It is in the battery of many electric cars." },
  { symbol: "O", number: 8, name: "Oxygen", mass: "16.00", fact: "It is about a fifth of the air around you." },
  { symbol: "U", number: 92, name: "Uranium", mass: "238.03", fact: "Glass made with it glows green in ultraviolet light." },
  { symbol: "S", number: 16, name: "Sulphur", mass: "32.06", fact: "It gives a struck match its smell." },
];

/** The tiles on the first screen: the name in elements, or what is taught when the academy has another name. */
export function nameTiles({ name, courses }: Pick<PublicSite, "name" | "courses">): NameTile[] {
  if (/^ingenious\b/i.test(name.trim())) return INGENIOUS;
  const { subjects, slots } = weekOf(courses);
  return subjects.slice(0, INGENIOUS.length).map((subject, i) => {
    const taughtIn = new Set(slots.filter((slot) => slot.subject === subject.name).map((slot) => slot.courseId));
    return { symbol: subject.symbol, number: i + 1, name: subject.name, fact: `Taught in ${classRange(courses.filter((course) => taughtIn.has(course.id)).map((course) => course.classLevel))}.` };
  });
}
