import type { z } from 'zod';
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'ERROR',
  ) {
    super(message);
  }
}
/** Checks what the user sent. Bad input becomes a clear 400 error. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data ?? {});
  if (r.success) return r.data;
  const i = r.error.issues[0];
  throw new HttpError(400, i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message, 'BAD_INPUT');
}
