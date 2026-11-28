export type StepState = { s: "run" | "ok" | "bad"; meta?: string };

/**
 * POST and read the server's newline-delimited progress. Each line names the step the server
 * has just started; the previous one is then complete. Returns the final line (done or error).
 */
export async function runSteps(
  url: string,
  body: unknown,
  onProgress: (p: Record<string, StepState>) => void,
): Promise<Record<string, unknown>> {
  const state: Record<string, StepState> = {};
  let last: string | null = null;
  const push = () => onProgress({ ...state });
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    return { step: "error", error: "Could not reach Bouncer. Check your connection and try again." };
  }
  if (!res.body) return { step: "error", error: "Bouncer sent nothing back." };
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let final: Record<string, unknown> = { step: "error", error: "The connection closed early." };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line) as Record<string, unknown> & { step: string };
      if (msg.step === "done") {
        if (last) state[last] = { ...state[last], s: "ok" };
        final = msg;
      } else if (msg.step === "error") {
        const at = (msg.at as string) ?? last;
        if (at) state[at] = { s: "bad" };
        final = msg;
      } else {
        if (last) state[last] = { ...state[last], s: "ok" };
        state[msg.step] = { s: "run", meta: typeof msg.tx === "string" ? msg.tx : undefined };
        last = msg.step;
      }
      push();
    }
  }
  return final;
}
