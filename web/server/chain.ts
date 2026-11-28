// Reads from the registry, and the relayer that submits signed requests to it.
//
// The relayer is an eth-native QoreChain account with its own ML-DSA-87 key. Like every account it
// can only send EVM transactions inside a window it opened with a hybrid-signed native message. Its
// window is scoped to the registry alone (allowed_targets = [registry]) with a small QOR cap, so a
// leaked relayer secp256k1 key could do nothing but submit requests the registry checks anyway.
import { StargateClient } from "@cosmjs/stargate";
import { qorechainTestnet } from "@qorechain/evm";
import { EthNativeSigner, deriveUnifiedAccount, fetchEvmWindow, openEvmWindowMsg, type UnifiedAccount } from "@qorechain/sdk";
import {
  createPublicClient,
  createWalletClient,
  decodeErrorResult,
  http,
  type Hex,
  BaseError,
  ContractFunctionRevertedError,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { CHAIN_ID, EVM_RPC, REGISTRY, REST, RPC } from "../src/lib/chain.js";
import { registryAbi } from "../src/lib/registryAbi.js";
import { relayerMnemonic } from "./env.js";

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

// ------------------------------------------------------------------ relayer

let cached: Promise<UnifiedAccount> | undefined;
const relayer = () => (cached ??= deriveUnifiedAccount(relayerMnemonic(), 0));

const WINDOW_BLOCKS = 17_280n; // the chain's maximum: about six hours on diana
const WINDOW_TXS = 1_000n;
const WINDOW_MAX_UQOR = 25_000_000n; // 25 QOR of fees at most, then it must be reopened deliberately
const NATIVE_FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

async function accountSequence(address: string) {
  const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

/** Make sure the relayer holds a live window scoped to the registry; open a fresh one if not. */
export async function ensureWindow(): Promise<{ opened?: string }> {
  const acc = await relayer();
  const w = await fetchEvmWindow({ rest: REST, address: acc.cosmos });
  const scopedToRegistry =
    w.allowedTargets.length === 1 && w.allowedTargets[0].toLowerCase() === REGISTRY.toLowerCase();
  if (w.found && w.live && scopedToRegistry && BigInt(w.remainingBlocks) > 40n && BigInt(w.remainingTxs) > 2n && BigInt(w.remainingValue) > 2_000_000n) {
    return {};
  }
  const msg = openEvmWindowMsg({
    sender: acc.cosmos,
    blocks: WINDOW_BLOCKS,
    maxTxs: WINDOW_TXS,
    maxValue: WINDOW_MAX_UQOR,
    allowedTargets: [REGISTRY],
  });
  const { accountNumber, sequence } = await accountSequence(acc.cosmos);
  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: REST });
  const transport = await StargateClient.connect(RPC);
  try {
    const res = await signer.signAndBroadcast(transport, { chainId: CHAIN_ID, accountNumber, sequence, fee: NATIVE_FEE, messages: [msg] });
    return { opened: res.transactionHash };
  } finally {
    transport.disconnect();
  }
}

export class RelayRefused extends Error {
  constructor(public refusal: number) {
    super(`refused: ${refusal}`);
  }
}

/** Submit issuePass / configureGate from the relayer and wait for the receipt. */
export async function relay(functionName: "issuePass" | "configureGate", args: readonly unknown[]): Promise<{ hash: Hex; block: bigint; windowTx?: string }> {
  const acc = await relayer();
  const pk = acc.privateKey as unknown as string | Uint8Array;
  const account = privateKeyToAccount(
    (typeof pk === "string" ? (pk.startsWith("0x") ? pk : `0x${pk}`) : `0x${Buffer.from(pk).toString("hex")}`) as Hex,
  );
  const win = await ensureWindow();
  const wallet = createWalletClient({ account, chain: qorechainTestnet, transport: http(EVM_RPC) });

  for (let attempt = 0; ; attempt++) {
    try {
      const { request } = await publicClient.simulateContract({
        account,
        address: REGISTRY,
        abi: registryAbi,
        functionName,
        args: args as never,
      });
      const gas = await publicClient.estimateContractGas({ account, address: REGISTRY, abi: registryAbi, functionName, args: args as never });
      const hash = await wallet.writeContract({ ...request, gas: (gas * 13n) / 10n });
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 45_000 });
      if (receipt.status !== "success") throw new Error(`the registry reverted ${hash}`);
      return { hash, block: receipt.blockNumber, windowTx: win.opened };
    } catch (err) {
      const refusal = refusalOf(err);
      if (refusal !== undefined) throw new RelayRefused(refusal);
      const text = String((err as Error)?.message ?? err);
      // Two requests racing for the same nonce: wait a block and go again.
      if (attempt < 2 && /nonce|already known|replacement/i.test(text)) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }
}

function refusalOf(err: unknown): number | undefined {
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError && reverted.data?.errorName === "Refused") {
      return Number(reverted.data.args?.[0]);
    }
    const raw = (err.walk((e) => typeof (e as { data?: unknown }).data === "string") as { data?: Hex } | null)?.data;
    if (raw) {
      try {
        const d = decodeErrorResult({ abi: registryAbi, data: raw });
        if (d.errorName === "Refused") return Number(d.args?.[0]);
      } catch {
        /* not ours */
      }
    }
  }
  return undefined;
}
