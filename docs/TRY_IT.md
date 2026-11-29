# Try Bouncer in two minutes

Everything below runs on the QoreChain **diana testnet** with test QOR. Nothing costs real money.

## Before you start

1. Install [QoreX](https://chromewebstore.google.com/detail/qorex/cflpnggbnnifibblifgbeobogdpfjpcg).
2. Switch it to the testnet: click the version number at the bottom of the QoreX popup **seven times** to turn on
   Developer mode, then choose **Switch to testnet (diana)**.
3. Get test QOR from the [fest faucet](https://build.qorechain.io/start) (the demo door asks for 1 QOR).

## As a member (about one minute)

1. Join the demo server [Q-Day Lounge](https://discord.gg/GW8wShTgJv) and type `/verify` in `#start-here`.
2. Open the private link Bouncer sends you and press **Connect QoreX**.
3. The page reads your account from the chain. If it has no ML-DSA-87 key yet, press **Register my key**
   (QoreX registers it with a 1 uqor self-send).
4. Press **Sign with QoreX**. Watch the checks run: QoreSign off chain, `pqcVerify` on chain, the relayer's
   scoped window, `issuePass`, the role.
5. Back in Discord you hold `@quantum-safe`. `/status` re-checks your pass on chain at any time.

## Try to cheat (about thirty seconds)

Open the [Forgery lab](https://bouncer-qore.vercel.app/lab) and press **Run every experiment**. A real pass is
taken from the chain and attacked seven ways; every answer comes from the live registry.

## As an admin (about two minutes)

1. Create a Discord server, then add Bouncer with the **Add Bouncer to Discord** button on
   [the site](https://bouncer-qore.vercel.app).
2. In Server Settings → Roles, create a role and drag **Bouncer**'s own role above it.
3. Type `/setup`, pick the role and a minimum, sign the door, and send the 0.5 QOR door fund from QoreX.
4. From now on only your ML-DSA-87 key can change that door.

## See it from the chain's side

- Every door and pass: [bouncer-qore.vercel.app/doors](https://bouncer-qore.vercel.app/doors)
- The registry: `0x16069B0610bcC3fdE4B395935019e992BE475A3C` on diana (EVM chain 9800)
- Any pass by hand: `cast call 0x16069B0610bcC3fdE4B395935019e992BE475A3C "standing(uint64,uint64)(uint8,(address,bytes32,uint40))" <server> <user> --rpc-url https://evm-testnet.qore.host`
  (`0` means the pass stands; the other codes are listed in `contracts/src/BouncerRegistry.sol`).
