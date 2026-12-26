"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { FormState } from "@/lib/forms";
import { Arrow, BOOK } from "./book-link";
import { bookDemoClass } from "./public-actions";

type Choice = { id: number; name: string };
type Props = { classes: string[]; courses: Choice[]; branches: Choice[] };

const NO_ANSWER = "The connection dropped, so we may not have your request. Please send it again.";

/** Asks for a demo class. After it is sent, a parent can start again for another child. */
export function BookingForm(props: Props) {
  const [child, setChild] = useState(1);
  return <Request key={child} {...props} again={child > 1} onAgain={() => setChild(child + 1)} />;
}

function Request({ classes, courses, branches, again, onAgain }: Props & { again: boolean; onAgain: () => void }) {
  // Until the page's scripts have loaded the browser sends the form by itself, and the answer comes back here.
  const [posted, post] = useActionState(bookDemoClass, {});
  const [answer, send, sending] = useActionState(async (before: FormState<undefined>, form: FormData): Promise<FormState<undefined>> => (
    bookDemoClass(before, form).catch((error) => {
      unstable_rethrow(error);
      return { turn: (before.turn ?? 0) + 1, error: NO_ANSWER };
    })
  ), {});
  const state = answer.turn ? answer : posted;
  const box = useRef<HTMLDivElement>(null);

  // The button that opened this form is gone, so the first field takes over.
  useEffect(() => { if (again) box.current?.querySelector("input")?.focus(); }, [again]);
  useEffect(() => {
    if (!state.turn || !box.current) return;
    // The design kit shows and hides the lines under the fields itself, so an answer is written there the same way.
    for (const [name, message] of Object.entries(state.errors ?? {})) {
      const line = document.getElementById(`book-${name}-error`);
      if (!line) continue;
      line.textContent = message;
      line.hidden = false;
      document.getElementById(`book-${name}`)?.setAttribute("aria-invalid", "true");
    }
    box.current.querySelector<HTMLElement>("[aria-invalid=true], [data-answer]")?.focus();
  }, [state]);

  if (state.done) {
    return (
      <div ref={box} className="booking booking--sent">
        <p className="t-lead" data-answer="" tabIndex={-1}>{state.done}</p>
        <button type="button" className="btn btn--secondary" onClick={onAgain}>Book for another child</button>
      </div>
    );
  }
  const problem = (name: string) => state.errors?.[name];
  return (
    <div ref={box} className="booking">
      <form
        className="form" action={post}
        onSubmit={(event) => {
          // The kit stops the form when a field is empty. Otherwise it is sent from here, which keeps what was typed.
          if (event.defaultPrevented) return;
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (!sending) startTransition(() => send(form));
        }}
      >
        <Field name="studentName" label="Student's name" missing="Write the student's name." problem={problem("studentName")}>
          {(field) => <input {...field} autoComplete="off" maxLength={80} required />}
        </Field>
        <Field name="classLevel" label="Class" missing="Pick the class." problem={problem("classLevel")}>
          {(field) => (
            <select {...field} defaultValue="" required>
              <option value="" disabled>Pick one</option>
              {[...classes, "Another class"].map((name) => <option key={name}>{name}</option>)}
            </select>
          )}
        </Field>
        <Field name="parentName" label="Your name" missing="Write your name." problem={problem("parentName")}>
          {(field) => <input {...field} autoComplete="name" maxLength={80} required />}
        </Field>
        <Field name="phone" label="Mobile number" missing="Write a 10-digit mobile number." problem={problem("phone")}>
          {(field) => <input {...field} type="tel" autoComplete="tel" maxLength={20} pattern="[+0-9 \-]{10,20}" required />}
        </Field>
        {courses.length > 0 && (
          <Field name="courseId" label="Course" problem={problem("courseId")} full={branches.length < 2}>
            {(field) => (
              <select {...field} defaultValue="">
                <option value="">Not sure yet</option>
                {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
              </select>
            )}
          </Field>
        )}
        {branches.length > 1 && (
          <Field name="branchId" label="Branch" missing="Pick a branch." problem={problem("branchId")} full={!courses.length}>
            {(field) => (
              <select {...field} defaultValue="" required>
                <option value="" disabled>Pick one</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            )}
          </Field>
        )}
        <Field name="message" label="Message for the office, if you like" problem={problem("message")} full>
          {(field) => <textarea {...field} rows={2} maxLength={500} />}
        </Field>
        <div className="sr-only" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <div className="btn-row"><button className="btn btn--primary" type="submit" aria-disabled={sending}>{sending ? "Sending" : BOOK}<Arrow /></button></div>
        <p className="form__status" role="status" data-form-status="" />
        {state.error && <p key={state.turn} className="field__error" role="alert" data-answer="" tabIndex={-1}>{state.error}</p>}
        <p className="t-small">We use these details only to call you about classes. <a className="in-text" href="/privacy">What we keep</a></p>
      </form>
    </div>
  );
}

type FieldProps = Pick<ComponentProps<"input">, "id" | "name" | "aria-describedby" | "aria-invalid">;

function Field({ name, label, missing, problem, full, children }: {
  name: string; label: string; missing?: string; problem?: string; full?: boolean; children: (field: FieldProps) => ReactNode;
}) {
  const line = `book-${name}-error`;
  return (
    <div className={full ? "field field--full" : "field"}>
      <label htmlFor={`book-${name}`}>{label}</label>
      {children({ id: `book-${name}`, name, "aria-describedby": line, "aria-invalid": problem ? true : undefined })}
      <p className="field__error" id={line} hidden={!problem}>{problem ?? missing}</p>
    </div>
  );
}
