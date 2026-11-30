import { afterEach, describe, expect, it, vi } from "vitest";
import { runSteps, type StepState } from "./steps.js";

/** A fetch that answers with the given NDJSON lines, split across awkward chunk boundaries. */
function serve(lines: object[]) {
  const text = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < text.length; i += 7) c.enqueue(enc.encode(text.slice(i, i + 7)));
      c.close();
    },
  });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
}

afterEach(() => vi.unstubAllGlobals());

describe("streamed progress", () => {
  it("marks each step done when the next one starts, and returns the final line", async () => {
    serve([{ step: "offchain" }, { step: "dryrun" }, { step: "write" }, { step: "done", tx: "0xabc", block: "10923016" }]);
    const seen: Record<string, StepState>[] = [];
    const end = await runSteps("/api/pass", {}, (p) => seen.push(p));
    expect(end).toMatchObject({ step: "done", tx: "0xabc" });
    expect(seen.at(-1)).toEqual({ offchain: { s: "ok" }, dryrun: { s: "ok" }, write: { s: "ok" } });
    expect(seen[0]).toEqual({ offchain: { s: "run" } });
  });

  it("marks the step that was refused and returns the refusal", async () => {
    serve([{ step: "offchain" }, { step: "dryrun" }, { step: "error", at: "dryrun", error: "The ML-DSA-87 signature does not verify", code: "BadSignature" }]);
    let last: Record<string, StepState> = {};
    const end = await runSteps("/api/pass", {}, (p) => (last = p));
    expect(end).toMatchObject({ step: "error", code: "BadSignature" });
    expect(last).toEqual({ offchain: { s: "ok" }, dryrun: { s: "bad" } });
  });

  it("reports a network failure instead of hanging", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    const end = await runSteps("/api/pass", {}, () => {});
    expect(end).toMatchObject({ step: "error" });
  });

  it("reports a stream that closes before the server finished", async () => {
    serve([{ step: "offchain" }]);
    const end = await runSteps("/api/pass", {}, () => {});
    expect(end).toMatchObject({ step: "error", error: "The connection closed early." });
  });
});
