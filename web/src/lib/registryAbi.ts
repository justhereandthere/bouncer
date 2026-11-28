// Generated from contracts/src/BouncerRegistry.sol (forge inspect BouncerRegistry abi).
export const registryAbi = [
  {
    "type": "constructor",
    "inputs": [
      {
        "name": "attester_",
        "type": "address",
        "internalType": "address"
      },
      {
        "name": "chainId_",
        "type": "string",
        "internalType": "string"
      }
    ],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "MAX_PASS_LIFETIME",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "attester",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "address",
        "internalType": "address"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "chainId",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "string",
        "internalType": "string"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "checkPass",
    "inputs": [
      {
        "name": "r",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.PassRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "user",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "signature",
        "type": "bytes",
        "internalType": "bytes"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint8",
        "internalType": "enum BouncerRegistry.Refusal"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "checkSetup",
    "inputs": [
      {
        "name": "s",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.SetupRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "roleId",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "minQor",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "signature",
        "type": "bytes",
        "internalType": "bytes"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint8",
        "internalType": "enum BouncerRegistry.Refusal"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "configureGate",
    "inputs": [
      {
        "name": "s",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.SetupRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "roleId",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "minQor",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "signature",
        "type": "bytes",
        "internalType": "bytes"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "gateOf",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.Gate",
        "components": [
          {
            "name": "admin",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "roleId",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "minQor",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "passes",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "updatedAt",
            "type": "uint40",
            "internalType": "uint40"
          }
        ]
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "guildAt",
    "inputs": [
      {
        "name": "i",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "guildCount",
    "inputs": [],
    "outputs": [
      {
        "name": "",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "holderOf",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "internalType": "uint64"
      },
      {
        "name": "account",
        "type": "address",
        "internalType": "address"
      }
    ],
    "outputs": [
      {
        "name": "user",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "issuePass",
    "inputs": [
      {
        "name": "r",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.PassRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "user",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "signature",
        "type": "bytes",
        "internalType": "bytes"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "memberCount",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "members",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "internalType": "uint64"
      },
      {
        "name": "offset",
        "type": "uint256",
        "internalType": "uint256"
      },
      {
        "name": "limit",
        "type": "uint256",
        "internalType": "uint256"
      }
    ],
    "outputs": [
      {
        "name": "out",
        "type": "uint64[]",
        "internalType": "uint64[]"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "nonceUsed",
    "inputs": [
      {
        "name": "nonce",
        "type": "bytes32",
        "internalType": "bytes32"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "bool",
        "internalType": "bool"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "passMessage",
    "inputs": [
      {
        "name": "r",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.PassRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "user",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "string",
        "internalType": "string"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "passOf",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "internalType": "uint64"
      },
      {
        "name": "user",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.Pass",
        "components": [
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "keyHash",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "issuedAt",
            "type": "uint40",
            "internalType": "uint40"
          }
        ]
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "setupMessage",
    "inputs": [
      {
        "name": "s",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.SetupRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "roleId",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "minQor",
            "type": "uint32",
            "internalType": "uint32"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "string",
        "internalType": "string"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "standing",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "internalType": "uint64"
      },
      {
        "name": "user",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint8",
        "internalType": "enum BouncerRegistry.Refusal"
      },
      {
        "name": "",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.Pass",
        "components": [
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "keyHash",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "issuedAt",
            "type": "uint40",
            "internalType": "uint40"
          }
        ]
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "verifyPassSignature",
    "inputs": [
      {
        "name": "r",
        "type": "tuple",
        "internalType": "struct BouncerRegistry.PassRequest",
        "components": [
          {
            "name": "guild",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "user",
            "type": "uint64",
            "internalType": "uint64"
          },
          {
            "name": "account",
            "type": "address",
            "internalType": "address"
          },
          {
            "name": "nonce",
            "type": "bytes32",
            "internalType": "bytes32"
          },
          {
            "name": "expiry",
            "type": "uint64",
            "internalType": "uint64"
          }
        ]
      },
      {
        "name": "signature",
        "type": "bytes",
        "internalType": "bytes"
      }
    ],
    "outputs": [
      {
        "name": "",
        "type": "uint8",
        "internalType": "enum BouncerRegistry.Refusal"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "event",
    "name": "GateConfigured",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "indexed": true,
        "internalType": "uint64"
      },
      {
        "name": "admin",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "roleId",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      },
      {
        "name": "minQor",
        "type": "uint32",
        "indexed": false,
        "internalType": "uint32"
      },
      {
        "name": "nonce",
        "type": "bytes32",
        "indexed": false,
        "internalType": "bytes32"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "PassIssued",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "indexed": true,
        "internalType": "uint64"
      },
      {
        "name": "user",
        "type": "uint64",
        "indexed": true,
        "internalType": "uint64"
      },
      {
        "name": "account",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "keyHash",
        "type": "bytes32",
        "indexed": false,
        "internalType": "bytes32"
      },
      {
        "name": "nonce",
        "type": "bytes32",
        "indexed": false,
        "internalType": "bytes32"
      }
    ],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "PassMoved",
    "inputs": [
      {
        "name": "guild",
        "type": "uint64",
        "indexed": true,
        "internalType": "uint64"
      },
      {
        "name": "fromUser",
        "type": "uint64",
        "indexed": true,
        "internalType": "uint64"
      },
      {
        "name": "toUser",
        "type": "uint64",
        "indexed": true,
        "internalType": "uint64"
      },
      {
        "name": "account",
        "type": "address",
        "indexed": false,
        "internalType": "address"
      }
    ],
    "anonymous": false
  },
  {
    "type": "error",
    "name": "NotAttester",
    "inputs": []
  },
  {
    "type": "error",
    "name": "Refused",
    "inputs": [
      {
        "name": "reason",
        "type": "uint8",
        "internalType": "enum BouncerRegistry.Refusal"
      }
    ]
  }
] as const;
