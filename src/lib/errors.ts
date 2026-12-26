/** A problem the person can fix. Its message is shown to them as it is. */
export class UserError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
    this.name = "UserError";
  }
}

/** A mobile number belongs to someone with another name. The form shows a tick box to say it's the same person. */
export class KnownPersonError extends UserError {
  constructor(readonly person: { id: number; name: string }, field: string) {
    super(`This number belongs to ${person.name}. Tick the box if this is the same person, or correct the number.`, field);
  }
}

/** The record doesn't exist, or this person may not know that it does. */
export class NotFoundError extends Error {
  constructor() {
    super("Not found");
    this.name = "NotFoundError";
  }
}
