// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {BouncerRegistry} from "../src/BouncerRegistry.sol";
import {MockPqcVerify, MockPqcKeyStatus} from "./mocks/PqcPrecompiles.sol";

/// Every signature in this file is a real ML-DSA-87 signature (FIPS 204) made by the QoreChain pqc kit
/// over the exact QoreSign message-signing-v1 bytes QoreX signs, and checked by a real ML-DSA-87
/// verifier standing in for the pqcVerify precompile.
contract BouncerRegistryTest is Test {
    address constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant STATUS = 0x0000000000000000000000000000000000000a02;

    BouncerRegistry reg;
    MockPqcKeyStatus keys;
    address relayer = makeAddr("relayer");

    // Accounts and the seeds their ML-DSA-87 keys come from.
    address admin = makeAddr("admin");
    address alice = makeAddr("alice");
    address mallory = makeAddr("mallory");
    bytes32 constant ADMIN_SEED = keccak256("admin pq seed");
    bytes32 constant ALICE_SEED = keccak256("alice pq seed");
    bytes32 constant MALLORY_SEED = keccak256("mallory pq seed");

    uint64 constant GUILD = 1311850195364745246;
    uint64 constant ROLE = 1311851337683554407;
    uint64 constant ALICE_DISCORD = 801234567890123456;
    uint64 constant BOB_DISCORD = 801234567890999999;

    mapping(bytes32 => bytes) pubCache;

    function setUp() public {
        vm.etch(VERIFY, address(new MockPqcVerify()).code);
        vm.etch(STATUS, address(new MockPqcKeyStatus()).code);
        keys = MockPqcKeyStatus(STATUS);
        reg = new BouncerRegistry(relayer, "qorechain-diana");
        vm.warp(1_764_000_000);

        keys.set(admin, pub(ADMIN_SEED), true);
        keys.set(alice, pub(ALICE_SEED), true);
        keys.set(mallory, pub(MALLORY_SEED), true);
        vm.deal(alice, 25 ether); // 25 QOR
    }

    // ---------------------------------------------------------------- helpers

    function pub(bytes32 seed) internal returns (bytes memory) {
        if (pubCache[seed].length == 0) {
            string[] memory cmd = new string[](4);
            (cmd[0], cmd[1], cmd[2], cmd[3]) = ("node", "test/ffi/mldsa87.mjs", "pub", vm.toString(seed));
            pubCache[seed] = vm.ffi(cmd);
        }
        return pubCache[seed];
    }

    function mldsaSign(bytes32 seed, string memory data) internal returns (bytes memory) {
        bytes memory signed = bytes(string.concat("qorechain-msg-v1|qorechain-diana|", data));
        string[] memory cmd = new string[](5);
        (cmd[0], cmd[1], cmd[2], cmd[3], cmd[4]) =
            ("node", "test/ffi/mldsa87.mjs", "sign", vm.toString(seed), vm.toString(signed));
        return vm.ffi(cmd);
    }

    function setupReq(address account, uint32 minQor, bytes32 nonce) internal view returns (BouncerRegistry.SetupRequest memory) {
        return BouncerRegistry.SetupRequest(GUILD, ROLE, minQor, account, nonce, uint64(block.timestamp + 10 minutes));
    }

    function passReq(uint64 user, address account, bytes32 nonce) internal view returns (BouncerRegistry.PassRequest memory) {
        return BouncerRegistry.PassRequest(GUILD, user, account, nonce, uint64(block.timestamp + 10 minutes));
    }

    function openDoor(uint32 minQor) internal {
        BouncerRegistry.SetupRequest memory s = setupReq(admin, minQor, keccak256("setup-1"));
        bytes memory sig = mldsaSign(ADMIN_SEED, reg.setupMessage(s));
        vm.prank(relayer);
        reg.configureGate(s, sig);
    }

    function issue(uint64 user, address account, bytes32 seed, bytes32 nonce) internal {
        BouncerRegistry.PassRequest memory r = passReq(user, account, nonce);
        bytes memory sig = mldsaSign(seed, reg.passMessage(r));
        vm.prank(relayer);
        reg.issuePass(r, sig);
    }

    // ---------------------------------------------------------------- the texts

    function test_PassMessageIsTheExactTextQoreXShows() public view {
        BouncerRegistry.PassRequest memory r = BouncerRegistry.PassRequest(
            GUILD, ALICE_DISCORD, 0x68e5Bc90E79fDB8a084b20161047939E1104950d, bytes32(uint256(0xbeef)), 1764003600
        );
        assertEq(
            reg.passMessage(r),
            string.concat(
                "Bouncer door pass\n\n",
                "Discord user 801234567890123456 holds this account and asks to enter server 1311850195364745246.\n\n",
                "Account: 0x68e5bc90e79fdb8a084b20161047939e1104950d\n",
                "Pass: 0x000000000000000000000000000000000000000000000000000000000000beef\n",
                "Valid until: 1764003600\n",
                "Registry: ",
                vm.toLowercase(vm.toString(address(reg)))
            )
        );
    }

    function test_SetupMessageNamesTheRule() public view {
        string memory m = reg.setupMessage(setupReq(admin, 10, bytes32(0)));
        assertTrue(vm.contains(m, "It gives role 1311851337683554407 to members whose account holds a proven ML-DSA-87 key and at least 10 QOR."));
        string memory free = reg.setupMessage(setupReq(admin, 0, bytes32(0)));
        assertTrue(vm.contains(free, "holds a proven ML-DSA-87 key.\n"));
    }

    // ---------------------------------------------------------------- the door

    function test_AdminOpensTheDoorAndAMemberGetsAPass() public {
        openDoor(10);
        BouncerRegistry.Gate memory g = reg.gateOf(GUILD);
        assertEq(g.admin, admin);
        assertEq(g.roleId, ROLE);
        assertEq(g.minQor, 10);

        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("pass-1"));
        (BouncerRegistry.Refusal why, BouncerRegistry.Pass memory p) = reg.standing(GUILD, ALICE_DISCORD);
        assertEq(uint8(why), uint8(BouncerRegistry.Refusal.None));
        assertEq(p.account, alice);
        assertEq(p.keyHash, keccak256(pub(ALICE_SEED)));
        assertEq(reg.holderOf(GUILD, alice), ALICE_DISCORD);
        assertEq(reg.memberCount(GUILD), 1);
        assertEq(reg.guildCount(), 1);
    }

    function test_NoDoorNoPass() public {
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.NoGate));
    }

    // ---------------------------------------------------------------- forgery lab, as tests

    function test_FlippedByteIsRefused() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        sig[1000] = bytes1(uint8(sig[1000]) ^ 0x01);
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(BouncerRegistry.Refused.selector, BouncerRegistry.Refusal.BadSignature));
        reg.issuePass(r, sig);
    }

    function test_SignatureCannotBeMovedToAnotherDiscordUser() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        r.user = BOB_DISCORD; // Bob tries to ride on Alice's signature
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }

    function test_SignatureCannotBeMovedToAnotherServer() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        r.guild = GUILD + 1;
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.NoGate));
    }

    /// Q-Day: Mallory recovered Alice's secp256k1 key. She can sign anything classical as Alice, but
    /// QoreChain will not let her replace Alice's ML-DSA-87 key, so all she can offer is her own.
    function test_QDay_StolenClassicalKeyCannotForgeAPass() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(BOB_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(MALLORY_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }

    function test_UsedPassStaysVerifiableForTheLab() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        vm.prank(relayer);
        reg.issuePass(r, sig);
        vm.warp(r.expiry + 1 days);
        assertEq(uint8(reg.verifyPassSignature(r, sig)), uint8(BouncerRegistry.Refusal.None));
        r.user = BOB_DISCORD;
        assertEq(uint8(reg.verifyPassSignature(r, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }

    function test_ReplayIsRefused() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        vm.prank(relayer);
        reg.issuePass(r, sig);
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.NonceUsed));
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(BouncerRegistry.Refused.selector, BouncerRegistry.Refusal.NonceUsed));
        reg.issuePass(r, sig);
    }

    function test_ExpiredAndOverlongRequestsAreRefused() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        vm.warp(r.expiry + 1);
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.Expired));

        BouncerRegistry.PassRequest memory far = passReq(ALICE_DISCORD, alice, keccak256("q"));
        far.expiry = uint64(block.timestamp + 2 hours);
        assertEq(uint8(reg.checkPass(far, sig)), uint8(BouncerRegistry.Refusal.TooLong));
    }

    function test_AccountWithoutAPostQuantumKeyIsRefused() public {
        openDoor(0);
        address nokey = makeAddr("nokey");
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, nokey, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.NoKey));
    }

    function test_KeyWithoutProofOfPossessionIsRefused() public {
        openDoor(0);
        keys.set(alice, pub(ALICE_SEED), false);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.KeyNotProven));
    }

    function test_BalanceRuleIsEnforced() public {
        openDoor(30); // Alice holds 25
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.LowBalance));
        vm.deal(alice, 30 ether);
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.None));
    }

    function test_OnlyTheRelayerSubmits() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("p"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        vm.expectRevert(BouncerRegistry.NotAttester.selector);
        reg.issuePass(r, sig);
    }

    // ---------------------------------------------------------------- the admin

    function test_OnlyTheFirstAdminKeyCanChangeTheDoor() public {
        openDoor(10);
        BouncerRegistry.SetupRequest memory takeover = setupReq(mallory, 0, keccak256("setup-2"));
        bytes memory sig = mldsaSign(MALLORY_SEED, reg.setupMessage(takeover));
        assertEq(uint8(reg.checkSetup(takeover, sig)), uint8(BouncerRegistry.Refusal.NotAdmin));

        BouncerRegistry.SetupRequest memory update = setupReq(admin, 5, keccak256("setup-3"));
        bytes memory sig2 = mldsaSign(ADMIN_SEED, reg.setupMessage(update));
        vm.prank(relayer);
        reg.configureGate(update, sig2);
        assertEq(reg.gateOf(GUILD).minQor, 5);
        assertEq(reg.guildCount(), 1);
    }

    function test_SetupSignedByAnotherKeyIsRefused() public {
        BouncerRegistry.SetupRequest memory s = setupReq(admin, 0, keccak256("setup-x"));
        bytes memory sig = mldsaSign(MALLORY_SEED, reg.setupMessage(s));
        assertEq(uint8(reg.checkSetup(s, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }

    // ---------------------------------------------------------------- standing over time

    function test_OneAccountOpensTheDoorForOneUser() public {
        openDoor(0);
        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("p1"));
        issue(BOB_DISCORD, alice, ALICE_SEED, keccak256("p2")); // same wallet, second Discord user
        (BouncerRegistry.Refusal a,) = reg.standing(GUILD, ALICE_DISCORD);
        (BouncerRegistry.Refusal b,) = reg.standing(GUILD, BOB_DISCORD);
        assertEq(uint8(a), uint8(BouncerRegistry.Refusal.NoPass));
        assertEq(uint8(b), uint8(BouncerRegistry.Refusal.None));
        assertEq(reg.holderOf(GUILD, alice), BOB_DISCORD);
    }

    function test_RotatedKeyLosesThePass() public {
        openDoor(0);
        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("p1"));
        keys.set(alice, pub(MALLORY_SEED), true); // the key on chain is no longer the one that signed
        (BouncerRegistry.Refusal why,) = reg.standing(GUILD, ALICE_DISCORD);
        assertEq(uint8(why), uint8(BouncerRegistry.Refusal.KeyChanged));
    }

    function test_RemovedKeyAndDrainedBalanceLoseThePass() public {
        openDoor(10);
        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("p1"));
        vm.deal(alice, 1 ether);
        (BouncerRegistry.Refusal low,) = reg.standing(GUILD, ALICE_DISCORD);
        assertEq(uint8(low), uint8(BouncerRegistry.Refusal.LowBalance));
        keys.clear(alice);
        (BouncerRegistry.Refusal gone,) = reg.standing(GUILD, ALICE_DISCORD);
        assertEq(uint8(gone), uint8(BouncerRegistry.Refusal.NoKey));
    }

    function test_ReverifyingWithAnotherAccountFreesTheOld() public {
        openDoor(0);
        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("p1"));
        issue(ALICE_DISCORD, mallory, MALLORY_SEED, keccak256("p2"));
        assertEq(reg.holderOf(GUILD, alice), 0);
        assertEq(reg.holderOf(GUILD, mallory), ALICE_DISCORD);
        assertEq(reg.memberCount(GUILD), 1);
        assertEq(reg.members(GUILD, 0, 10)[0], ALICE_DISCORD);
    }

    // ---------------------------------------------------------------- reads

    function test_MembersPagesSafelyPastTheEnd() public {
        openDoor(0);
        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("p1"));
        assertEq(reg.members(GUILD, 0, 10).length, 1);
        assertEq(reg.members(GUILD, 1, 10).length, 0); // offset at the end
        assertEq(reg.members(GUILD, 50, 10).length, 0); // offset past the end
        assertEq(reg.members(GUILD, 0, 0).length, 0); // empty page
        assertEq(reg.members(GUILD + 1, 0, 10).length, 0); // a server with no door
    }

    function test_OnlyTheRelayerConfiguresADoor() public {
        BouncerRegistry.SetupRequest memory s = setupReq(admin, 0, keccak256("setup-direct"));
        bytes memory sig = mldsaSign(ADMIN_SEED, reg.setupMessage(s));
        vm.prank(admin); // even the admin, calling directly with a valid signature
        vm.expectRevert(BouncerRegistry.NotAttester.selector);
        reg.configureGate(s, sig);
        assertEq(reg.gateOf(GUILD).admin, address(0));
    }

    function test_ANonceServesOnceAcrossSetupsAndPasses() public {
        openDoor(0); // burns keccak256("setup-1")
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("setup-1"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.NonceUsed));
    }

    function test_APassInOneServerOpensNoOtherDoor() public {
        openDoor(0);
        issue(ALICE_DISCORD, alice, ALICE_SEED, keccak256("p1"));
        // a second server, run by the same admin
        BouncerRegistry.SetupRequest memory s2 =
            BouncerRegistry.SetupRequest(GUILD + 1, ROLE, 0, admin, keccak256("setup-g2"), uint64(block.timestamp + 10 minutes));
        bytes memory sig = mldsaSign(ADMIN_SEED, reg.setupMessage(s2));
        vm.prank(relayer);
        reg.configureGate(s2, sig);
        (BouncerRegistry.Refusal here,) = reg.standing(GUILD, ALICE_DISCORD);
        (BouncerRegistry.Refusal there,) = reg.standing(GUILD + 1, ALICE_DISCORD);
        assertEq(uint8(here), uint8(BouncerRegistry.Refusal.None));
        assertEq(uint8(there), uint8(BouncerRegistry.Refusal.NoPass));
        assertEq(reg.guildCount(), 2);
    }

    /// Any single-bit change anywhere in a real ML-DSA-87 signature is refused.
    /// forge-config: default.fuzz.runs = 24
    function testFuzz_AnyFlippedBitIsRefused(uint16 byteSeed, uint8 bit) public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, alice, keccak256("fuzz"));
        bytes memory sig = mldsaSign(ALICE_SEED, reg.passMessage(r));
        uint256 at = uint256(byteSeed) % sig.length;
        sig[at] = bytes1(uint8(sig[at]) ^ uint8(1 << (bit % 8)));
        assertEq(uint8(reg.verifyPassSignature(r, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }
}
