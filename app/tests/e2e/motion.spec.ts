import { expect, test, type Page } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

test.use({ reducedMotion: "reduce" });

async function runningAnimations(page: Page): Promise<string[]> {
  // Give any 0.01ms animations a moment to finish, then list what is still running.
  await page.waitForTimeout(300);
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === "running")
      .map((a) => {
        const el = (a.effect as KeyframeEffect | null)?.target as Element | null;
        return `${(a as CSSAnimation).animationName ?? "animation"} on ${el?.tagName ?? "?"}.${String(el?.className ?? "").slice(0, 60)}`;
      }),
  );
}

test("reduced motion: nothing keeps animating", async ({ page }) => {
  const pda = await anUpcomingEventPda();
  for (const route of ["/", `/e/${pda}`, "/tickets", "/host", "/profile"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle").catch(() => {});
    expect(await runningAnimations(page), route).toEqual([]);
  }
});
