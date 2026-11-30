import { describe, expect, it } from "vitest";
import { Refusal, guarded, isSnowflake } from "./http.js";
import { stepStream } from "./stream.js";

const lines = async (r: Response) => (await r.text()).trim().split("\n").map((l) => JSON.parse(l));

describe("stepStream", () => {
  it("sends each step, then done, as NDJSON", async () => {
    const res = stepStream(async (emit) => {
      emit("offchain");
      emit("write", { windowTx: "ABC" });
      return { tx: "0x1", block: 5n };
    });
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");
    expect(await lines(res)).toEqual([{ step: "offchain" }, { step: "write", windowTx: "ABC" }, { step: "done", tx: "0x1", block: "5" }]);
  });

  it("reports a refusal at the step where it happened", async () => {
    const res = stepStream(async (emit) => {
      emit("dryrun");
      throw new Refusal("The key changed.", 422, "KeyChanged");
    });
    expect((await lines(res)).at(-1)).toEqual({ step: "error", at: "dryrun", error: "The key changed.", code: "KeyChanged" });
  });

  it("does not show internal errors as refusals", async () => {
    const res = stepStream(async () => {
      throw new Error("RPC exploded");
    });
    const last = (await lines(res)).at(-1);
    expect(last.error).toBe("Something went wrong on our side.");
    expect(last.code).toBeUndefined();
  });
});

describe("guarded and isSnowflake", () => {
  it("turns a Refusal into its status and message", async () => {
    const res = await guarded(async () => {
      throw new Refusal("Pick a role.", 400);
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Pick a role." });
  });

  it("recognises Discord ids only", () => {
    expect(isSnowflake("1576292141355897148")).toBe(true);
    for (const v of ["", "123", "15762921413558971480000", "0x1576292141355897148", 1576292141355897148]) expect(isSnowflake(v)).toBe(false);
  });
});
