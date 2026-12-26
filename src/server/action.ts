import "server-only";
import { revalidatePath } from "next/cache";
import { notFound, unstable_rethrow } from "next/navigation";
import { NotFoundError } from "@/lib/errors";
import { readForm, toState, type Fields, type FormState, type Values } from "@/lib/forms";
import { signedIn, type Context } from "./session";

type Answer<Data> = { done?: string; data?: Data } | void;

/**
  Turns a rule into something a form can send to. It finds out who is asking, reads the fields,
  and shows the problems a person can fix. The rule itself checks what they may do.
*/
export function action<F extends Fields, Data = undefined>(fields: F, run: (values: Values<F>, context: Context) => Promise<Answer<Data>>) {
  return async (before: FormState<Data>, form: FormData): Promise<FormState<Data>> => {
    const context = await signedIn();
    return answer(before, fields, form, (values) => run(values, context));
  };
}

/** The same for people who aren't signed in, such as the sign-in form. */
export function openAction<F extends Fields, Data = undefined>(fields: F, run: (values: Values<F>) => Promise<Answer<Data>>) {
  return async (before: FormState<Data>, form: FormData): Promise<FormState<Data>> => answer(before, fields, form, run);
}

async function answer<F extends Fields, Data>(
  before: FormState<Data>, fields: F, form: FormData, run: (values: Values<F>) => Promise<Answer<Data>>,
): Promise<FormState<Data>> {
  const turn = (Number(before?.turn) || 0) + 1;
  const { values, errors } = readForm(fields, form);
  if (errors) return { turn, errors };
  try {
    const result = await run(values);
    // Every page shows live data, so nothing the browser kept may stay old.
    revalidatePath("/", "layout");
    return { turn, done: "Saved.", ...result };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof NotFoundError) notFound();
    const state = toState(error);
    if (state) return { turn, error: state.error, errors: state.errors, person: state.person };
    console.error(error);
    return { turn, error: "That didn't save, and nothing was changed. Please try again." };
  }
}
