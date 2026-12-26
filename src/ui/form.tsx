"use client";

import { CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { unstable_rethrow } from "next/navigation";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { firstProblem, type FormState } from "@/lib/forms";
import { buttonClass } from "./button";
import { cn } from "./cn";
import { useClosePopup } from "./popup";
import { say } from "./toast";

// Each action answers with its own data. The form only passes it on.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormAction = (before: FormState<any>, form: FormData) => Promise<FormState<any>>;

type Now = { state: FormState; pending: boolean; pressed?: string; /** Something was changed since the last answer. */ changed?: boolean };
const NO_ANSWER = "The connection dropped, so this may or may not have been saved. Check before you send it again.";

/** A date that doesn't exist, or a half-typed one, would reach the server as an empty field. Only the browser can tell the two apart. */
type Unreadable = Record<string, string>;
function unreadable(form: HTMLFormElement): Unreadable | null {
  const fields = [...form.elements].filter((field): field is HTMLInputElement => field instanceof HTMLInputElement && field.validity.badInput);
  if (!fields.length) return null;
  return Object.fromEntries(fields.map((field) => [field.name, field.type === "time" ? "This time isn't complete." : "This date doesn't exist or isn't complete."]));
}

const Current = createContext<Now>({ state: {}, pending: false });
export const useForm = () => useContext(Current);

type Props = {
  action: FormAction; children: ReactNode; className?: string;
  /** Values that go along without being shown. */
  send?: Record<string, string | number | null>;
  /** Keeps what was typed after saving, for pages that edit one record. */
  keep?: boolean;
  onDone?: (state: FormState) => void;
};

export function Form({ action, children, className, send, keep = false, onDone }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const closePopup = useClosePopup();
  const latest = useRef({ onDone, closePopup, keep });
  useEffect(() => { latest.current = { onDone, closePopup, keep }; });

  const [state, submit, pending] = useActionState<FormState, FormData | Unreadable>(async (before, sent) => {
    if (!(sent instanceof FormData)) return { turn: (before.turn ?? 0) + 1, errors: sent };
    const answer = await action(before, sent).catch((error): FormState => {
      unstable_rethrow(error);
      return { turn: (before.turn ?? 0) + 1, error: NO_ANSWER };
    });
    if (answer.done === undefined) return answer;
    // All of this happens now and not after rendering, because saving can take this very form off the page.
    if (answer.done) say(answer.done);
    if (!latest.current.keep) form.current?.reset();
    latest.current.onDone?.(answer);
    // An answer with something to read, such as a new password, stays open.
    if (answer.data === undefined) latest.current.closePopup?.();
    return answer;
  }, {});
  const [pressed, setPressed] = useState("");
  const [changedTurn, setChangedTurn] = useState(0);

  useEffect(() => {
    if (state.turn && state.done === undefined) form.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-form-error]")?.focus();
  }, [state]);

  return (
    <Current value={{ state, pending, pressed, changed: changedTurn === state.turn }}>
      <form
        ref={form} action={submit} noValidate className={className}
        onChange={() => setChangedTurn(state.turn ?? 0)} onClick={(event) => { if ((event.target as HTMLElement).closest("button[type=button]")) setChangedTurn(state.turn ?? 0); }}
        onSubmit={(event) => {
          // React would clear the fields after every answer, also when something has to be corrected.
          event.preventDefault();
          if (pending) return;
          const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          const sent = unreadable(event.currentTarget) ?? new FormData(event.currentTarget, button);
          setPressed(button?.value ?? "");
          startTransition(() => submit(sent));
        }}
      >
        {Object.entries(send ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value ?? ""} />)}
        {children}
      </form>
    </Current>
  );
}

/** A problem that belongs to no single field, or with `any` whichever there is, for a form that shows no fields. */
export function FormError({ name, any = false, className }: { name?: string; any?: boolean; className?: string }) {
  const { state, changed } = useForm();
  const message = any ? firstProblem(state) : name ? state.errors?.[name] : state.error;
  if (!message || changed) return null;
  return (
    <p role="alert" tabIndex={-1} data-form-error className={cn("flex gap-2 rounded-control bg-bad-wash px-3.5 py-2.5 text-[15px] text-bad outline-none", className)}>
      <WarningCircle size={20} weight="fill" className="mt-0.5 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

type SubmitProps = {
  children: ReactNode; look?: Parameters<typeof buttonClass>[0]; size?: Parameters<typeof buttonClass>[1]; className?: string;
  name?: string; value?: string;
};

export function Submit({ children, look, size, className, name, value = "" }: SubmitProps) {
  const { pending, pressed } = useForm();
  return (
    <button type="submit" name={name} value={value} aria-disabled={pending} className={buttonClass(look, size, className)}>
      {pending && pressed === value && <CircleNotch size={18} weight="bold" className="animate-spin motion-reduce:animate-none" aria-hidden />}
      {children}
    </button>
  );
}

/** One button that does one thing at once. */
export function ActionButton({ action, send, children, className, ...look }: { action: FormAction; send: Props["send"] } & SubmitProps) {
  return (
    <Form action={action} send={send} className={cn("inline-flex flex-col gap-2", className)}>
      <Submit {...look}>{children}</Submit>
      <FormError any />
    </Form>
  );
}
