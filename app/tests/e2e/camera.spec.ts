import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import QRCode from "qrcode";

// The door camera with Chrome's fake webcam showing a QR code. Runs against the dev server,
// where React starts effects twice (Strict Mode): the camera must still go live and read.
const CODE = "su1.camera-test";

test("door camera goes live and reads a QR code", async ({ isMobile, baseURL }) => {
  test.skip(Boolean(isMobile), "runs once, in its own browser");
  test.setTimeout(90_000);

  // 1. A 640x480 JPEG of the QR code, used as the fake camera's video (MJPEG).
  const dir = mkdtempSync(join(tmpdir(), "showup-cam-"));
  const frame = join(dir, "qr.mjpeg");
  const maker = await chromium.launch({ channel: "chrome" });
  const draw = await maker.newPage({ viewport: { width: 640, height: 480 } });
  const png = await QRCode.toDataURL(CODE, { margin: 2, width: 360 });
  await draw.setContent(`<body style="margin:0;background:#fff;display:grid;place-items:center;height:480px"><img src="${png}"></body>`);
  writeFileSync(frame, await draw.screenshot({ type: "jpeg", quality: 95 }));
  await maker.close();

  // 2. A browser whose camera shows that frame, with camera permission granted.
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${frame}`],
  });
  const context = await browser.newContext({ permissions: ["camera"], viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${baseURL}/kit`);
  await page.getByRole("button", { name: "Start camera" }).click();

  await expect(page.locator('video[data-live="true"]')).toBeVisible({ timeout: 20_000 });
  expect(await page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth > 0 && !v.paused)).toBe(true);
  await expect(page.getByTestId("kit-camera-code")).toHaveText(CODE, { timeout: 20_000 });
  await browser.close();
});
