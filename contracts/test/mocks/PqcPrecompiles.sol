// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Vm} from "forge-std/Vm.sol";

/// @notice Stand-in for pqcVerify (0x…0a01). Foundry's EVM has no QoreChain precompiles, so this
///         one runs a real ML-DSA-87 verification (FIPS 204, the QoreChain pqc kit) through vm.ffi.
///         No signature is faked: the tests sign with real ML-DSA-87 keys.
contract MockPqcVerify {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool)
    {
        string[] memory cmd = new string[](6);
        cmd[0] = "node";
        cmd[1] = "test/ffi/mldsa87.mjs";
        cmd[2] = "verify";
        cmd[3] = vm.toString(pubkey);
        cmd[4] = vm.toString(signature);
        cmd[5] = vm.toString(message);
        // vm.ffi is not view; the precompile is. Call it through a staticcall-safe cast.
        return abi.decode(_ffi(cmd), (bool));
    }

    function _ffi(string[] memory cmd) internal view returns (bytes memory) {
        function(string[] memory) external returns (bytes memory) f = vm.ffi;
        function(string[] memory) external view returns (bytes memory) g;
        assembly {
            g.address := f.address
            g.selector := f.selector
        }
        return g(cmd);
    }
}

/// @notice Stand-in for pqcKeyStatus (0x…0a02): the tests register keys on it directly.
contract MockPqcKeyStatus {
    struct Key {
        bool registered;
        uint8 algorithmId;
        bytes pubkey;
        bool proven;
    }

    mapping(address => Key) internal keys;

    function set(address account, bytes calldata pubkey, bool proven) external {
        keys[account] = Key(true, 1, pubkey, proven);
    }

    function clear(address account) external {
        delete keys[account];
    }

    function pqcKeyStatus(address account) external view returns (bool, uint8, bytes memory, bool) {
        Key storage k = keys[account];
        return (k.registered, k.algorithmId, k.pubkey, k.proven);
    }
}
