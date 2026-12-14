import React, { useRef, useState } from 'react';
import {
  Briefcase,
  Pause,
  Flashlight,
  Map as MapIcon,
  Crosshair,
  ArrowDownToLine,
} from 'lucide-react';
import { PlayerHudSnapshot } from '../types/game';
import { MobileInputState } from '../engine/GameEngine';

interface ZeroHudOverlayProps {
  hud: PlayerHudSnapshot;
  isMobile: boolean;
  onLookDelta: (dx: number, dy: number) => void;
  onMobileMoveChange: (input: MobileInputState) => void;
  onCrouch: () => void;
  onFlashlight: () => void;
  onPrimaryAction: () => void;
  onToggleMap: () => void;
  onOpenInventory: () => void;
  onPause: () => void;
}

export function ZeroHudOverlay({
  hud,
  isMobile,
  onLookDelta,
  onMobileMoveChange,
  onCrouch,
  onFlashlight,
  onPrimaryAction,
  onToggleMap,
  onOpenInventory,
  onPause,
}: ZeroHudOverlayProps) {
  // Floating Left Joystick State
  const [joyActive, setJoyActive] = useState(false);
  const [joyOrigin, setJoyOrigin] = useState({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });

  // Stamina tunnel vignette + injury lens blood opacity (100% Zero-HUD!)
  const staminaDarkness = Math.max(0, (0.65 - hud.stamina) * 0.9);
  const bloodIntensity = hud.bleeding ? 0.85 : hud.health < 0.7 ? 0.55 : 0;

  const handleLeftTouchStart = (e: React.TouchEvent) => {
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchId.current = t.identifier;
    setJoyActive(true);
    setJoyOrigin({ x: t.clientX, y: t.clientY });
    setJoyKnob({ x: 0, y: 0 });
  };

  const handleLeftTouchMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        const dx = t.clientX - joyOrigin.x;
        const dy = t.clientY - joyOrigin.y;
        const maxR = 54;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxR, dist);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        setJoyKnob({ x: kx, y: ky });

        onMobileMoveChange({
          moveX: kx / maxR,
          moveY: -ky / maxR,
          sprint: dist > maxR * 0.78,
        });
      }
    }
  };

  const handleLeftTouchEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setJoyActive(false);
        setJoyKnob({ x: 0, y: 0 });
        onMobileMoveChange({ moveX: 0, moveY: 0, sprint: false });
      }
    }
  };

  // Strict Right-Half Camera Look ONLY (No swipe/tap crouch gestures!)
  const handleRightTouchStart = (e: React.TouchEvent) => {
    if (lookTouchId.current !== null) return;
    const t = e.changedTouches[0];
    lookTouchId.current = t.identifier;
    lastLookPos.current = { x: t.clientX, y: t.clientY };
  };

  const handleRightTouchMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lastLookPos.current.x;
        const dy = t.clientY - lastLookPos.current.y;
        lastLookPos.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx, dy);
      }
    }
  };

  const handleRightTouchEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
      }
    }
  };

  const btnStop = (fn: () => void) => (e: React.TouchEvent | React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none overflow-hidden">
      {/* 35mm Film Grain */}
      <div className="horror-grain fixed inset-0 opacity-35 pointer-events-none" />

      {/* Dynamic Stamina Tunnel Vignette */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-200"
        style={{
          background: `radial-gradient(circle at center, transparent ${
            48 - staminaDarkness * 28
          }%, rgba(0, 0, 0, ${0.55 + staminaDarkness * 0.4}) 100%)`,
        }}
      />

      {/* Injury Lens Blood Droplets (Zero-HUD health cue) */}
      {bloodIntensity > 0 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: bloodIntensity,
            background:
              'radial-gradient(circle at 18% 22%, rgba(135,10,14,0.65) 0%, transparent 11%), radial-gradient(circle at 82% 16%, rgba(125,8,12,0.7) 0%, transparent 14%), radial-gradient(circle at 76% 78%, rgba(110,8,12,0.65) 0%, transparent 16%), radial-gradient(circle at 24% 84%, rgba(130,10,14,0.58) 0%, transparent 13%), radial-gradient(circle at center, transparent 58%, rgba(95, 6, 10, 0.52) 100%)',
          }}
        />
      )}

      {/* Subtle 2px Center Reticle */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-zinc-200/45 pointer-events-none" />

      {/* Contextual Interaction Prompt */}
      {hud.interactPrompt && (
        <div className="fixed left-1/2 top-[56%] -translate-x-1/2 px-3.5 py-1.5 bg-black/80 border border-zinc-700/80 text-zinc-100 text-xs sm:text-sm font-semibold tracking-wide whitespace-nowrap pointer-events-none">
          {hud.interactPrompt}
        </div>
      )}

      {/* Temporary Event / Scavenge Banner */}
      {hud.statusBanner && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 px-5 py-2 bg-black/85 border border-red-900/70 text-zinc-100 text-xs sm:text-sm font-bold tracking-wider text-center max-w-[90vw] pointer-events-none">
          {hud.statusBanner}
        </div>
      )}

      {/* Mobile Touch Controls (z-index: 50, pointer-events: auto) */}
      {isMobile && (
        <div className="fixed inset-0 z-50 pointer-events-auto">
          {/* Left Half: Floating Virtual Joystick */}
          <div
            onTouchStart={handleLeftTouchStart}
            onTouchMove={handleLeftTouchMove}
            onTouchEnd={handleLeftTouchEnd}
            onTouchCancel={handleLeftTouchEnd}
            className="absolute left-0 top-0 bottom-0 w-1/2"
          >
            {joyActive && (
              <div
                style={{ left: joyOrigin.x - 54, top: joyOrigin.y - 54 }}
                className="fixed w-[108px] h-[108px] rounded-full border border-white/25 bg-black/35 pointer-events-none flex items-center justify-center"
              >
                <div
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                  className="w-11 h-11 rounded-full bg-white/35 border border-white/50"
                />
              </div>
            )}
          </div>

          {/* Right Half: Touch-drag strictly for 360° camera look ONLY */}
          <div
            onTouchStart={handleRightTouchStart}
            onTouchMove={handleRightTouchMove}
            onTouchEnd={handleRightTouchEnd}
            onTouchCancel={handleRightTouchEnd}
            className="absolute right-0 top-0 bottom-0 w-1/2"
          />

          {/* Top-Right: Inventory Bag & Pause */}
          <div className="fixed top-4 right-4 flex items-center gap-2.5 z-[60]">
            <button
              onTouchStart={btnStop(onOpenInventory)}
              aria-label="Túi đồ"
              className="w-11 h-11 rounded-lg bg-black/65 border border-white/20 text-zinc-100 flex items-center justify-center active:bg-red-900/70"
            >
              <Briefcase className="w-5 h-5" />
            </button>
            <button
              onTouchStart={btnStop(onPause)}
              aria-label="Tạm dừng"
              className="w-11 h-11 rounded-lg bg-black/65 border border-white/20 text-zinc-100 flex items-center justify-center active:bg-red-900/70"
            >
              <Pause className="w-5 h-5" />
            </button>
          </div>

          {/* Bottom-Right Dedicated Corner Icon Buttons */}
          <div className="fixed bottom-5 right-5 grid grid-cols-2 gap-3 z-[60]">
            <button
              onTouchStart={btnStop(onToggleMap)}
              aria-label="Bản đồ giấy"
              className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors ${
                hud.equipped === 'map'
                  ? 'bg-amber-900/75 border-amber-400 text-amber-100'
                  : 'bg-black/60 border-white/20 text-zinc-200'
              }`}
            >
              <MapIcon className="w-5 h-5" />
            </button>
            <button
              onTouchStart={btnStop(onFlashlight)}
              aria-label="Đèn pin"
              className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors ${
                hud.flashlightOn
                  ? 'bg-yellow-700/70 border-yellow-300 text-yellow-100'
                  : 'bg-black/60 border-white/20 text-zinc-200'
              }`}
            >
              <Flashlight className="w-5 h-5" />
            </button>
            <button
              onTouchStart={btnStop(onCrouch)}
              aria-label="Ngồi / Cúi"
              className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors ${
                hud.isCrouching
                  ? 'bg-zinc-700/80 border-white text-white'
                  : 'bg-black/60 border-white/20 text-zinc-200'
              }`}
            >
              <ArrowDownToLine className="w-5 h-5" />
            </button>
            <button
              onTouchStart={btnStop(onPrimaryAction)}
              aria-label="Tương tác / Bắn"
              className="w-14 h-14 -mt-1 -ml-1 rounded-xl bg-red-900/80 border border-red-400/60 text-white flex items-center justify-center active:bg-red-700"
            >
              <Crosshair className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
