export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

/** A refusal the person can act on: shown as is on the page. */
export class Refusal extends Error {
  constructor(
    message: string,
    public status = 400,
    public code?: string,
  ) {
    super(message);
  }
}

export async function guarded(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Refusal) return json({ error: err.message, code: err.code }, err.status);
    // The details stay in the server log: an anonymous caller learns nothing about the setup from an error.
    console.error(err);
    return json({ error: "Something went wrong on our side." }, 500);
  }
}

export const isSnowflake = (s: unknown): s is string => typeof s === "string" && /^\d{17,20}$/.test(s);
