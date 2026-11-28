import { describe, expect, it } from "vitest";
import { configChanges, hasChanges } from "@/lib/admin/config";

const current = { feeBps: 1000, minDeposit: 2_000_000n };

describe("admin config changes", () => {
  it("nothing changed: nothing to send", () => {
    const c = configChanges(current, { feeBps: 1000, minDeposit: "2.00" });
    expect(c).toEqual({ feeBps: null, minDeposit: null, error: null });
    expect(hasChanges(c)).toBe(false);
  });
  it("only the changed field is sent", () => {
    expect(configChanges(current, { feeBps: 500, minDeposit: "2" })).toEqual({ feeBps: 500, minDeposit: null, error: null });
    expect(configChanges(current, { feeBps: 1000, minDeposit: "1.5" })).toEqual({ feeBps: null, minDeposit: 1_500_000n, error: null });
  });
  it("the 10% cap is enforced in the UI too", () => {
    expect(configChanges(current, { feeBps: 1001, minDeposit: "2" }).error).toMatch(/10%/);
    expect(configChanges(current, { feeBps: -1, minDeposit: "2" }).error).toBeTruthy();
  });
  it("rejects a bad deposit", () => {
    expect(configChanges(current, { feeBps: 1000, minDeposit: "abc" }).error).toBeTruthy();
  });
});
