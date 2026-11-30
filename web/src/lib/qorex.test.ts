import { afterEach, describe, expect, it, vi } from "vitest";
import { WalletProblem, connect, signText } from "./qorex.js";

const hybrid = { signatureType: "ml-dsa-87-hybrid", classical: { keyType: "secp256k1", publicKey: "A", signature: "B" }, pq: { algorithmId: 1, signature: "C" } };

/** A stand-in for window.qorex.native; QoreX always exposes getKey and signDirect. */
function install(native: Record<string, unknown> | undefined) {
  const base = { addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true };
  vi.stubGlobal("window", native ? { ...base, qorex: { native: { getKey: vi.fn(), signDirect: vi.fn(), ...native } } } : base);
}

afterEach(() => vi.unstubAllGlobals());

describe("connecting QoreX", () => {
  it("says QoreX is missing when nothing is injected", async () => {
    install(undefined);
    await expect(connect()).rejects.toMatchObject({ kind: "missing" });
  }, 4000);

  it("asks for an update when the wallet cannot sign messages", async () => {
    install({ capabilities: ["signAndBroadcast"], enable: vi.fn(), getKey: vi.fn() });
    await expect(connect()).rejects.toMatchObject({ kind: "outdated" });
  });

  it("returns the account on the testnet", async () => {
    const native = {
      capabilities: ["signAndBroadcast", "signArbitrary"],
      signArbitrary: vi.fn(),
      enable: vi.fn(async () => null),
      getKey: vi.fn(async () => ({ bech32Address: "qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345" })),
    };
    install(native);
    const r = await connect();
    expect(r.address).toBe("qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345");
    expect(native.enable).toHaveBeenCalledWith("qorechain-diana");
  });

  it("explains how to switch to the testnet when QoreX is on mainnet", async () => {
    install({
      capabilities: ["signArbitrary"],
      signArbitrary: vi.fn(),
      enable: vi.fn(async () => {
        throw new Error("chain id mismatch: wallet is on qorechain-vladi");
      }),
      getKey: vi.fn(),
    });
    await expect(connect()).rejects.toMatchObject({ kind: "network" });
  });
});

describe("signing", () => {
  it("accepts a hybrid ML-DSA-87 signature", async () => {
    const native = { signArbitrary: vi.fn(async () => hybrid) };
    await expect(signText(native as never, "qor1x", "text")).resolves.toEqual(hybrid);
    expect(native.signArbitrary).toHaveBeenCalledWith("qorechain-diana", "qor1x", "text");
  });

  it("refuses a classical-only signature", async () => {
    const native = { signArbitrary: vi.fn(async () => ({ ...hybrid, signatureType: "secp256k1", pq: undefined })) };
    await expect(signText(native as never, "qor1x", "text")).rejects.toBeInstanceOf(WalletProblem);
  });

  it("reports a declined request as declined", async () => {
    const native = {
      signArbitrary: vi.fn(async () => {
        throw Object.assign(new Error("QoreX: signature rejected"), { code: 4001 });
      }),
    };
    await expect(signText(native as never, "qor1x", "text")).rejects.toMatchObject({ kind: "rejected" });
  });
});
