"use client";
// The door scanner's camera: a live preview inside the scan frame that reads ticket QR
// codes with @zxing/browser.
//
// Each start owns its stream. React (Strict Mode in development, and remounts) can start and
// clean up an effect twice in a row; sharing one <video> between two zxing readers made the
// second start lose its picture ("play() interrupted by a new load request"). So: get our
// own stream, attach it, wait until it plays, then decode from the playing element, and on
// cleanup stop only our tracks and detach only if the element still shows our stream.
import { useEffect, useRef, useState } from "react";

type Props = { paused: boolean; onCode: (code: string) => void };

export function DoorCamera({ paused, onCode }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const latest = useRef({ paused, onCode });
  useEffect(() => {
    latest.current = { paused, onCode };
  }, [paused, onCode]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let stopDecoding: (() => void) | null = null;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no camera"), { name: "NotFoundError" });
      // Prefer the back camera on phones; laptops just use their webcam.
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (cancelled) return;
      el.srcObject = stream;
      await el.play().catch(() => undefined); // autoplay of a muted inline video is allowed
      if (cancelled) return;
      setLive(true);
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (cancelled) return;
      const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
      const controls = await reader.decodeFromVideoElement(el, (res) => {
        if (res && !latest.current.paused) latest.current.onCode(res.getText());
      });
      if (cancelled) controls.stop();
      else stopDecoding = () => controls.stop();
    })().catch((e: { name?: string }) => {
      if (cancelled) return;
      setError(
        e?.name === "NotAllowedError"
          ? "Camera access is blocked. Allow the camera for this site in your browser settings, or use Find by name."
          : e?.name === "NotReadableError"
            ? "The camera is busy in another app or tab. Close it there and reload this page, or use Find by name."
            : "No camera found on this device. Use Find by name, or open this page on a phone.",
      );
    });

    return () => {
      cancelled = true;
      stopDecoding?.();
      stream?.getTracks().forEach((t) => t.stop());
      if (el.srcObject === stream) el.srcObject = null;
    };
  }, []);

  return (
    <div className="relative mx-auto mt-10 h-[300px] w-[240px]">
      <video
        ref={video}
        muted
        playsInline
        autoPlay
        data-live={live ? "true" : "false"}
        className="absolute inset-[10px] h-[280px] w-[220px] rounded-[14px] object-cover"
        aria-label="Camera view"
      />
      {error ? (
        <p role="alert" className="absolute inset-[18px] m-0 flex items-center text-center text-[14px] leading-[1.4] text-[#B9B8D6]">
          {error}
        </p>
      ) : null}
      {(["left-0 top-0 border-l-4 border-t-4 rounded-tl-[18px]", "right-0 top-0 border-r-4 border-t-4 rounded-tr-[18px]", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-[18px]", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-[18px]"] as const).map((c) => (
        <div key={c} aria-hidden="true" className={`absolute size-10 border-white ${c}`} />
      ))}
      {paused || error ? null : (
        <div
          aria-hidden="true"
          className="absolute left-2.5 right-2.5 top-3 z-[2] h-[3px] animate-scan rounded-sm bg-money"
          style={{ "--scan-distance": "270px" } as React.CSSProperties}
        />
      )}
    </div>
  );
}
