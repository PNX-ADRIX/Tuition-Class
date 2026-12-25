import { NotHere } from "@/ui/not-here";

/** For a child's address outside this family, where the menu can't be drawn. */
export default function NotFound() {
  return <main id="main" className="mx-auto w-full max-w-105 px-4"><NotHere href="/home" label="Go to Home" /></main>;
}
