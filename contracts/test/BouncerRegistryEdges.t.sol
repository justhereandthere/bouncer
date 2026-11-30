// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {BouncerRegistry} from "../src/BouncerRegistry.sol";
import {MockPqcVerify, MockPqcKeyStatus} from "./mocks/PqcPrecompiles.sol";

/// Boundaries, events and the admin's side. Real ML-DSA-87 signatures throughout.
contract BouncerRegistryEdgesTest is Test {
    address constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant STATUS = 0x0000000000000000000000000000000000000a02;

    BouncerRegistry reg;
    MockPqcKeyStatus keys;
    address relayer = makeAddr("relayer");
    address admin = makeAddr("admin");
    address alice = makeAddr("alice");
    bytes32 constant ADMIN_SEED = keccak256("admin pq seed");
    bytes32 constant ALICE_SEED = keccak256("alice pq seed");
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
        vm.deal(alice, 5 ether);
    }

    function pub(bytes32 seed) internal returns (bytes memory) {
        if (pubCache[seed].length == 0) {
            string[] memory cmd = new string[](4);
            (cmd[0], cmd[1], cmd[2], cmd[3]) = ("node", "test/ffi/mldsa87.mjs", "pub", vm.toString(seed));
            pubCache[seed] = vm.ffi(cmd);
        }
        return pubCache[seed];
    }

    function sign(bytes32 seed, string memory data) internal returns (bytes memory) {
        bytes memory signed = bytes(string.concat("qorechain-msg-v1|qorechain-diana|", data));
        string[] memory cmd = new string[](5);
        (cmd[0], cmd[1], cmd[2], cmd[3], cmd[4]) = ("node", "test/ffi/mldsa87.mjs", "sign", vm.toString(seed), vm.toString(signed));
        return vm.ffi(cmd);
    }

    function setupReq(uint32 minQor, bytes32 nonce, uint64 expiry) internal view returns (BouncerRegistry.SetupRequest memory) {
        return BouncerRegistry.SetupRequest(GUILD, ROLE, minQor, admin, nonce, expiry);
    }

    function passReq(uint64 user, bytes32 nonce, uint64 expiry) internal view returns (BouncerRegistry.PassRequest memory) {
        return BouncerRegistry.PassRequest(GUILD, user, alice, nonce, expiry);
    }

    function openDoor(uint32 minQor) internal {
        BouncerRegistry.SetupRequest memory s = setupReq(minQor, keccak256("open"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        vm.prank(relayer);
        reg.configureGate(s, sig);
    }

    // ---------------------------------------------------------------- time boundaries

    function test_PassIsValidAtTheExactExpirySecond() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, keccak256("p"), uint64(block.timestamp + 60));
        bytes memory sig = sign(ALICE_SEED, reg.passMessage(r));
        vm.warp(r.expiry);
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.None));
        vm.warp(r.expiry + 1);
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.Expired));
    }

    function test_AValidityOfExactlyOneHourIsAllowed() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, keccak256("p"), uint64(block.timestamp + 1 hours));
        bytes memory sig = sign(ALICE_SEED, reg.passMessage(r));
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.None));
        r.expiry += 1;
        assertEq(uint8(reg.checkPass(r, sig)), uint8(BouncerRegistry.Refusal.TooLong));
    }

    function test_SetupObeysTheSameClock() public {
        BouncerRegistry.SetupRequest memory s = setupReq(0, keccak256("s"), uint64(block.timestamp + 60));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        vm.warp(s.expiry + 1);
        assertEq(uint8(reg.checkSetup(s, sig)), uint8(BouncerRegistry.Refusal.Expired));
        BouncerRegistry.SetupRequest memory far = setupReq(0, keccak256("s2"), uint64(block.timestamp + 2 hours));
        assertEq(uint8(reg.checkSetup(far, sig)), uint8(BouncerRegistry.Refusal.TooLong));
    }

    // ---------------------------------------------------------------- the admin's side

    function test_ASetupCannotBeReplayed() public {
        BouncerRegistry.SetupRequest memory s = setupReq(0, keccak256("s"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        vm.prank(relayer);
        reg.configureGate(s, sig);
        assertEq(uint8(reg.checkSetup(s, sig)), uint8(BouncerRegistry.Refusal.NonceUsed));
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(BouncerRegistry.Refused.selector, BouncerRegistry.Refusal.NonceUsed));
        reg.configureGate(s, sig);
    }

    function test_AnAdminWithoutAPostQuantumKeyCannotOpenADoor() public {
        keys.clear(admin);
        BouncerRegistry.SetupRequest memory s = setupReq(0, keccak256("s"), uint64(block.timestamp + 600));
        assertEq(uint8(reg.checkSetup(s, hex"00")), uint8(BouncerRegistry.Refusal.NoKey));
    }

    function test_AnAdminKeyWithoutProofCannotOpenADoor() public {
        keys.set(admin, pub(ADMIN_SEED), false);
        BouncerRegistry.SetupRequest memory s = setupReq(0, keccak256("s"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        assertEq(uint8(reg.checkSetup(s, sig)), uint8(BouncerRegistry.Refusal.KeyNotProven));
    }

    function test_ChangingTheRoleIsSignedToo() public {
        openDoor(0);
        BouncerRegistry.SetupRequest memory s = setupReq(0, keccak256("s"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        s.roleId = ROLE + 1; // a moderator swaps in another role after the admin signed
        assertEq(uint8(reg.checkSetup(s, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }

    function test_LoweringTheMinimumIsSignedToo() public {
        openDoor(10);
        BouncerRegistry.SetupRequest memory s = setupReq(10, keccak256("s"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        s.minQor = 0;
        assertEq(uint8(reg.checkSetup(s, sig)), uint8(BouncerRegistry.Refusal.BadSignature));
    }

    // ---------------------------------------------------------------- events

    function test_ConfiguringEmitsGateConfigured() public {
        BouncerRegistry.SetupRequest memory s = setupReq(3, keccak256("s"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ADMIN_SEED, reg.setupMessage(s));
        vm.expectEmit(true, true, false, true, address(reg));
        emit BouncerRegistry.GateConfigured(GUILD, admin, ROLE, 3, keccak256("s"));
        vm.prank(relayer);
        reg.configureGate(s, sig);
    }

    function test_IssuingEmitsPassIssuedWithTheKeyHash() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, keccak256("p"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ALICE_SEED, reg.passMessage(r));
        vm.expectEmit(true, true, true, true, address(reg));
        emit BouncerRegistry.PassIssued(GUILD, ALICE_DISCORD, alice, keccak256(pub(ALICE_SEED)), keccak256("p"));
        vm.prank(relayer);
        reg.issuePass(r, sig);
    }

    function test_MovingAPassEmitsPassMoved() public {
        openDoor(0);
        BouncerRegistry.PassRequest memory r1 = passReq(ALICE_DISCORD, keccak256("p1"), uint64(block.timestamp + 600));
        bytes memory s1 = sign(ALICE_SEED, reg.passMessage(r1));
        vm.prank(relayer);
        reg.issuePass(r1, s1);
        BouncerRegistry.PassRequest memory r2 = passReq(BOB_DISCORD, keccak256("p2"), uint64(block.timestamp + 600));
        bytes memory s2 = sign(ALICE_SEED, reg.passMessage(r2));
        vm.expectEmit(true, true, true, true, address(reg));
        emit BouncerRegistry.PassMoved(GUILD, ALICE_DISCORD, BOB_DISCORD, alice);
        vm.prank(relayer);
        reg.issuePass(r2, s2);
    }

    // ---------------------------------------------------------------- counters and writes

    function test_ThePassCounterCountsEveryIssue() public {
        openDoor(0);
        for (uint256 i = 0; i < 3; i++) {
            BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, keccak256(abi.encode("p", i)), uint64(block.timestamp + 600));
            bytes memory sig = sign(ALICE_SEED, reg.passMessage(r));
            vm.prank(relayer);
            reg.issuePass(r, sig);
        }
        assertEq(reg.gateOf(GUILD).passes, 3);
        assertEq(reg.memberCount(GUILD), 1); // re-verifying does not list the member twice
    }

    function test_TheWriteRechecksTheBalance() public {
        openDoor(10); // alice holds 5
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, keccak256("p"), uint64(block.timestamp + 600));
        bytes memory sig = sign(ALICE_SEED, reg.passMessage(r));
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(BouncerRegistry.Refused.selector, BouncerRegistry.Refusal.LowBalance));
        reg.issuePass(r, sig);
        assertFalse(reg.nonceUsed(keccak256("p"))); // a refused pass burns nothing
    }

    function test_StandingOfAServerWithNoDoorIsNoGate() public view {
        (BouncerRegistry.Refusal why,) = reg.standing(GUILD, ALICE_DISCORD);
        assertEq(uint8(why), uint8(BouncerRegistry.Refusal.NoGate));
    }

    function test_DifferentNoncesMakeDifferentTexts() public view {
        BouncerRegistry.PassRequest memory a = passReq(ALICE_DISCORD, keccak256("a"), 1_764_000_600);
        BouncerRegistry.PassRequest memory b = passReq(ALICE_DISCORD, keccak256("b"), 1_764_000_600);
        assertTrue(keccak256(bytes(reg.passMessage(a))) != keccak256(bytes(reg.passMessage(b))));
    }

    function test_TheTextNamesThisRegistry() public {
        BouncerRegistry other = new BouncerRegistry(relayer, "qorechain-diana");
        BouncerRegistry.PassRequest memory r = passReq(ALICE_DISCORD, keccak256("a"), 1_764_000_600);
        assertTrue(keccak256(bytes(reg.passMessage(r))) != keccak256(bytes(other.passMessage(r))));
    }
}
