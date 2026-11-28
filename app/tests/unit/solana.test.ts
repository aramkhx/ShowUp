import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { explainError, programErrorName } from "@/lib/solana/errors";
import { configPda, eventPda, profilePda, regPda, u64le, vaultPda } from "@/lib/solana/pdas";

const PROGRAM = new PublicKey("BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8");

describe("PDAs", () => {
  it("match the devnet config address", () => {
    // program/deployments/devnet.json
    expect(configPda(PROGRAM).toBase58()).toBe("329w9Us88VPqUXoenTHrah3ccehc4NgjvJ5KePCE8ZcX");
  });

  it("encode event ids as u64 little-endian", () => {
    expect(Array.from(u64le(1n))).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(Array.from(u64le(2n ** 64n - 1n))).toEqual([255, 255, 255, 255, 255, 255, 255, 255]);
  });

  it("are deterministic and distinct per seed", () => {
    const host = new PublicKey("74gSEY7yyAxZpqAjTwxJ64jjkxxznCrTn1ZcLDyuRAQH");
    const user = new PublicKey("4sA5hDBv2jaU43E147SbzSgEEZ4fhqCr9wR4kLY7Mv29");
    const e1 = eventPda(host, 1n, PROGRAM);
    expect(eventPda(host, 1n, PROGRAM).equals(e1)).toBe(true);
    expect(eventPda(host, 2n, PROGRAM).equals(e1)).toBe(false);
    const all = [e1, vaultPda(e1, PROGRAM), regPda(e1, user, PROGRAM), profilePda(user, PROGRAM)];
    expect(new Set(all.map((k) => k.toBase58())).size).toBe(4);
  });
});

describe("errors", () => {
  it("maps program error codes to plain copy", () => {
    // EventFull is the 11th variant: 6000 + 10
    expect(programErrorName({ InstructionError: [0, { Custom: 6010 }] })).toBe("EventFull");
    expect(programErrorName(new Error("custom program error: 0x177a"))).toBe("EventFull");
    expect(explainError(new Error("Error Number: 6016. ")).title).toBe("Free cancellation has ended.");
  });

  it("explains wallet and network failures", () => {
    expect(explainError(new Error("User rejected the request.")).title).toMatch(/closed the request/);
    expect(explainError(new Error("Blockhash not found")).title).toMatch(/too long/);
    expect(explainError(new Error("boom")).action).toMatch(/Try again/);
  });
});
