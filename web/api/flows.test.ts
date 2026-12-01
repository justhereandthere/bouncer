import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RELAYER_QOR, doorFundMemo } from "../src/lib/chain.js";

const C = vi.hoisted(() => ({
  check: 0,
  relay: vi.fn(async () => ({ hash: "0xc3d7", block: 10923016n })),
  window: vi.fn(async () => ({})),
  verify: vi.fn(async () => ({ possessionProven: true })),
  inspect: vi.fn(),
  addRole: vi.fn(async () => {}),
  standing: [10, { account: "0x0000000000000000000000000000000000000000", keyHash: "0x", issuedAt: 0 }] as [number, { account: string; keyHash: string; issuedAt: number }],
}));
vi.mock("../server/reads.js", () => ({ standing: vi.fn(async () => C.standing) }));

vi.mock("../server/chain.js", () => ({
  passMessage: vi.fn(async () => "Bouncer door pass\n\n…"),
  setupMessage: vi.fn(async () => "Bouncer door setup\n\n…"),
  checkPass: vi.fn(async () => C.check),
  checkSetup: vi.fn(async () => C.check),
  gateOf: vi.fn(async () => ({ roleId: 1576292388723232849n })),
  ensureWindow: C.window,
  relay: C.relay,
  RelayRefused: class extends Error {},
}));
vi.mock("@qorechain/qoresign/network", () => ({ verifyMessageWithChain: C.verify, inspectTransaction: C.inspect }));
vi.mock("../server/discord.js", async (orig) => ({
  ...(await orig<typeof import("../server/discord.js")>()),
  addRole: C.addRole,
  assignableRoles: vi.fn(async () => ({ roles: [{ id: "1576292388723232849", name: "quantum-safe", color: 0, position: 1, managed: false, permissions: "0" }] })),
}));

import { issueTicket } from "../server/token.js";
import { POST as pass } from "./pass.js";
import { POST as setup } from "./setup.js";

const GUILD = "1576292141355897148";
const USER = "963498498781753395";
const SIGNER = "qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345";
const SIG = { signatureType: "ml-dsa-87-hybrid", classical: { keyType: "secp256k1", publicKey: "A", signature: "B" }, pq: { algorithmId: 1, signature: Buffer.from([1, 2, 3]).toString("base64") } };

beforeAll(() => {
  process.env.BOUNCER_SECRET = "flows";
});
beforeEach(() => {
  C.check = 0;
  for (const f of [C.relay, C.window, C.verify, C.inspect, C.addRole]) f.mockClear();
  C.verify.mockImplementation(async () => ({ possessionProven: true }));
  C.addRole.mockImplementation(async () => {});
});

const post = (fn: (r: Request) => Promise<Response>, body: object) =>
  fn(new Request("https://b.test/api", { method: "POST", body: JSON.stringify(body) }));
const last = async (r: Response) => (await r.text()).trim().split("\n").map((l) => JSON.parse(l)).at(-1);

describe("POST /api/pass", () => {
  const good = () => ({ t: issueTicket("pass", GUILD, USER), signer: SIGNER, signature: SIG });

  it("refuses a forged ticket before anything else", async () => {
    expect(await last(await post(pass, { ...good(), t: "x.y" }))).toMatchObject({ step: "error", code: "ticket" });
    expect(C.relay).not.toHaveBeenCalled();
  });

  it("refuses a signer that is not a qor1 address", async () => {
    expect(await last(await post(pass, { ...good(), signer: "0x68e5bc90e79fdb8a084b20161047939e1104950d" }))).toMatchObject({ step: "error" });
  });

  it("refuses a classical-only signature", async () => {
    expect(await last(await post(pass, { ...good(), signature: { ...SIG, signatureType: "secp256k1", pq: undefined } }))).toMatchObject({ code: "no-pq" });
  });

  it("explains an account with no ML-DSA-87 key", async () => {
    C.verify.mockImplementation(async () => {
      throw Object.assign(new Error("no key"), { code: "KEY_NOT_REGISTERED" });
    });
    expect(await last(await post(pass, good()))).toMatchObject({ at: "offchain", code: "NoKey" });
  });

  it("stops at the on-chain dry run and never relays a refused pass", async () => {
    C.check = 6;
    expect(await last(await post(pass, good()))).toMatchObject({ at: "dryrun", code: "BadSignature" });
    expect(C.relay).not.toHaveBeenCalled();
  });

  it("relays an accepted pass and grants the role", async () => {
    const end = await last(await post(pass, good()));
    expect(end).toMatchObject({ step: "done", tx: "0xc3d7", block: "10923016", role: { granted: true } });
    expect(C.relay).toHaveBeenCalledOnce();
    expect(C.addRole).toHaveBeenCalledWith(GUILD, USER, "1576292388723232849");
  });

  it("gives the role back without a transaction when the member already holds a standing pass for this account", async () => {
    C.relay.mockClear();
    C.standing = [0, { account: "0x68e5bc90e79fdb8a084b20161047939e1104950d", keyHash: "0x", issuedAt: 1 }];
    const end = await last(await post(pass, good()));
    expect(end).toMatchObject({ step: "done", already: true, role: { granted: true } });
    expect(C.relay).not.toHaveBeenCalled();
    C.standing = [10, { account: "0x0000000000000000000000000000000000000000", keyHash: "0x", issuedAt: 0 }];
  });

  it("relays a new pass when the standing one belongs to another account", async () => {
    C.relay.mockClear();
    C.standing = [0, { account: "0x2525648ec47b2dc75dc195ea2aa4148deefa5a42", keyHash: "0x", issuedAt: 1 }];
    await last(await post(pass, good()));
    expect(C.relay).toHaveBeenCalledOnce();
    C.standing = [10, { account: "0x0000000000000000000000000000000000000000", keyHash: "0x", issuedAt: 0 }];
  });

  it("keeps the pass but explains Discord's role hierarchy when the role cannot be added", async () => {
    const { DiscordError } = await import("../server/discord.js");
    C.addRole.mockImplementation(async () => {
      throw new DiscordError(403, 50013, "Missing Permissions");
    });
    const end = await last(await post(pass, good()));
    expect(end.role.granted).toBe(false);
    expect(end.role.problem).toMatch(/drag Bouncer's role above/);
  });
});

describe("POST /api/setup", () => {
  const base = () => ({ t: issueTicket("setup", GUILD, USER), signer: SIGNER, roleId: "1576292388723232849", minQor: 1 });
  const nonceOf = (t: string) => JSON.parse(Buffer.from(t.split(".")[0], "base64url").toString()).n as string;
  const fund = (over: Partial<{ tier: string; verified: boolean; signer: string; memo: string; amount: string; to: string }> = {}, t = "") => ({
    code: 0,
    tier: over.tier ?? "pqc",
    pqLayer: { present: true, verified: over.verified ?? true },
    signer: { address: over.signer ?? SIGNER },
    memo: over.memo ?? doorFundMemo(GUILD, nonceOf(t)),
    messages: [
      {
        typeUrl: "/cosmos.bank.v1beta1.MsgSend",
        value: Buffer.from(
          MsgSend.encode(MsgSend.fromPartial({ fromAddress: SIGNER, toAddress: over.to ?? RELAYER_QOR, amount: [{ denom: "uqor", amount: over.amount ?? "500000" }] })).finish(),
        ).toString("base64"),
      },
    ],
  });

  it("previews the exact text and the door-fund memo", async () => {
    const b = base();
    const r = await post(setup, { ...b, preview: true });
    expect(await r.json()).toEqual({ text: "Bouncer door setup\n\n…", memo: doorFundMemo(GUILD, nonceOf(b.t)) });
  });

  it("refuses a role Bouncer cannot hand out", async () => {
    const r = await post(setup, { ...base(), roleId: "1576292388723232850", preview: true });
    expect(r.status).toBe(409);
  });

  it.each([-1, 1.5, 2_000_000])("refuses a minimum of %s QOR", async (minQor) => {
    expect((await post(setup, { ...base(), minQor, preview: true })).status).toBe(400);
  });

  it.each([
    ["a classical-only transfer", { tier: "classical" }, /verified ML-DSA-87/],
    ["an unverified post-quantum layer", { verified: false }, /verified ML-DSA-87/],
    ["someone else's transfer", { signer: "qor1c04psljul52dc7u0jq283s5yh2aylclp3skwda" }, /must come from the account/],
    ["a memo for another setup", { memo: "Bouncer door fund · server 1 · setup 000000000000" }, /memo does not name/],
    ["less than 0.5 QOR", { amount: "499999" }, /smaller than 0.5 QOR/],
    ["a transfer to someone other than the relayer", { to: SIGNER }, /smaller than 0.5 QOR/],
  ])("refuses %s as the door fund", async (_what, over, msg) => {
    const b = base();
    C.inspect.mockResolvedValueOnce(fund(over, b.t));
    const end = await last(await post(setup, { ...b, signature: SIG, fundTx: "EFF2E65C1A403AEE3ADFE18FF19DA92D4899493789037FD0D3991F4C0BA69355" }));
    expect(end).toMatchObject({ step: "error", at: "fund" });
    expect(end.error).toMatch(msg);
    expect(C.relay).not.toHaveBeenCalled();
  });

  it("opens the door when the signature and the door fund both check out", async () => {
    const b = base();
    C.inspect.mockResolvedValueOnce(fund({}, b.t));
    const end = await last(await post(setup, { ...b, signature: SIG, fundTx: "EFF2E65C1A403AEE3ADFE18FF19DA92D4899493789037FD0D3991F4C0BA69355" }));
    expect(end).toMatchObject({ step: "done", tx: "0xc3d7" });
    expect(C.relay).toHaveBeenCalledWith("configureGate", expect.any(Array));
  });
});
