// Reads straight from the chain in the browser. The EVM JSON-RPC answers CORS, so nothing
// here goes through our server: the page checks the registry itself.
import { qorechainTestnet } from "@qorechain/evm";
import { bech32 } from "@scure/base";
import { bytesToHex, createPublicClient, hexToBytes, http, parseAbiItem, type Hex } from "viem";
import { EVM_RPC, PQC_STATUS, REGISTRY } from "./chain.js";
import { registryAbi } from "./registryAbi.js";

export const client = createPublicClient({ chain: qorechainTestnet, transport: http(EVM_RPC, { batch: true, retryCount: 2 }) });

export const toEvm = (qor: string): Hex => bytesToHex(bech32.decodeToBytes(qor).bytes);
export const toQor = (hex: Hex) => bech32.encode("qor", bech32.toWords(hexToBytes(hex)));

const reg = <T,>(functionName: string, args: readonly unknown[] = []) =>
  client.readContract({ address: REGISTRY, abi: registryAbi, functionName: functionName as never, args: args as never }) as Promise<T>;

export type PassRequest = { guild: bigint; user: bigint; account: Hex; nonce: Hex; expiry: bigint };
export type Gate = { admin: Hex; roleId: bigint; minQor: number; passes: number; updatedAt: number };
export type Pass = { account: Hex; keyHash: Hex; issuedAt: number };

export const passMessage = (r: PassRequest) => reg<string>("passMessage", [r]);
export const checkPass = (r: PassRequest, sig: Hex) => reg<number>("checkPass", [r, sig]);
export const verifyPassSignature = (r: PassRequest, sig: Hex) => reg<number>("verifyPassSignature", [r, sig]);
export const gateOf = (g: bigint) => reg<Gate>("gateOf", [g]);
export const standing = (g: bigint, u: bigint) => reg<readonly [number, Pass]>("standing", [g, u]);
export const guildCount = () => reg<bigint>("guildCount");
export const guildAt = (i: bigint) => reg<bigint>("guildAt", [i]);
export const memberCount = (g: bigint) => reg<bigint>("memberCount", [g]);
export const members = (g: bigint, off: bigint, lim: bigint) => reg<readonly bigint[]>("members", [g, off, lim]);

const pqcAbi = [
  {
    type: "function",
    name: "pqcKeyStatus",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [
      { name: "registered", type: "bool" },
      { name: "algorithmId", type: "uint8" },
      { name: "pubkey", type: "bytes" },
      { name: "possessionProven", type: "bool" },
    ],
  },
] as const;

/** The account's ML-DSA-87 key, read from the pqcKeyStatus precompile (0x…0a02). */
export async function keyStatus(account: Hex) {
  const [registered, algorithmId, pubkey, proven] = await client.readContract({
    address: PQC_STATUS,
    abi: pqcAbi,
    functionName: "pqcKeyStatus",
    args: [account],
  });
  return { registered, algorithmId, pubkey, proven };
}

export const balance = (account: Hex) => client.getBalance({ address: account });

const passIssued = parseAbiItem(
  "event PassIssued(uint64 indexed guild, uint64 indexed user, address indexed account, bytes32 keyHash, bytes32 nonce)",
);

/** The registry was deployed at this height; no event of ours is older. */
export const REGISTRY_FROM_BLOCK = 10_922_165n;

/**
 * Find the transaction that issued a pass. The RPC answers logs for at most 10,000 blocks per
 * query, so start from the block whose time matches issuedAt (about 1.3 s per block on diana)
 * and widen outwards.
 */
export async function findPassTx(guild: bigint, user: bigint, issuedAt: number) {
  const head = await client.getBlock();
  const guess = head.number - BigInt(Math.max(0, Math.round((Number(head.timestamp) - issuedAt) / 1.3)));
  for (const span of [4_000n, 9_000n]) {
    for (const centre of [guess, guess - span, guess + span]) {
      let from = centre - span / 2n;
      let to = centre + span / 2n;
      if (from < REGISTRY_FROM_BLOCK) from = REGISTRY_FROM_BLOCK;
      if (to > head.number) to = head.number;
      if (to < from) continue;
      const logs = await client
        .getLogs({ address: REGISTRY, event: passIssued, args: { guild, user }, fromBlock: from, toBlock: to })
        .catch(() => []);
      const hit = logs.reverse()[0];
      if (hit) return { tx: hit.transactionHash, block: hit.blockNumber, nonce: hit.args.nonce as Hex };
    }
  }
  return undefined;
}

export type DoorRow = { guild: bigint; gate: Gate };
export type PassRow = { guild: bigint; user: bigint; why: number; pass: Pass };

/** Every door and every pass, straight from the registry's own lists (batched eth_calls). */
export async function census(): Promise<{ doors: DoorRow[]; passes: PassRow[] }> {
  const n = Number(await guildCount());
  const guilds = await Promise.all(Array.from({ length: n }, (_, i) => guildAt(BigInt(i))));
  const doors = await Promise.all(guilds.map(async (g) => ({ guild: g, gate: await gateOf(g) })));
  const passes: PassRow[] = [];
  for (const g of guilds) {
    const count = await memberCount(g);
    const users = count ? await members(g, 0n, count > 200n ? 200n : count) : [];
    const rows = await Promise.all(users.map(async (u) => {
      const [why, pass] = await standing(g, u);
      return { guild: g, user: u, why, pass };
    }));
    passes.push(...rows.filter((r) => r.pass.account !== "0x0000000000000000000000000000000000000000"));
  }
  passes.sort((a, b) => b.pass.issuedAt - a.pass.issuedAt);
  return { doors, passes };
}
