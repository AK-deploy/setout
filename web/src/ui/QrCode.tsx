import QRCode from 'qrcode';
import { useMemo } from 'react';
import { INK, PAPER } from './kit';

/**
 * A QR code as crisp SVG squares with no quiet zone, so its printed size is exactly the size given. The ground is the
 * kit's PAPER and the squares its INK, set as attributes, so a code scans the same on every surface. The class names
 * stay because Live.tsx still shows this code under the old sheet, whose two rules for them go on winning there; under
 * the new look no rule exists and the attributes apply.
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
      <rect className="qr-ground" fill={PAPER} width={size} height={size} />
      <path className="qr-ink" fill={INK} d={path} />
    </svg>
  );
}
