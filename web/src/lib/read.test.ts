import { describe, expect, it } from "vitest";
import { REGISTRY, RELAYER_EVM, RELAYER_QOR, explorerAddress, explorerEvmTx, explorerTx } from "./chain.js";
import { toEvm, toQor } from "./read.js";

// Real pairs from this project: the same 20 bytes, encoded for each lane.
const PAIRS: [string, string][] = [
  [RELAYER_QOR, RELAYER_EVM.toLowerCase()],
  ["qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345", "0x68e5bc90e79fdb8a084b20161047939e1104950d"],
  ["qor1zcrfkpsshnplme9njkf4qx0fj2lywk3uy5sd2t", REGISTRY.toLowerCase()],
];

describe("one account, two encodings", () => {
  it.each(PAIRS)("%s is %s on the EVM lane", (qor, evm) => {
    expect(toEvm(qor)).toBe(evm);
  });

  it.each(PAIRS)("and back: %s", (qor, evm) => {
    expect(toQor(evm as `0x${string}`)).toBe(qor);
  });

  it("refuses a qor1 address with a broken checksum", () => {
    expect(() => toEvm("qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40346")).toThrow();
  });
});

describe("explorer links", () => {
  it("points native transactions at the testnet explorer, uppercased and without 0x", () => {
    expect(explorerTx("0xeff2e65c1a")).toBe("https://explore.qore.network/tx/EFF2E65C1A?network=testnet");
  });

  it("keeps EVM transaction hashes as they are", () => {
    expect(explorerEvmTx("0xc3d70787f9")).toBe("https://explore.qore.network/tx/0xc3d70787f9?network=testnet");
  });

  it("links addresses on the testnet", () => {
    expect(explorerAddress(RELAYER_QOR)).toBe(`https://explore.qore.network/address/${RELAYER_QOR}?network=testnet`);
  });
});
