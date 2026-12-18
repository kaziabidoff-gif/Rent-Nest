/** Kept free of database imports so pure modules (and their unit tests) can recognise auth errors. */
export class AuthServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
