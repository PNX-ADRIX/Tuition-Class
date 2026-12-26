"use client";

import { WhatsappLogo } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { buttonClass } from "@/ui/button";
import { Form, FormError, Submit } from "@/ui/form";
import { say } from "@/ui/toast";
import { sent } from "./actions";
import { whatsappLink } from "./texts";

type Look = { look?: Parameters<typeof buttonClass>[0]; size?: Parameters<typeof buttonClass>[1] };
/** `off` is for the sample academy, whose numbers are made up. */
type Props = { phone: string; text: string; off: boolean; children: ReactNode } & Look;

/** Opens a chat with the text ready. The person still presses send in WhatsApp. */
export function WhatsAppButton({ phone, text, off, children, look = "plain", size }: Props) {
  const face = <><WhatsappLogo size={18} weight="bold" aria-hidden />{children}</>;
  if (off) return <button type="button" className={buttonClass(look, size)} onClick={() => say("WhatsApp is off in the sample academy.")}>{face}</button>;
  return <a href={whatsappLink(phone, text)} target="_blank" rel="noreferrer" className={buttonClass(look, size)}>{face}</a>;
}

/** The same for a message from the waiting list, which then counts as sent. In the sample academy it stays there. */
export function SendMessage({ message, off, look = "main", size, children }: { message: { id: number; toPhone: string; body: string }; off: boolean; children: ReactNode } & Look) {
  if (off) return <WhatsAppButton phone={message.toPhone} text={message.body} off look={look} size={size}>{children}</WhatsAppButton>;
  return (
    <Form action={sent} send={{ id: message.id }} className="inline-flex flex-col gap-2">
      <span onClick={() => { window.open(whatsappLink(message.toPhone, message.body), "_blank", "noreferrer"); }}>
        <Submit look={look} size={size}><WhatsappLogo size={18} weight="bold" aria-hidden />{children}</Submit>
      </span>
      <FormError />
    </Form>
  );
}
