/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/showup.json`.
 */
export type Showup = {
  "address": "BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8",
  "metadata": {
    "name": "showup",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "ShowUp: RSVP deposits in USDC with on-chain reputation"
  },
  "instructions": [
    {
      "name": "cancelEvent",
      "discriminator": [
        55,
        143,
        36,
        45,
        59,
        241,
        89,
        119
      ],
      "accounts": [
        {
          "name": "host",
          "signer": true,
          "relations": [
            "event"
          ]
        },
        {
          "name": "event",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "cancelRegistration",
      "discriminator": [
        238,
        114,
        1,
        94,
        90,
        159,
        183,
        53
      ],
      "accounts": [
        {
          "name": "attendee",
          "writable": true,
          "signer": true,
          "relations": [
            "registration"
          ]
        },
        {
          "name": "event",
          "writable": true,
          "relations": [
            "registration"
          ]
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "event"
              }
            ]
          }
        },
        {
          "name": "attendeeToken",
          "writable": true
        },
        {
          "name": "registration",
          "docs": [
            "Closed; rent goes back to the attendee."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "checkIn",
      "discriminator": [
        209,
        253,
        4,
        217,
        250,
        241,
        207,
        50
      ],
      "accounts": [
        {
          "name": "checker",
          "docs": [
            "The event's scanner key (door phone) or the host."
          ],
          "signer": true
        },
        {
          "name": "event",
          "writable": true,
          "relations": [
            "registration"
          ]
        },
        {
          "name": "registration",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "claim",
      "discriminator": [
        62,
        198,
        214,
        193,
        213,
        159,
        108,
        210
      ],
      "accounts": [
        {
          "name": "caller",
          "docs": [
            "Anyone. Pays for the attendee's token account if it's missing."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "attendee",
          "writable": true
        },
        {
          "name": "event",
          "writable": true,
          "relations": [
            "registration"
          ]
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "event"
              }
            ]
          }
        },
        {
          "name": "attendeeToken",
          "docs": [
            "Funds always go to the attendee's associated token account."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "attendee"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "registration",
          "docs": [
            "Closed; rent goes back to the attendee."
          ],
          "writable": true
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "registration.attendee",
                "account": "registration"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "closeEvent",
      "discriminator": [
        117,
        114,
        193,
        54,
        49,
        25,
        75,
        194
      ],
      "accounts": [
        {
          "name": "host",
          "writable": true
        },
        {
          "name": "event",
          "writable": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "event"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "createEvent",
      "discriminator": [
        49,
        219,
        29,
        203,
        22,
        98,
        100,
        87
      ],
      "accounts": [
        {
          "name": "host",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "hostProfile",
          "docs": [
            "Created if missing (unverified); the host pays."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  104,
                  111,
                  115,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "host"
              }
            ]
          }
        },
        {
          "name": "event",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  118,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "host"
              },
              {
                "kind": "arg",
                "path": "eventId"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "docs": [
            "Holds every deposit. Its authority is the Event PDA, so only program logic moves funds."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "event"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "eventId",
          "type": "u64"
        },
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "createEventArgs"
            }
          }
        }
      ]
    },
    {
      "name": "finalize",
      "discriminator": [
        171,
        61,
        218,
        56,
        127,
        115,
        12,
        217
      ],
      "accounts": [
        {
          "name": "event",
          "writable": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "event"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "initializeConfig",
      "discriminator": [
        208,
        127,
        21,
        1,
        194,
        190,
        196,
        70
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasury"
        },
        {
          "name": "treasuryMint"
        },
        {
          "name": "program",
          "docs": [
            "Only the program's upgrade authority (the deployer) may initialize."
          ],
          "address": "BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8"
        },
        {
          "name": "programData"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "feeBps",
          "type": "u16"
        },
        {
          "name": "minReputationDeposit",
          "type": "u64"
        }
      ]
    },
    {
      "name": "markNoShow",
      "discriminator": [
        134,
        214,
        246,
        140,
        19,
        219,
        144,
        115
      ],
      "accounts": [
        {
          "name": "caller",
          "docs": [
            "Anyone. Receives the Registration's rent for doing the work."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "event",
          "writable": true,
          "relations": [
            "registration"
          ]
        },
        {
          "name": "registration",
          "writable": true
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "registration.attendee",
                "account": "registration"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "register",
      "discriminator": [
        211,
        124,
        67,
        15,
        211,
        194,
        178,
        240
      ],
      "accounts": [
        {
          "name": "attendee",
          "writable": true,
          "signer": true
        },
        {
          "name": "event",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "event"
              }
            ]
          }
        },
        {
          "name": "attendeeToken",
          "writable": true
        },
        {
          "name": "profile",
          "docs": [
            "Created on first RSVP; the attendee pays."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "attendee"
              }
            ]
          }
        },
        {
          "name": "registration",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "event"
              },
              {
                "kind": "account",
                "path": "attendee"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "ticketPubkey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "setHostVerified",
      "discriminator": [
        142,
        55,
        20,
        223,
        173,
        183,
        196,
        254
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "hostProfile",
          "docs": [
            "Created if missing; the admin pays."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  104,
                  111,
                  115,
                  116
                ]
              },
              {
                "kind": "arg",
                "path": "host"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "host",
          "type": "pubkey"
        },
        {
          "name": "verified",
          "type": "bool"
        }
      ]
    },
    {
      "name": "setScannerKey",
      "discriminator": [
        217,
        50,
        232,
        31,
        249,
        164,
        219,
        25
      ],
      "accounts": [
        {
          "name": "host",
          "signer": true,
          "relations": [
            "event"
          ]
        },
        {
          "name": "event",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "newKey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "newTreasury",
          "docs": [
            "Pass to move the treasury. Must hold the same mint."
          ],
          "optional": true
        }
      ],
      "args": [
        {
          "name": "feeBps",
          "type": {
            "option": "u16"
          }
        },
        {
          "name": "minReputationDeposit",
          "type": {
            "option": "u64"
          }
        },
        {
          "name": "newAdmin",
          "type": {
            "option": "pubkey"
          }
        }
      ]
    },
    {
      "name": "updateTicketKey",
      "discriminator": [
        30,
        181,
        46,
        235,
        45,
        221,
        122,
        14
      ],
      "accounts": [
        {
          "name": "attendee",
          "signer": true,
          "relations": [
            "registration"
          ]
        },
        {
          "name": "event",
          "relations": [
            "registration"
          ]
        },
        {
          "name": "registration",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "newTicketPubkey",
          "type": "pubkey"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "event",
      "discriminator": [
        125,
        192,
        125,
        158,
        9,
        115,
        152,
        233
      ]
    },
    {
      "name": "hostProfile",
      "discriminator": [
        94,
        7,
        161,
        56,
        202,
        18,
        30,
        67
      ]
    },
    {
      "name": "registration",
      "discriminator": [
        158,
        129,
        230,
        90,
        93,
        95,
        101,
        55
      ]
    },
    {
      "name": "userProfile",
      "discriminator": [
        32,
        37,
        119,
        205,
        179,
        180,
        13,
        194
      ]
    }
  ],
  "events": [
    {
      "name": "claimed",
      "discriminator": [
        217,
        192,
        123,
        72,
        108,
        150,
        248,
        33
      ]
    },
    {
      "name": "eventFinalized",
      "discriminator": [
        188,
        228,
        89,
        208,
        178,
        9,
        90,
        170
      ]
    },
    {
      "name": "noShowMarked",
      "discriminator": [
        213,
        207,
        148,
        21,
        177,
        237,
        158,
        82
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "feeTooHigh",
      "msg": "Fee is above the 10% cap"
    },
    {
      "code": 6001,
      "name": "unauthorized",
      "msg": "This signer is not allowed to do that"
    },
    {
      "code": 6002,
      "name": "wrongMint",
      "msg": "Events must use the ShowUp USDC mint"
    },
    {
      "code": 6003,
      "name": "treasuryMintMismatch",
      "msg": "The treasury must hold the same mint"
    },
    {
      "code": 6004,
      "name": "invalidDeposit",
      "msg": "Deposit must be more than zero"
    },
    {
      "code": 6005,
      "name": "invalidCapacity",
      "msg": "Capacity must be more than zero"
    },
    {
      "code": 6006,
      "name": "invalidTimes",
      "msg": "Times must satisfy now < cancel deadline <= start < check-in close"
    },
    {
      "code": 6007,
      "name": "eventNotOpen",
      "msg": "The event is not open"
    },
    {
      "code": 6008,
      "name": "eventNotFinalized",
      "msg": "The event is not finalized"
    },
    {
      "code": 6009,
      "name": "eventStarted",
      "msg": "The event has already started"
    },
    {
      "code": 6010,
      "name": "eventFull",
      "msg": "The event is full"
    },
    {
      "code": 6011,
      "name": "hostCannotRegister",
      "msg": "Hosts can't RSVP to their own event"
    },
    {
      "code": 6012,
      "name": "notRegistered",
      "msg": "This RSVP is not in the registered state"
    },
    {
      "code": 6013,
      "name": "alreadyAttended",
      "msg": "Already checked in"
    },
    {
      "code": 6014,
      "name": "checkInNotOpen",
      "msg": "Check-in is not open yet"
    },
    {
      "code": 6015,
      "name": "checkInClosed",
      "msg": "Check-in has closed"
    },
    {
      "code": 6016,
      "name": "cancelDeadlinePassed",
      "msg": "Free cancellation has ended"
    },
    {
      "code": 6017,
      "name": "checkInStillOpen",
      "msg": "Check-in is still open"
    },
    {
      "code": 6018,
      "name": "noAttendees",
      "msg": "Nobody attended this event"
    },
    {
      "code": 6019,
      "name": "isNoShow",
      "msg": "This person didn't come: use mark_no_show"
    },
    {
      "code": 6020,
      "name": "unresolved",
      "msg": "Some RSVPs are not settled yet"
    },
    {
      "code": 6021,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "claimed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "event",
            "type": "pubkey"
          },
          {
            "name": "attendee",
            "type": "pubkey"
          },
          {
            "name": "deposit",
            "type": "u64"
          },
          {
            "name": "payout",
            "docs": [
              "Total sent to the attendee (deposit + share, or the refunded deposit)."
            ],
            "type": "u64"
          },
          {
            "name": "refund",
            "docs": [
              "True for refunds (cancelled event, or nobody attended)."
            ],
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "config",
      "docs": [
        "Global settings. PDA [\"config\"]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "treasury",
            "docs": [
              "Token account that receives the protocol fee and rounding dust."
            ],
            "type": "pubkey"
          },
          {
            "name": "treasuryMint",
            "type": "pubkey"
          },
          {
            "name": "feeBps",
            "type": "u16"
          },
          {
            "name": "minReputationDeposit",
            "docs": [
              "Events with a smaller base deposit never change reputation."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "createEventArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "baseDeposit",
            "type": "u64"
          },
          {
            "name": "capacity",
            "type": "u32"
          },
          {
            "name": "startTs",
            "type": "i64"
          },
          {
            "name": "cancelDeadline",
            "type": "i64"
          },
          {
            "name": "checkinCloseTs",
            "type": "i64"
          },
          {
            "name": "scannerKey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "event",
      "docs": [
        "PDA [\"event\", host, event_id (u64 LE)]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "host",
            "type": "pubkey"
          },
          {
            "name": "eventId",
            "type": "u64"
          },
          {
            "name": "scannerKey",
            "docs": [
              "Key allowed to check people in besides the host (the door phone)."
            ],
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "baseDeposit",
            "type": "u64"
          },
          {
            "name": "capacity",
            "type": "u32"
          },
          {
            "name": "registeredCount",
            "type": "u32"
          },
          {
            "name": "startTs",
            "type": "i64"
          },
          {
            "name": "cancelDeadline",
            "type": "i64"
          },
          {
            "name": "checkinCloseTs",
            "type": "i64"
          },
          {
            "name": "totalDeposits",
            "type": "u64"
          },
          {
            "name": "attendedCount",
            "type": "u32"
          },
          {
            "name": "attendedDeposits",
            "type": "u64"
          },
          {
            "name": "feeTaken",
            "type": "u64"
          },
          {
            "name": "distributable",
            "type": "u64"
          },
          {
            "name": "resolvedCount",
            "type": "u32"
          },
          {
            "name": "reputationEligible",
            "docs": [
              "Snapshot at creation: host verified AND base_deposit >= min_reputation_deposit."
            ],
            "type": "bool"
          },
          {
            "name": "feeBps",
            "docs": [
              "Snapshot of Config.fee_bps at creation, so the fee shown at RSVP is the fee charged."
            ],
            "type": "u16"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "eventStatus"
              }
            }
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "eventFinalized",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "event",
            "type": "pubkey"
          },
          {
            "name": "fee",
            "type": "u64"
          },
          {
            "name": "distributable",
            "type": "u64"
          },
          {
            "name": "attendedCount",
            "type": "u32"
          },
          {
            "name": "registeredCount",
            "type": "u32"
          }
        ]
      }
    },
    {
      "name": "eventStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "finalized"
          },
          {
            "name": "cancelled"
          }
        ]
      }
    },
    {
      "name": "hostProfile",
      "docs": [
        "PDA [\"host\", host]. Only verified hosts' events count toward reputation."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "host",
            "type": "pubkey"
          },
          {
            "name": "verified",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "noShowMarked",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "event",
            "type": "pubkey"
          },
          {
            "name": "attendee",
            "type": "pubkey"
          },
          {
            "name": "deposit",
            "type": "u64"
          },
          {
            "name": "reputation",
            "docs": [
              "True when the no-show was recorded on the attendee's profile."
            ],
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "regStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "registered"
          },
          {
            "name": "attended"
          }
        ]
      }
    },
    {
      "name": "registration",
      "docs": [
        "PDA [\"reg\", event, attendee]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "attendee",
            "type": "pubkey"
          },
          {
            "name": "event",
            "docs": [
              "Stored so the app can list an event's RSVPs with one memcmp filter."
            ],
            "type": "pubkey"
          },
          {
            "name": "deposit",
            "type": "u64"
          },
          {
            "name": "ticketPubkey",
            "docs": [
              "Public half of the ticket key that signs the rotating QR code."
            ],
            "type": "pubkey"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "regStatus"
              }
            }
          },
          {
            "name": "checkedInAt",
            "docs": [
              "Unix time of check-in, 0 until checked in."
            ],
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "userProfile",
      "docs": [
        "PDA [\"profile\", user]. The wallet's reliability record."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "attended",
            "type": "u32"
          },
          {
            "name": "noShows",
            "type": "u32"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "checkinOpensBeforeStartSecs",
      "docs": [
        "Check-in opens this many seconds before the event starts."
      ],
      "type": "i64",
      "value": "7200"
    },
    {
      "name": "configSeed",
      "type": "bytes",
      "value": "[99, 111, 110, 102, 105, 103]"
    },
    {
      "name": "eventSeed",
      "type": "bytes",
      "value": "[101, 118, 101, 110, 116]"
    },
    {
      "name": "hostSeed",
      "type": "bytes",
      "value": "[104, 111, 115, 116]"
    },
    {
      "name": "maxFeeBps",
      "docs": [
        "Hard cap on the protocol fee: 10% of no-show deposits, never more."
      ],
      "type": "u16",
      "value": "1000"
    },
    {
      "name": "profileSeed",
      "type": "bytes",
      "value": "[112, 114, 111, 102, 105, 108, 101]"
    },
    {
      "name": "regSeed",
      "type": "bytes",
      "value": "[114, 101, 103]"
    },
    {
      "name": "vaultSeed",
      "type": "bytes",
      "value": "[118, 97, 117, 108, 116]"
    }
  ]
};
