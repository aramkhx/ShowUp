"use client";
// Bottom sheet on phones, centered window from 760px (design: confirm-rsvp, web-connect-wallet).
// Built on <dialog>.showModal(): focus trap, Esc to close and an inert page come for free;
// focus returns to whatever opened it. Motion (rise / scale-in, and the same on the way out)
// is CSS on `dialog.sheet` in globals.css; the content stays mounted until the exit ends.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

export function Sheet({
  open,
  onClose,
  title,
  titleId,
  children,
  closeButton = false,
  handle = true,
  wide = false,
  className = "",
  bodyClassName = "",
}: {
  open: boolean;
  onClose: () => void;
  /** Accessible name. Pass `titleId` instead when the heading is rendered inside children. */
  title?: string;
  titleId?: string;
  children: ReactNode;
  closeButton?: boolean;
  handle?: boolean;
  /** Wider window on browser (e.g. the two-panel connect window). */
  wide?: boolean;
  className?: string;
  /** Extra classes for the padded body (e.g. `web:p-0` for edge-to-edge panels). */
  bodyClassName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const fallbackId = useId();
  // Keep the content while the sheet animates closed (380ms), then drop it.
  const [closing, setClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setClosing(true);
  }
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setClosing(false), 400);
    return () => clearTimeout(t);
  }, [closing]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Close on unmount too (pages stay mounted-but-hidden under Cache Components).
  useEffect(() => () => ref.current?.close(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId ?? (title ? fallbackId : undefined)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // tap on the backdrop
      }}
      className={[
        "m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto bg-white p-0 text-ink",
        "fixed inset-x-0 bottom-0 top-auto rounded-t-[30px]",
        "sheet",
        "min-[760px]:inset-0 min-[760px]:m-auto min-[760px]:h-fit min-[760px]:rounded-[30px]",
        wide ? "min-[760px]:max-w-[900px]" : "min-[760px]:max-w-[480px]",
        className,
      ].join(" ")}
    >
      {open || closing ? (
        <div className={`relative px-[22px] pb-[22px] pt-3 ${bodyClassName}`}>
          {handle ? <div aria-hidden="true" className="mx-auto h-[5px] w-10 rounded-[3px] bg-[#D5D6E2] min-[760px]:hidden" /> : null}
          {title ? (
            <h2 id={fallbackId} className="sr-only">
              {title}
            </h2>
          ) : null}
          {closeButton ? (
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className={`absolute right-3.5 top-3.5 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-ground text-ink ${wide ? "web:right-4 web:top-4 web:bg-white/12 web:text-white" : ""}`}
            >
              <Icon name="close" />
            </button>
          ) : null}
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
