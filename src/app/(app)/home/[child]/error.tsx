"use client";

import { Problem } from "@/ui/problem";

export default function PageProblem(props: { error: unknown; retry: () => void }) {
  return <Problem {...props} />;
}
