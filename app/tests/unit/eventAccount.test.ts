import { describe, expect, it } from "vitest";
import { decodeEvent } from "@/lib/hooks/useEventAccount";

describe("decodeEvent", () => {
  it("treats a missing or emptied account as closed", () => {
    expect(decodeEvent(null)).toBeNull();
    expect(decodeEvent({ data: Buffer.alloc(0), lamports: 0 })).toBeNull();
  });
  it("rejects data that isn't an Event", () => {
    expect(() => decodeEvent({ data: Buffer.alloc(64, 1), lamports: 1 })).toThrow();
  });
});
