// Read-only access to the registry. Kept apart from the relayer so the Discord, session and door
// functions bundle viem alone (no SDK, no cosmjs) and start fast: Discord allows 3 seconds.
import { qorechainTestnet } from "@qorechain/evm";
import { createPublicClient, http, type Hex } from "viem";
import { EVM_RPC, REGISTRY } from "../src/lib/chain.js";
import { registryAbi } from "../src/lib/registryAbi.js";

export const publicClient = createPublicClient({ chain: qorechainTestnet, transport: http(EVM_RPC, { retryCount: 2 }) });

export type PassRequest = { guild: bigint; user: bigint; account: Hex; nonce: Hex; expiry: bigint };
export type SetupRequest = { guild: bigint; roleId: bigint; minQor: number; account: Hex; nonce: Hex; expiry: bigint };

const read = <T>(functionName: string, args: readonly unknown[]) =>
  publicClient.readContract({ address: REGISTRY, abi: registryAbi, functionName: functionName as never, args: args as never }) as Promise<T>;

export const passMessage = (r: PassRequest) => read<string>("passMessage", [r]);
export const setupMessage = (s: SetupRequest) => read<string>("setupMessage", [s]);
export const checkPass = (r: PassRequest, sig: Hex) => read<number>("checkPass", [r, sig]);
export const checkSetup = (s: SetupRequest, sig: Hex) => read<number>("checkSetup", [s, sig]);
export type Gate = { admin: Hex; roleId: bigint; minQor: number; passes: number; updatedAt: number };
export const gateOf = (guild: bigint) => read<Gate>("gateOf", [guild]);
export const standing = (guild: bigint, user: bigint) =>
  read<readonly [number, { account: Hex; keyHash: Hex; issuedAt: number }]>("standing", [guild, user]);
export const guildCount = () => read<bigint>("guildCount", []);
export const guildAt = (i: bigint) => read<bigint>("guildAt", [i]);
export const memberCount = (guild: bigint) => read<bigint>("memberCount", [guild]);
export const membersPage = (guild: bigint, offset: bigint, limit: bigint) => read<readonly bigint[]>("members", [guild, offset, limit]);

