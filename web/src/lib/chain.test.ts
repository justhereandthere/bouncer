import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REFUSALS, doorFundMemo } from "./chain.js";

describe("refusal reasons", () => {
  it("match BouncerRegistry.Refusal one for one, in order", () => {
    const sol = readFileSync(new URL("../../../contracts/src/BouncerRegistry.sol", import.meta.url), "utf8");
    const body = sol.match(/enum Refusal \{([\s\S]*?)\}/)![1];
    const names = body
      .split("\n")
      .map((l) => l.replace(/\/\/.*$/, "").trim().replace(/,$/, ""))
      .filter(Boolean);
    expect(REFUSALS.map((r) => r.code)).toEqual(names);
  });

  it("every reason tells the person what happened and what to do", () => {
    for (const r of REFUSALS) {
      expect(r.title.length).toBeGreaterThan(5);
      expect(r.detail.length).toBeGreaterThan(10);
    }
  });
});

describe("door fund memo", () => {
  it("names the server and the setup nonce, and fits QoreX's 256-byte memo", () => {
    const memo = doorFundMemo("1576292141355897148", "0xdd699484a5d4309f340afab67cb205baaed88de5f6acb69710c9d1fbe5fe2efb");
    expect(memo).toBe("Bouncer door fund · server 1576292141355897148 · setup dd699484a5d4");
    expect(new TextEncoder().encode(memo).length).toBeLessThanOrEqual(256);
  });
});
