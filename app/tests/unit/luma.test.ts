import { describe, expect, it, vi } from "vitest";
import { handleLuma, isLumaImage, lumaUrl, mapLuma } from "@/lib/api/luma";

describe("lumaUrl", () => {
  it("accepts Luma links in the forms people paste", () => {
    expect(lumaUrl("lu.ma/builders-meetup")).toBe("https://lu.ma/builders-meetup");
    expect(lumaUrl("https://luma.com/abc123?tk=x#top")).toBe("https://luma.com/abc123?tk=x");
    expect(lumaUrl("http://www.lu.ma/abc")).toBe("https://www.lu.ma/abc");
  });
  it("rejects everything else", () => {
    for (const bad of ["", "lu.ma", "lu.ma/", "https://evil.example/lu.ma/x", "https://lu.ma.evil.example/x", "javascript:alert(1)", "ftp://lu.ma/x", 42, null]) {
      expect(lumaUrl(bad)).toBeNull();
    }
  });
});

describe("mapLuma", () => {
  const fixture = {
    title: "  Builders meetup ",
    start: "2026-12-16T19:00:00+01:00",
    end: "2026-12-16T22:00:00+01:00",
    place: "Rooftop café",
    place_detail: "Student Union",
    description: "Demos, then drinks.",
    cover_image_url: "https://images.lumacdn.com/event-covers/abc.jpg",
  };

  it("maps a full page and lists every copied field", () => {
    const r = mapLuma(fixture);
    expect(r).toMatchObject({ title: "Builders meetup", place: "Rooftop café", place_detail: "Student Union", description: "Demos, then drinks." });
    expect(r.start).toBe(Date.parse("2026-12-16T18:00:00Z") / 1000);
    expect(r.end! - r.start!).toBe(3 * 3600);
    expect(r.copied).toEqual(["name", "date", "place", "about", "cover"]);
  });

  it("leaves out missing fields (no chip for them)", () => {
    const r = mapLuma({ title: "Only a title", start: null, cover_image_url: "" });
    expect(r.copied).toEqual(["name"]);
    expect(r.start).toBeNull();
  });

  it("drops covers that aren't on Luma's image hosts and nonsense dates", () => {
    const r = mapLuma({ ...fixture, cover_image_url: "https://evil.example/x.jpg", start: "not a date", end: "2020-01-01" });
    expect(r.cover_image_url).toBeNull();
    expect(r.start).toBeNull();
    expect(r.copied).not.toContain("cover");
    expect(r.copied).not.toContain("date");
    expect(isLumaImage("https://images.lumacdn.com/x.png")).toBe(true);
    expect(isLumaImage("http://images.lumacdn.com/x.png")).toBe(false);
  });

  it("ignores an end before the start", () => {
    expect(mapLuma({ ...fixture, end: "2026-12-16T18:00:00+01:00" }).end).toBeNull();
  });
});

describe("handleLuma", () => {
  it("rejects other hosts without calling Firecrawl", async () => {
    const scrape = vi.fn();
    expect((await handleLuma({ url: "https://eventbrite.com/e/1" }, { configured: true, scrape })).status).toBe(400);
    expect(scrape).not.toHaveBeenCalled();
  });
  it("returns the mapped fields", async () => {
    const res = await handleLuma({ url: "lu.ma/x" }, { configured: true, scrape: async () => ({ title: "Hack night" }) });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Hack night", copied: ["name"] });
  });
  it("explains failures", async () => {
    expect((await handleLuma({ url: "lu.ma/x" }, { configured: true, scrape: async () => Promise.reject(new Error("429")) })).status).toBe(502);
    expect((await handleLuma({ url: "lu.ma/x" }, { configured: true, scrape: async () => ({}) })).status).toBe(422);
  });

  it("without a Firecrawl key: says import isn't set up, and never calls Firecrawl", async () => {
    let called = false;
    const logs: string[] = [];
    const res = await handleLuma(
      { url: "lu.ma/x" },
      { configured: false, scrape: async () => ((called = true), { title: "x" }), log: (m) => logs.push(m) },
    );
    expect(res.status).toBe(503);
    expect((res.body as { error: string }).error).toMatch(/isn't set up/);
    expect(called).toBe(false);
    expect(logs[0]).toMatch(/FIRECRAWL_API_KEY/);
  });

  it("logs Firecrawl's real error for the server, but shows the plain message", async () => {
    const logs: string[] = [];
    const res = await handleLuma({ url: "lu.ma/x" }, { configured: true, scrape: async () => Promise.reject(new Error("403 needs a key")), log: (m) => logs.push(m) });
    expect(res.status).toBe(502);
    expect(logs[0]).toMatch(/403 needs a key/);
  });
});
