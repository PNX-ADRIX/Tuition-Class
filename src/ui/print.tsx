"use client";

import { Printer } from "@phosphor-icons/react";
import { Button } from "./button";

export function PrintButton() {
  return <Button look="plain" onClick={() => window.print()}><Printer size={18} weight="bold" aria-hidden />Print</Button>;
}
