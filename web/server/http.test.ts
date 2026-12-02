import { describe, expect, it, vi } from "vitest";
import { Refusal, guarded } from "./http.js";

describe("guarded", () => {
  it("shows a refusal as it is, with its status", async () => {
    const r = await guarded(async () => {
      throw new Refusal("Not yours", 403, "X");
    });
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: "Not yours", code: "X" });
  });
  it("never sends an internal error's text to the caller", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await guarded(async () => {
      throw new Error("Missing environment variable RELAYER_MNEMONIC");
    });
    expect(r.status).toBe(500);
    const body = await r.text();
    expect(body).not.toContain("RELAYER_MNEMONIC");
    expect(JSON.parse(body)).toEqual({ error: "Something went wrong on our side." });
    spy.mockRestore();
  });
});
