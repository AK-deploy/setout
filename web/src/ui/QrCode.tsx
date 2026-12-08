import QRCode from 'qrcode';
import { useMemo } from 'react';

/**
 * A QR code as crisp SVG squares with no quiet zone, so its printed size is exactly the size given. The ground is white
 * and the squares are black on every surface, so a code scans the same on the page, on the print sheet and in the
 * handoff block (the colours are the tokens --white and --black, set in the stylesheet, not literals here).
 */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.modules.data[y * n + x]) d += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { size: n, path: d };
  }, [text]);
  return (
    <svg className={className} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect className="qr-ground" width={size} height={size} />
      <path className="qr-ink" d={path} />
    </svg>
  );
}
