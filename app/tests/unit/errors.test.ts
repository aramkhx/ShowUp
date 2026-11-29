import { describe, expect, it } from "vitest";
import idl from "@showup/shared/idl/showup.json";
import { explainError } from "@/lib/solana/errors";

describe("explainError", () => {
  it("has its own copy for every ShowUp program error", () => {
    for (const e of (idl as { errors: { code: number; name: string }[] }).errors) {
      const x = explainError({ message: `custom program error: 0x${e.code.toString(16)}` });
      expect(x.code, e.name).toBe(e.name);
      expect(x.title).not.toBe("Something went wrong.");
      expect(x.action.length).toBeGreaterThan(0);
    }
  });

  it("wallet rejection", () => {
    expect(explainError(new Error("User rejected the request.")).title).toMatch(/closed the request/);
  });

  it("not enough SOL", () => {
    expect(explainError({ message: "Transfer: insufficient lamports 100, need 2000" }).title).toMatch(/SOL/);
    expect(explainError({ message: "Attempt to debit an account but found no record of a prior credit." }).title).toMatch(/SOL/);
  });

  it("not enough USDC (token program error 1) is not reported as SOL", () => {
    const logs = "Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA failed: custom program error: 0x1";
    expect(explainError({ message: logs }).title).toMatch(/USDC/);
    expect(explainError({ message: "Program log: Error: insufficient funds" }).title).toMatch(/USDC/);
  });

  it("expired blockhash and rate limits", () => {
    expect(explainError(new Error("Blockhash not found")).title).toMatch(/too long/);
    expect(explainError(new Error("TransactionExpiredBlockheightExceededError: Signature expired")).title).toMatch(/too long/);
    expect(explainError(new Error("429 Too Many Requests")).title).toMatch(/busy/);
  });
});
