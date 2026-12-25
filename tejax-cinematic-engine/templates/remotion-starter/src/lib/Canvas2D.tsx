import React, { useLayoutEffect, useRef } from 'react';
import { useCurrentFrame } from 'remotion';

/** Frame-deterministic canvas: scales internal backing store cleanly by DPR (e.g. 2x at 4K) while keeping logical coords identical. */
export const Canvas2D: React.FC<{
  width: number; height: number; displayWidth?: number; displayHeight?: number;
  useDpr?: boolean;
  draw: (ctx: CanvasRenderingContext2D, frame: number) => void;
  style?: React.CSSProperties;
}> = ({ width, height, displayWidth, displayHeight, useDpr, draw, style }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  const shouldScale = useDpr ?? (displayWidth === undefined && displayHeight === undefined);
  const dpr = shouldScale && typeof window !== 'undefined' ? Math.min(3, Math.max(1, window.devicePixelRatio || 1)) : 1;
  const bufW = Math.round(width * dpr);
  const bufH = Math.round(height * dpr);

  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    draw(ctx, frame);
  });

  return (
    <canvas
      ref={ref}
      width={bufW}
      height={bufH}
      style={{ position: 'absolute', left: 0, top: 0, width: displayWidth ?? width, height: displayHeight ?? height, ...style }}
    />
  );
};
