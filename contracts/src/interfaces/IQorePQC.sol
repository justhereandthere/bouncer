// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice QoreChain's post-quantum precompiles, as documented in
/// https://docs.qorechain.io/developer-guide/evm-precompiles
/// pqcVerify lives at 0x…0a01 and pqcKeyStatus at 0x…0a02 (active on the diana testnet).
interface IQorePQC {
    /// @notice Verify an ML-DSA-87 (FIPS 204) signature.
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    /// @notice The post-quantum key an account has registered on chain.
    /// @return registered       a key is registered
    /// @return algorithmId      1 = ML-DSA-87
    /// @return pubkey           the 2,592-byte public key (empty when none)
    /// @return possessionProven the key was registered with a verified proof of possession
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}
