"use client";

import { Copy, Printer } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { loginText } from "@/features/messages/texts";
import { WhatsAppButton } from "@/features/messages/whatsapp";
import { formatPhone } from "@/lib/phone";
import { Button, LinkButton } from "@/ui/button";
import { Form, FormError, Submit, type FormAction } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { say } from "@/ui/toast";

export type Academy = { name: string; phone: string; isSample: boolean };
export type Admitted = {
  studentId: number; admissionNo: string; student: string; studentPassword: string; parent: string; phone: string; parentPassword: string | null; whatsapp: boolean;
};

/** One-time passwords are shown here and nowhere else. */
export function NewLogins({ made, academy, takesFees, onAgain }: { made: Admitted; academy: Academy; takesFees: boolean; onAgain: () => void }) {
  const text = loginText(academy, { ...made, site: typeof window === "undefined" ? "" : window.location.origin });
  return (
    <section className="max-w-2xl rounded-panel border border-line bg-sheet p-5 sm:p-7">
      <h2 className="text-xl font-semibold">{made.student} is admitted</h2>
      <p className="mt-1 text-soft">Admission number {made.admissionNo}. Send these now or write them down: the passwords aren&apos;t shown again.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <OneLogin who={`${made.parent}, parent`} login={formatPhone(made.phone)} password={made.parentPassword} />
        <OneLogin who={`${made.student}, student`} login={made.admissionNo} password={made.studentPassword} />
      </div>
      <div className="no-print mt-5 flex flex-wrap gap-2.5">
        {made.whatsapp && <WhatsAppButton phone={made.phone} text={text} off={academy.isSample} look="main">Send to {made.parent}</WhatsAppButton>}
        <Button look="plain" onClick={() => navigator.clipboard.writeText(text).then(() => say("Copied."))}><Copy size={18} weight="bold" aria-hidden />Copy</Button>
        <Button look="plain" onClick={() => window.print()}><Printer size={18} weight="bold" aria-hidden />Print</Button>
      </div>
      <div className="no-print mt-6 flex flex-wrap gap-2.5 border-t border-line pt-5">
        {takesFees && <LinkButton href={`/office/students/${made.studentId}/fees`} look="plain">Take the first payment</LinkButton>}
        <LinkButton href={`/office/students/${made.studentId}`} look="plain">Open {made.student}</LinkButton>
        <Button look="quiet" onClick={onAgain}>Admit another student</Button>
      </div>
    </section>
  );
}

export function OneLogin({ who, login, password }: { who: string; login: string; password: string | null }) {
  return (
    <dl className="rounded-control bg-paper px-4 py-3.5">
      <dt className="font-semibold">{who}</dt>
      <dd className="mt-1.5 text-soft">Signs in with <span className="font-medium text-ink tabular-nums select-all">{login}</span></dd>
      <dd className="text-soft">{password ? <>Password <span className="font-mono text-[17px] font-semibold text-ink select-all">{password}</span></> : "Uses the password they already have"}</dd>
    </dl>
  );
}

type Login = { name: string; loginId: string; password: string | null };

/** A form whose answer is a sign-in, which then takes the form's place. */
export function LoginForm({ children, ...form }: { action: FormAction; send?: Record<string, number>; className?: string; children: ReactNode }) {
  const [made, setMade] = useState<Login | null>(null);
  if (!made) return <Form {...form} onDone={(state) => setMade(state.data as Login)}>{children}</Form>;
  return (
    <>
      <OneLogin who={made.name} login={/^\d{10}$/.test(made.loginId) ? formatPhone(made.loginId) : made.loginId} password={made.password} />
      {made.password && <p className="mt-3 text-soft">Give it to them now. It isn&apos;t shown again, and they&apos;ll choose their own when they sign in.</p>}
    </>
  );
}

/** A new one-time password, for someone who forgot theirs. */
export function PasswordPopup({ action, send, name, size = "sm" }: { action: FormAction; send: Record<string, number>; name: string; size?: "sm" | "md" }) {
  return (
    <Popup label="New password" title={`New password for ${name}`} size={size}>
      <LoginForm action={action} send={send} className="grid gap-4">
        <p className="text-soft">{name} is signed out everywhere, and the old password stops working.</p>
        <FormError />
        <Submit className="justify-self-start">Make a new password</Submit>
      </LoginForm>
    </Popup>
  );
}
