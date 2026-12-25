import { Figtree } from "next/font/google";

/** Served from our own address, so visitors' browsers never ask Google for it. */
export const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree", display: "swap" });
