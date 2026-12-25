/** A problem the person can fix. Its message is shown to them as it is. */
export class UserError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
    this.name = "UserError";
  }
}

/** The record doesn't exist, or this person may not know that it does. */
export class NotFoundError extends Error {
  constructor() {
    super("Not found");
    this.name = "NotFoundError";
  }
}
