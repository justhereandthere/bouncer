// Newline-delimited JSON progress: each step the server really takes is sent as it finishes,
// so the page shows what is happening instead of a spinner.
import { Refusal } from "./http.js";

export type Emit = (step: string, data?: Record<string, unknown>) => void;

export function stepStream(run: (emit: Emit) => Promise<Record<string, unknown>>): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) =>
        controller.enqueue(enc.encode(JSON.stringify(o, (_k, v) => (typeof v === "bigint" ? v.toString() : v)) + "\n"));
      let current = "start";
      const emit: Emit = (step, data = {}) => {
        current = step;
        send({ step, ...data });
      };
      try {
        const done = await run(emit);
        send({ step: "done", ...done });
      } catch (err) {
        if (err instanceof Refusal) send({ step: "error", at: current, error: err.message, code: err.code });
        else {
          console.error(err);
          send({ step: "error", at: current, error: "Something went wrong on our side.", detail: String((err as Error)?.message ?? err).slice(0, 300) });
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
