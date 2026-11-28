import { describe, expect, it } from "vitest";
import { localToUnix, schedule, splitPlace, unixToLocal, validate, type CreateForm } from "@/lib/host/form";

const form = (over: Partial<CreateForm> = {}): CreateForm => ({
  title: "Builders meetup",
  date: "2026-12-16",
  start: "19:00",
  end: "22:00",
  place: "Rooftop café, Student Union",
  description: "",
  capacity: 80,
  deposit: "10.00",
  cancelHours: 24,
  ...over,
});
const NOW = localToUnix("2026-12-01", "12:00")!;

describe("schedule", () => {
  it("turns local fields into the on-chain times", () => {
    const s = schedule(form())!;
    expect(s.endTs - s.startTs).toBe(3 * 3600);
    expect(s.startTs - s.cancelDeadline).toBe(24 * 3600);
    expect(unixToLocal(s.startTs)).toEqual({ date: "2026-12-16", time: "19:00" });
  });
  it("treats an end before the start as past midnight", () => {
    const s = schedule(form({ start: "22:00", end: "01:00" }))!;
    expect(s.endTs - s.startTs).toBe(3 * 3600);
  });
  it("rejects impossible dates", () => {
    expect(localToUnix("2026-02-30", "10:00")).toBeNull();
    expect(localToUnix("", "10:00")).toBeNull();
    expect(schedule(form({ start: "" }))).toBeNull();
  });
});

describe("validate", () => {
  it("accepts the design's example", () => {
    const v = validate(form(), NOW);
    expect(v.errors).toEqual({});
    expect(v.base).toBe(10_000_000n);
  });
  it("catches each field", () => {
    expect(validate(form({ title: " " }), NOW).errors.title).toBeTruthy();
    expect(validate(form({ date: "2026-11-30" }), NOW).errors.when).toMatch(/already passed/);
    // Starts in 2 hours with 24 h free cancellation: the deadline is in the past.
    expect(validate(form({ date: "2026-12-01", start: "14:00", end: "16:00" }), NOW).errors.when).toMatch(/cancellation/);
    expect(validate(form({ date: "2026-12-01", start: "14:00", end: "16:00", cancelHours: 1 }), NOW).errors.when).toBeUndefined();
    expect(validate(form({ place: "" }), NOW).errors.place).toBeTruthy();
    expect(validate(form({ capacity: 0 }), NOW).errors.capacity).toBeTruthy();
    expect(validate(form({ deposit: "0" }), NOW).errors.deposit).toMatch(/more than 0/);
    expect(validate(form({ deposit: "abc" }), NOW).errors.deposit).toBeTruthy();
  });
});

describe("splitPlace", () => {
  it("splits on the first comma", () => {
    expect(splitPlace("Rooftop café, Student Union")).toEqual({ place: "Rooftop café", place_detail: "Student Union" });
    expect(splitPlace("Room 204, Engineering faculty, 2nd floor")).toEqual({ place: "Room 204", place_detail: "Engineering faculty, 2nd floor" });
    expect(splitPlace("Library")).toEqual({ place: "Library", place_detail: "" });
  });
});
