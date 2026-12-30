import { useEffect, useRef, useState } from 'react';
import { subscribeGamepadConnection } from '../lib/gamepadEngine';

interface ToastPayload {
  connected: boolean;
  padName: string;
  id: number;
}

const TOAST_DURATION_MS = 2800;

function formatPadLabel(raw: string): string {
  const cleaned = raw
    .replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '')
    .replace(/\s*\([^)]*STANDARD GAMEPAD[^)]*\)/gi, '')
    .trim();
  const label = cleaned || raw.trim() || '标准手柄';
  return label.length > 30 ? `${label.slice(0, 29)}…` : label;
}

function PixelGamepadIcon({ connected }: { connected: boolean }) {
  const bodyColor = connected ? '#e8caa0' : '#a38b70';
  const shadeColor = connected ? '#c49a6c' : '#7d6852';
  const accentA = connected ? '#4ade80' : '#78716c';
  const accentB = connected ? '#facc15' : '#57534e';

  return (
    <svg
      width="22"
      height="16"
      viewBox="0 0 11 8"
      fill="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Top & bottom outline */}
      <rect x="2" y="0" width="7" height="1" fill="#1a0d05" />
      <rect x="1" y="1" width="1" height="1" fill="#1a0d05" />
      <rect x="9" y="1" width="1" height="1" fill="#1a0d05" />
      <rect x="0" y="2" width="1" height="4" fill="#1a0d05" />
      <rect x="10" y="2" width="1" height="4" fill="#1a0d05" />
      <rect x="1" y="6" width="2" height="1" fill="#1a0d05" />
      <rect x="8" y="6" width="2" height="1" fill="#1a0d05" />
      <rect x="3" y="5" width="5" height="1" fill="#1a0d05" />
      {/* Body fill */}
      <rect x="2" y="1" width="7" height="4" fill={bodyColor} />
      <rect x="1" y="2" width="1" height="4" fill={bodyColor} />
      <rect x="9" y="2" width="1" height="4" fill={bodyColor} />
      <rect x="2" y="5" width="1" height="1" fill={shadeColor} />
      <rect x="8" y="5" width="1" height="1" fill={shadeColor} />
      <rect x="3" y="4" width="5" height="1" fill={shadeColor} />
      {/* Left D-pad */}
      <rect x="3" y="2" width="1" height="3" fill="#2a170b" />
      <rect x="2" y="3" width="3" height="1" fill="#2a170b" />
      {/* Right face buttons */}
      <rect x="7" y="2" width="1" height="1" fill={accentB} />
      <rect x="8" y="3" width="1" height="1" fill={accentA} />
      {/* Center status pixel */}
      <rect x="5" y="2" width="1" height="1" fill={connected ? '#4ade80' : '#f87171'} />
    </svg>
  );
}

export function GamepadToast() {
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const unsub = subscribeGamepadConnection(({ connected, padName }) => {
      seqRef.current += 1;
      setToast({ connected, padName, id: seqRef.current });

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, TOAST_DURATION_MS);
    });

    return () => {
      unsub();
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  if (!toast) return null;

  const label = formatPadLabel(toast.padName);

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      data-gamepad-toast={toast.connected ? 'connected' : 'disconnected'}
      className="fixed bottom-[max(1rem,var(--safe-bottom))] left-1/2 -translate-x-1/2 z-[120] pointer-events-none select-none"
    >
      <div className="flex items-center gap-2.5 border-2 border-[#2a170b] bg-[#3a2212] px-3.5 py-2 text-[#fef3c7] shadow-[0_3px_0_#1a0d05,inset_0_2px_0_#6b3f20]">
        <PixelGamepadIcon connected={toast.connected} />
        <span
          className={`h-2 w-2 shrink-0 border border-[#1a0d05] ${
            toast.connected ? 'bg-[#4ade80]' : 'bg-[#f87171]'
          }`}
        />
        <span className="whitespace-nowrap text-xs font-bold tracking-wide">
          {toast.connected ? '手柄已连接' : '手柄已断开'}
        </span>
        <span className="text-[#c9a477]">·</span>
        <span className="max-w-[200px] truncate text-xs text-[#fde68a]">
          {label}
        </span>
      </div>
    </div>
  );
}

export default GamepadToast;
