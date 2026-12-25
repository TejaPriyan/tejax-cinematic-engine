import React from 'react';
import { useScene } from '../lib/scene-context';
import { BRAND } from '../lib/brand';
import { easeOutExpo, pf } from '../lib/easing';
import { monoStyle } from '../typography/Typography';

/** Region guaranteed clear of Instagram UI (configurable in project.meta.safeArea) */
export const SafeBox: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => {
  const { safe } = useScene();
  return <div style={{ position: 'absolute', left: safe.left, right: safe.right, top: safe.top, bottom: safe.bottom, ...style }}>{children}</div>;
};

/** Mono kicker with a red bar that wipes in (FPS independent) */
export const Kicker: React.FC<{ text: string; startFrame: number; size?: number; color?: string }> = ({ text, startFrame, size = 28, color }) => {
  const { frame, fps, pal } = useScene();
  const p = easeOutExpo(pf(frame, startFrame, (14 * fps) / 30));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, opacity: p }}>
      <div style={{ width: 64 * p, height: 5, background: BRAND.red, boxShadow: `0 0 16px ${pal.glow}` }} />
      <div style={{ ...monoStyle, fontSize: size, color: color ?? pal.ink }}>{text.slice(0, Math.ceil(text.length * p))}</div>
    </div>
  );
};
