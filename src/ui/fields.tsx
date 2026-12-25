"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";
import { useForm } from "./form";

type Shared = { name: string; label: ReactNode; hint?: ReactNode; className?: string };

const control = "w-full rounded-control border border-line-strong bg-sheet px-3 text-base text-ink outline-none transition-colors placeholder:text-soft/70 hover:border-ink/40 focus:border-pen focus:ring-3 focus:ring-pen/15 aria-invalid:border-bad aria-invalid:focus:ring-bad/15 disabled:bg-paper disabled:text-soft sm:text-[15px]";

/** The label, hint and problem around one control. */
function useField(name: string, hint: ReactNode) {
  const id = useId();
  const problem = useForm().state.errors?.[name];
  const about = [hint ? `${id}-hint` : "", problem ? `${id}-problem` : ""].filter(Boolean).join(" ") || undefined;
  return { id, problem, props: { id, name, "aria-invalid": problem ? true : undefined, "aria-describedby": about } };
}

function Frame({ id, label, hint, problem, className, children }: { id: string; label: ReactNode; hint?: ReactNode; problem?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {problem && <p id={`${id}-problem`} className="text-sm font-medium text-bad">{problem}</p>}
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}

export function TextField({ name, label, hint, className, before, ...rest }: Shared & { before?: string } & Omit<ComponentProps<"input">, "name" | "id">) {
  const { id, problem, props } = useField(name, hint);
  const input = <input type="text" autoComplete="off" {...rest} {...props} className={cn(control, "h-11", before && "pl-8")} />;
  return (
    <Frame id={id} label={label} hint={hint} problem={problem} className={className}>
      {before ? <span className="relative"><span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-soft">{before}</span>{input}</span> : input}
    </Frame>
  );
}

export const DateField = (props: Omit<ComponentProps<typeof TextField>, "type">) => <TextField {...props} type="date" />;
export const TimeField = (props: Omit<ComponentProps<typeof TextField>, "type">) => <TextField {...props} type="time" />;
export const PhoneField = (props: Omit<ComponentProps<typeof TextField>, "type">) => <TextField type="tel" inputMode="tel" {...props} />;
/** Rupees as text, so "12,500" can be typed the way people write it. */
export const MoneyField = (props: Omit<ComponentProps<typeof TextField>, "type">) => <TextField inputMode="decimal" before="₹" {...props} />;
export const NumberField = (props: Omit<ComponentProps<typeof TextField>, "type">) => <TextField inputMode="numeric" {...props} />;

export function TextArea({ name, label, hint, className, rows = 4, ...rest }: Shared & Omit<ComponentProps<"textarea">, "name" | "id">) {
  const { id, problem, props } = useField(name, hint);
  return (
    <Frame id={id} label={label} hint={hint} problem={problem} className={className}>
      <textarea rows={rows} {...rest} {...props} className={cn(control, "min-h-11 resize-y py-2.5 leading-normal")} />
    </Frame>
  );
}

export type Option = { value: string | number; label: string };

export function SelectField({ name, label, hint, className, options, empty, ...rest }: Shared & { options: readonly Option[]; empty?: string } & Omit<ComponentProps<"select">, "name" | "id">) {
  const { id, problem, props } = useField(name, hint);
  return (
    <Frame id={id} label={label} hint={hint} problem={problem} className={className}>
      <select {...rest} {...props} className={cn(control, "select h-11 pr-9")}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Frame>
  );
}

export function CheckField({ name, label, hint, className, value = "on", ...rest }: Shared & { value?: string } & Omit<ComponentProps<"input">, "name" | "id" | "type">) {
  const { id, problem, props } = useField(name, hint);
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex min-h-11 items-start gap-3 py-2.5 sm:min-h-0 sm:py-1">
        <input type="checkbox" value={value} {...rest} {...props} className="mt-0.5 size-5 shrink-0 cursor-pointer accent-pen" />
        <label htmlFor={id} className="cursor-pointer text-[15px] leading-6">{label}</label>
      </div>
      {problem && <p id={`${id}-problem`} className="pl-8 text-sm font-medium text-bad">{problem}</p>}
      {hint && <p id={`${id}-hint`} className="pl-8 text-sm text-soft">{hint}</p>}
    </div>
  );
}

/** A few choices, all visible. */
export function ChoiceField({ name, label, hint, className, options, defaultValue, onChange }: Shared & { options: readonly Option[]; defaultValue?: string | number; onChange?: (value: string) => void }) {
  const { id, problem } = useField(name, hint);
  return (
    <fieldset
      role="radiogroup" tabIndex={problem ? -1 : undefined} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem` : undefined}
      className={cn("flex min-w-0 flex-col gap-1.5 outline-none", className)}
    >
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-line-strong bg-sheet px-3.5 text-[15px] font-medium transition-colors select-none hover:border-ink/40 has-checked:border-pen has-checked:bg-pen-wash has-checked:text-pen has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pen sm:min-h-10">
            <input
              type="radio" name={name} value={option.value} defaultChecked={option.value === defaultValue}
              onChange={() => onChange?.(String(option.value))} className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {problem && <p id={`${id}-problem`} className="text-sm font-medium text-bad">{problem}</p>}
      {hint && <p className="text-sm text-soft">{hint}</p>}
    </fieldset>
  );
}
