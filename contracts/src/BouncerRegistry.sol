// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IQorePQC} from "./interfaces/IQorePQC.sol";

/// @title  BouncerRegistry
/// @notice The on-chain door list behind Bouncer, a Discord bot that hands out a role only to members
///         who prove, with their ML-DSA-87 key, that they hold a QoreChain account.
///
///         Every pass and every gate setup is a message the member or the server admin signed in QoreX
///         (QoreSign message-signing-v1). This contract rebuilds that exact text from its own fields,
///         reads the signer's registered key with pqcKeyStatus (0x…0a02) and checks the signature with
///         pqcVerify (0x…0a01). Nothing is trusted from the caller except the Discord facts the relayer
///         attests (which user ran /verify, which admin ran /setup), and those are inside the signed text.
///
///         A stolen secp256k1 key cannot get a pass: QoreChain never lets it register a different
///         ML-DSA-87 key over an existing one, and every pass needs an ML-DSA-87 signature.
///         A stolen relayer key cannot either: it can submit, but it cannot sign for anyone.
///
///         The registry has no owner and no upgrade path.
contract BouncerRegistry {
    IQorePQC internal constant PQC_VERIFY = IQorePQC(0x0000000000000000000000000000000000000a01);
    IQorePQC internal constant PQC_STATUS = IQorePQC(0x0000000000000000000000000000000000000a02);

    /// @dev QoreSign message-signing-v1 domain: ML-DSA-87 signs "qorechain-msg-v1|" + chainId + "|" + data.
    string internal constant MSG_DOMAIN = "qorechain-msg-v1|";
    uint8 internal constant ML_DSA_87 = 1;
    uint256 internal constant QOR = 1e18; // native QOR on the EVM lane has 18 decimals
    uint256 public constant MAX_PASS_LIFETIME = 1 hours;

    /// @notice Why a pass, a setup or a standing membership is refused. `None` means accepted.
    enum Refusal {
        None, //            0 accepted
        Expired, //         1 the signed request is past its "valid until"
        NonceUsed, //       2 this exact request was already used (replay)
        NoGate, //          3 the server has not set up its door yet
        NoKey, //           4 the account has no ML-DSA-87 key on chain
        KeyNotProven, //    5 the key was registered without a proof of possession
        BadSignature, //    6 pqcVerify says no
        LowBalance, //      7 the account holds less QOR than the server asks
        NotAdmin, //        8 another account already runs this server's door
        KeyChanged, //      9 the account's ML-DSA-87 key is not the one the pass was issued to
        NoPass, //         10 this Discord user holds no pass in this server
        TooLong //         11 "valid until" is further away than MAX_PASS_LIFETIME
    }

    struct Gate {
        address admin; //   the QoreChain account whose ML-DSA-87 key controls this server's door
        uint64 roleId; //   the Discord role the door hands out
        uint32 minQor; //   whole QOR the member's account must hold (0 = none)
        uint32 passes; //   passes issued, moves included
        uint40 updatedAt;
    }

    struct Pass {
        address account;
        bytes32 keyHash; // keccak256 of the ML-DSA-87 public key the pass was signed with
        uint40 issuedAt;
    }

    /// @notice A member's request: "Discord user `user` holds `account` and asks to enter `guild`".
    struct PassRequest {
        uint64 guild;
        uint64 user;
        address account;
        bytes32 nonce;
        uint64 expiry;
    }

    /// @notice An admin's request: "`account` runs the door of `guild` and hands out `roleId`".
    struct SetupRequest {
        uint64 guild;
        uint64 roleId;
        uint32 minQor;
        address account;
        bytes32 nonce;
        uint64 expiry;
    }

    /// @notice The relayer that attests the Discord side and pays the gas. It can only submit
    ///         requests that carry a valid ML-DSA-87 signature; it cannot create one.
    address public immutable attester;
    /// @notice The QoreChain chain id inside every signed message, e.g. "qorechain-diana".
    string public chainId;

    mapping(uint64 guild => Gate) internal _gates;
    uint64[] internal _guilds;
    mapping(uint64 guild => mapping(uint64 user => Pass)) internal _passes;
    mapping(uint64 guild => uint64[]) internal _members;
    mapping(uint64 guild => mapping(uint64 user => bool)) internal _listed;
    mapping(uint64 guild => mapping(address account => uint64 user)) public holderOf;
    mapping(bytes32 nonce => bool) public nonceUsed;

    event GateConfigured(uint64 indexed guild, address indexed admin, uint64 roleId, uint32 minQor, bytes32 nonce);
    event PassIssued(uint64 indexed guild, uint64 indexed user, address indexed account, bytes32 keyHash, bytes32 nonce);
    event PassMoved(uint64 indexed guild, uint64 indexed fromUser, uint64 indexed toUser, address account);

    error NotAttester();
    error Refused(Refusal reason);

    constructor(address attester_, string memory chainId_) {
        attester = attester_;
        chainId = chainId_;
    }

    modifier onlyAttester() {
        if (msg.sender != attester) revert NotAttester();
        _;
    }

    // ---------------------------------------------------------------- the texts people sign

    /// @notice The exact text a member signs in QoreX. The web page asks this function for it,
    ///         so the page and the contract can never disagree on a byte.
    function passMessage(PassRequest calldata r) public view returns (string memory) {
        return string.concat(
            "Bouncer door pass\n\n",
            "Discord user ", _dec(r.user), " holds this account and asks to enter server ", _dec(r.guild), ".\n\n",
            "Account: ", _hex(r.account), "\n",
            "Pass: ", _hex32(r.nonce), "\n",
            "Valid until: ", _dec(r.expiry), "\n",
            "Registry: ", _hex(address(this))
        );
    }

    /// @notice The exact text a server admin signs in QoreX to set up or change the door.
    function setupMessage(SetupRequest calldata s) public view returns (string memory) {
        return string.concat(
            "Bouncer door setup\n\n",
            "This account runs the door of Discord server ", _dec(s.guild), ". ",
            "It gives role ", _dec(s.roleId), " to members whose account holds a proven ML-DSA-87 key",
            s.minQor == 0 ? "." : string.concat(" and at least ", _dec(s.minQor), " QOR."), "\n\n",
            "Account: ", _hex(s.account), "\n",
            "Setup: ", _hex32(s.nonce), "\n",
            "Valid until: ", _dec(s.expiry), "\n",
            "Registry: ", _hex(address(this))
        );
    }

    // ---------------------------------------------------------------- dry runs (free eth_call)

    /// @notice Everything `issuePass` checks, without writing. Returns the first refusal, or None.
    function checkPass(PassRequest calldata r, bytes calldata signature) public view returns (Refusal) {
        if (block.timestamp > r.expiry) return Refusal.Expired;
        if (r.expiry > block.timestamp + MAX_PASS_LIFETIME) return Refusal.TooLong;
        if (nonceUsed[r.nonce]) return Refusal.NonceUsed;
        Gate storage g = _gates[r.guild];
        if (g.admin == address(0)) return Refusal.NoGate;
        (Refusal keyRefusal, bytes memory pubkey) = _provenKey(r.account);
        if (keyRefusal != Refusal.None) return keyRefusal;
        if (!_verify(pubkey, signature, passMessage(r))) return Refusal.BadSignature;
        if (r.account.balance < uint256(g.minQor) * QOR) return Refusal.LowBalance;
        return Refusal.None;
    }

    /// @notice Only the cryptography of a pass: is `signature` a valid ML-DSA-87 signature of
    ///         passMessage(r) by the key `r.account` registered with proof of possession?
    ///         Ignores expiry, replay, the door and the balance, so anyone can test a tampered
    ///         copy of a real, already-used pass against the registry's own check (the Forgery lab).
    function verifyPassSignature(PassRequest calldata r, bytes calldata signature) external view returns (Refusal) {
        (Refusal keyRefusal, bytes memory pubkey) = _provenKey(r.account);
        if (keyRefusal != Refusal.None) return keyRefusal;
        return _verify(pubkey, signature, passMessage(r)) ? Refusal.None : Refusal.BadSignature;
    }

    /// @notice Everything `configureGate` checks, without writing.
    function checkSetup(SetupRequest calldata s, bytes calldata signature) public view returns (Refusal) {
        if (block.timestamp > s.expiry) return Refusal.Expired;
        if (s.expiry > block.timestamp + MAX_PASS_LIFETIME) return Refusal.TooLong;
        if (nonceUsed[s.nonce]) return Refusal.NonceUsed;
        address current = _gates[s.guild].admin;
        if (current != address(0) && current != s.account) return Refusal.NotAdmin;
        (Refusal keyRefusal, bytes memory pubkey) = _provenKey(s.account);
        if (keyRefusal != Refusal.None) return keyRefusal;
        if (!_verify(pubkey, signature, setupMessage(s))) return Refusal.BadSignature;
        return Refusal.None;
    }

    // ---------------------------------------------------------------- writes (relayed)

    function configureGate(SetupRequest calldata s, bytes calldata signature) external onlyAttester {
        Refusal why = checkSetup(s, signature);
        if (why != Refusal.None) revert Refused(why);
        nonceUsed[s.nonce] = true;
        Gate storage g = _gates[s.guild];
        if (g.admin == address(0)) _guilds.push(s.guild);
        g.admin = s.account;
        g.roleId = s.roleId;
        g.minQor = s.minQor;
        g.updatedAt = uint40(block.timestamp);
        emit GateConfigured(s.guild, s.account, s.roleId, s.minQor, s.nonce);
    }

    function issuePass(PassRequest calldata r, bytes calldata signature) external onlyAttester {
        Refusal why = checkPass(r, signature);
        if (why != Refusal.None) revert Refused(why);
        nonceUsed[r.nonce] = true;

        // One account opens the door for one Discord user per server. Signing for a second
        // user moves the pass, so a single wallet cannot hand roles to a crowd of alts.
        uint64 previous = holderOf[r.guild][r.account];
        if (previous != 0 && previous != r.user) {
            delete _passes[r.guild][previous];
            emit PassMoved(r.guild, previous, r.user, r.account);
        }
        // A user who re-verifies with another account frees the old one.
        address oldAccount = _passes[r.guild][r.user].account;
        if (oldAccount != address(0) && oldAccount != r.account) delete holderOf[r.guild][oldAccount];

        (,, bytes memory pubkey,) = PQC_STATUS.pqcKeyStatus(r.account);
        _passes[r.guild][r.user] = Pass(r.account, keccak256(pubkey), uint40(block.timestamp));
        holderOf[r.guild][r.account] = r.user;
        if (!_listed[r.guild][r.user]) {
            _listed[r.guild][r.user] = true;
            _members[r.guild].push(r.user);
        }
        _gates[r.guild].passes += 1;
        emit PassIssued(r.guild, r.user, r.account, keccak256(pubkey), r.nonce);
    }

    // ---------------------------------------------------------------- standing (re-checked live)

    /// @notice Does this member still deserve the role, right now? The bot calls this on a schedule
    ///         and removes the role when the answer turns. Anyone can call it.
    function standing(uint64 guild, uint64 user) public view returns (Refusal, Pass memory) {
        Pass memory p = _passes[guild][user];
        Gate storage g = _gates[guild];
        if (g.admin == address(0)) return (Refusal.NoGate, p);
        if (p.account == address(0)) return (Refusal.NoPass, p);
        (Refusal keyRefusal, bytes memory pubkey) = _provenKey(p.account);
        if (keyRefusal != Refusal.None) return (keyRefusal, p);
        if (keccak256(pubkey) != p.keyHash) return (Refusal.KeyChanged, p);
        if (p.account.balance < uint256(g.minQor) * QOR) return (Refusal.LowBalance, p);
        return (Refusal.None, p);
    }

    // ---------------------------------------------------------------- reads

    function gateOf(uint64 guild) external view returns (Gate memory) {
        return _gates[guild];
    }

    function passOf(uint64 guild, uint64 user) external view returns (Pass memory) {
        return _passes[guild][user];
    }

    function guildCount() external view returns (uint256) {
        return _guilds.length;
    }

    function guildAt(uint256 i) external view returns (uint64) {
        return _guilds[i];
    }

    function memberCount(uint64 guild) external view returns (uint256) {
        return _members[guild].length;
    }

    /// @notice A page of a server's members (everyone who ever held a pass there).
    function members(uint64 guild, uint256 offset, uint256 limit) external view returns (uint64[] memory out) {
        uint64[] storage all = _members[guild];
        if (offset >= all.length) return new uint64[](0);
        uint256 end = offset + limit > all.length ? all.length : offset + limit;
        out = new uint64[](end - offset);
        for (uint256 i = offset; i < end; i++) out[i - offset] = all[i];
    }

    // ---------------------------------------------------------------- internals

    function _provenKey(address account) internal view returns (Refusal, bytes memory) {
        (bool registered, uint8 algorithmId, bytes memory pubkey, bool proven) = PQC_STATUS.pqcKeyStatus(account);
        if (!registered || algorithmId != ML_DSA_87 || pubkey.length == 0) return (Refusal.NoKey, pubkey);
        if (!proven) return (Refusal.KeyNotProven, pubkey);
        return (Refusal.None, pubkey);
    }

    function _verify(bytes memory pubkey, bytes calldata signature, string memory data) internal view returns (bool) {
        bytes memory signed = bytes(string.concat(MSG_DOMAIN, chainId, "|", data));
        return PQC_VERIFY.pqcVerify(pubkey, signature, signed);
    }

    function _dec(uint256 v) internal pure returns (string memory) {
        if (v == 0) return "0";
        uint256 len;
        for (uint256 t = v; t != 0; t /= 10) len++;
        bytes memory b = new bytes(len);
        for (; v != 0; v /= 10) b[--len] = bytes1(uint8(48 + v % 10));
        return string(b);
    }

    function _hex(address a) internal pure returns (string memory) {
        return _hexBytes(abi.encodePacked(a));
    }

    function _hex32(bytes32 v) internal pure returns (string memory) {
        return _hexBytes(abi.encodePacked(v));
    }

    function _hexBytes(bytes memory data) internal pure returns (string memory) {
        bytes memory alphabet = "0123456789abcdef";
        bytes memory out = new bytes(2 + data.length * 2);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < data.length; i++) {
            out[2 + i * 2] = alphabet[uint8(data[i]) >> 4];
            out[3 + i * 2] = alphabet[uint8(data[i]) & 0x0f];
        }
        return string(out);
    }
}
