import { describe, expect, it } from "vitest";
import { edgeFor, resolveEdge } from "@/lib/hooks/useEdgeColors";

describe("edge colours for overscroll", () => {
  it("top colour in the upper half, bottom colour in the lower half", () => {
    expect(edgeFor(0, 2000, 800, "blue", "ground")).toBe("blue");
    expect(edgeFor(599, 2000, 800, "blue", "ground")).toBe("blue");
    expect(edgeFor(601, 2000, 800, "blue", "ground")).toBe("ground");
    expect(edgeFor(1200, 2000, 800, "blue", "ground")).toBe("ground");
  });
  it("a page that doesn't scroll uses the top colour", () => {
    expect(edgeFor(0, 700, 800, "night", "ground")).toBe("night");
  });
  it("phone and browser can differ", () => {
    expect(resolveEdge({ phone: "blue", web: "ground" }, false)).toBe("blue");
    expect(resolveEdge({ phone: "blue", web: "ground" }, true)).toBe("ground");
    expect(resolveEdge("night", true)).toBe("night");
  });
});
