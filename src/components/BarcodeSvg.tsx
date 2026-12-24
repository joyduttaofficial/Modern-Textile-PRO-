import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  showValue?: boolean;
  className?: string;
}

export const BarcodeSvg: React.FC<BarcodeSvgProps> = ({
  value,
  height = 36,
  width = 1.4,
  showValue = false,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = svgRef.current;
    const safeVal = (value || 'ROLL').trim();
    if (!el || !safeVal) return;
    try {
      JsBarcode(el, safeVal, {
        format: 'CODE128',
        width,
        height,
        displayValue: showValue,
        fontSize: 10,
        margin: 0,
        background: 'transparent',
        lineColor: '#0f172a',
      });
    } catch {
      // Fallback gracefully if string contains unsupported characters
    }
  }, [value, height, width, showValue]);

  return <svg ref={svgRef} className={className} role="img" aria-label={`Barcode ${value}`} />;
};
