// A QR code drawn as one SVG path in Ink (crisp at any size, no canvas).
import QRCode from "qrcode";
import { useMemo } from "react";

export function QrCode({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { d, n } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    let path = "";
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (qr.modules.get(x, y)) path += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { d: path, n: count };
  }, [value]);

  return (
    <svg role="img" aria-label={label} data-code={value} width={size} height={size} viewBox={`-1 -1 ${n + 2} ${n + 2}`} shapeRendering="crispEdges">
      <rect x={-1} y={-1} width={n + 2} height={n + 2} fill="#FFFFFF" />
      <path d={d} fill="#17153B" />
    </svg>
  );
}
