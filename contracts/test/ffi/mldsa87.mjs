// Real ML-DSA-87 (FIPS 204) for the Foundry tests, through @qorechain/pqc.
// Foundry calls it with vm.ffi; every answer is ABI-friendly hex on stdout.
//
//   node mldsa87.mjs pub    <seedHex>                -> 0x<2592-byte public key>
//   node mldsa87.mjs sign   <seedHex> <messageHex>   -> 0x<4627-byte signature>
//   node mldsa87.mjs verify <pubHex> <sigHex> <msgHex> -> 0x…01 or 0x…00 (abi bool)
import { mldsa87 } from "@qorechain/pqc";

const hex = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
const out = (b) => process.stdout.write("0x" + Buffer.from(b).toString("hex"));

const [cmd, a, b, c] = process.argv.slice(2);
if (cmd === "pub") {
  out(mldsa87.keygen(hex(a)).publicKey);
} else if (cmd === "sign") {
  out(mldsa87.sign(mldsa87.keygen(hex(a)).secretKey, hex(b)));
} else if (cmd === "verify") {
  const ok = mldsa87.verify(hex(a), hex(c), hex(b));
  process.stdout.write("0x" + (ok ? "1" : "0").padStart(64, "0"));
} else {
  process.stderr.write("usage: pub|sign|verify\n");
  process.exit(2);
}
