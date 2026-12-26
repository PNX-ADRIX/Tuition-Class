import { isDate, isTime } from "@/lib/dates";
import { KnownPersonError, UserError } from "@/lib/errors";
import { parseRupees } from "@/lib/money";

/** What a form gets back after it was sent. Empty means nothing has happened yet. */
export type FormState<Data = unknown> = {
  /** Counts up with every answer, so the same message twice is still noticed. */
  turn?: number;
  done?: string;
  error?: string;
  errors?: Record<string, string>;
  /** Who a mobile number belongs to, when the form has to ask whether it's the same person. */
  person?: { id: number; name: string };
  data?: Data;
};

/** Reads one field. Problems are thrown as a UserError in words the person can act on. */
type Field<T> = (values: FormDataEntryValue[]) => T;
/** One value for each student: "mark-12" and "mark-15" are read as { 12: …, 15: … }. */
type Each<T> = { each: Field<T> };
export type Fields = Record<string, Field<unknown> | Each<unknown>>;
export type Values<F extends Fields> = { [K in keyof F]: F[K] extends Each<infer T> ? Record<number, T> : F[K] extends Field<infer T> ? T : never };

/** Reads only the fields named here. Anything else a browser sends is ignored. */
export function readForm<F extends Fields>(fields: F, form: FormData): { values: Values<F>; errors?: undefined } | { values?: undefined; errors: Record<string, string> } {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  const readOne = (name: string, field: Field<unknown>, keep: (value: unknown) => void) => {
    try {
      keep(field(form.getAll(name)));
    } catch (error) {
      if (!(error instanceof UserError)) throw error;
      errors[name] = error.message;
    }
  };
  for (const [name, field] of Object.entries(fields)) {
    if (typeof field === "function") {
      readOne(name, field, (value) => { values[name] = value; });
      continue;
    }
    const group: Record<number, unknown> = {};
    values[name] = group;
    for (const key of new Set(form.keys())) {
      const number = key.startsWith(`${name}-`) ? toId(key.slice(name.length + 1)) : null;
      if (number !== null) readOne(key, field.each, (value) => { group[number] = value; });
    }
  }
  return Object.keys(errors).length ? { errors } : { values: values as Values<F> };
}

/** Problems the person can fix. Anything else is null, for the caller to deal with. */
export function toState(error: unknown): FormState | null {
  if (!(error instanceof UserError)) return null;
  const state = error.field ? { errors: { [error.field]: error.message } } : { error: error.message };
  return error instanceof KnownPersonError ? { ...state, person: error.person } : state;
}

/** For a button, which has no fields to show a field's problem at. */
export const firstProblem = (state: FormState): string | undefined => state.error ?? Object.values(state.errors ?? {})[0];

/* ---------- Fields ---------- */

const FROM_LIST = "Pick one from the list.";

const text = (values: FormDataEntryValue[]) => {
  const last = values.at(-1);
  return typeof last === "string" ? last.trim() : "";
};

/** Text that may be left empty. */
export const words = (max = 2000): Field<string> => (values) => {
  const value = text(values);
  if (value.length > max) throw new UserError(`Keep this to ${max} characters.`);
  return value;
};

/** Text that has to be there. */
export const needed = (message: string, max = 200): Field<string> => (values) => {
  const value = words(max)(values);
  if (!value) throw new UserError(message);
  return value;
};

/** Passwords keep their spaces. */
export const secret = (message: string): Field<string> => (values) => {
  const last = values.at(-1);
  if (typeof last !== "string" || !last) throw new UserError(message);
  return last.slice(0, 200);
};

const toId = (value: string) => (/^[1-9]\d{0,8}$/.test(value) ? Number(value) : null);

export const id = (message: string = FROM_LIST): Field<number> => (values) => {
  const value = toId(text(values));
  if (value === null) throw new UserError(message);
  return value;
};

export const maybeId: Field<number | null> = (values) => (text(values) ? id()(values) : null);

export const day = (message = "Pick a date."): Field<string> => (values) => {
  const value = text(values);
  if (!isDate(value)) throw new UserError(message);
  return value;
};

export const maybeDay: Field<string | null> = (values) => (text(values) ? day()(values) : null);

export const clock = (message: string): Field<string> => (values) => {
  const value = text(values);
  if (!isTime(value)) throw new UserError(message);
  return value;
};

/** An amount in rupees, as paise. */
export const rupees = (message: string): Field<number> => (values) => {
  const value = parseRupees(text(values));
  if (value === null) throw new UserError(message);
  return value;
};

/** An amount that may be left empty, which means ₹0. */
export const maybeRupees: Field<number> = (values) => (text(values) ? rupees("Write an amount, like 1500.")(values) : 0);

/** A test mark. An empty box means it isn't written yet. */
export const maybeScore: Field<number | null> = (values) => {
  const value = text(values);
  if (!value) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(value)) throw new UserError("Write a number, like 42 or 42.5.");
  return Number(value);
};

export const each = <T>(field: Field<T>): Each<T> => ({ each: field });

export const whole = (message: string, min: number, max: number): Field<number> => (values) => {
  const value = text(values);
  if (!/^-?\d{1,9}$/.test(value)) throw new UserError(message);
  if (Number(value) < min || Number(value) > max) throw new UserError(`Write a number from ${min} to ${max}.`);
  return Number(value);
};

export const maybeWhole = (min: number, max: number): Field<number | null> => (values) =>
  (text(values) ? whole(`Write a number from ${min} to ${max}.`, min, max)(values) : null);

export const tick: Field<boolean> = (values) => text(values) !== "";

export const choice = <const T extends string>(options: readonly T[], message = FROM_LIST): Field<T> => (values) => {
  const value = text(values);
  if (!(options as readonly string[]).includes(value)) throw new UserError(message);
  return value as T;
};

export const choices = <const T extends string>(options: readonly T[]): Field<T[]> => (values) =>
  values.map((value) => choice(options)([value]));

/** One uploaded file. Browsers send an empty one when nothing was picked. */
export const upload = (message: string): Field<File> => (values) => {
  const file = values.at(-1);
  if (!(file instanceof File) || file.size === 0) throw new UserError(message);
  return file;
};
