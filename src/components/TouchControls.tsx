import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { SkaterInput } from '../sim/physics';

interface TouchControlsProps {
  visible: boolean;
  dockExpanded: boolean;
  inputRef: React.MutableRefObject<SkaterInput>;
}

type DirectionKey = 'push' | 'brake' | 'left' | 'right';

export function TouchControls({ visible, dockExpanded, inputRef }: TouchControlsProps) {
  const [active, setActive] = useState<{
    push: boolean;
    brake: boolean;
    left: boolean;
    right: boolean;
    grindHeld: boolean;
    m180Flash: boolean;
    m360Flash: boolean;
    m540Flash: boolean;
    flipFlash: boolean;
  }>({
    push: false,
    brake: false,
    left: false,
    right: false,
    grindHeld: false,
    m180Flash: false,
    m360Flash: false,
    m540Flash: false,
    flipFlash: false,
  });

  if (!visible) return null;

  const setDir = (key: DirectionKey, down: boolean) => {
    inputRef.current[key] = down;
    setActive((prev) => (prev[key] === down ? prev : { ...prev, [key]: down }));
  };

  const setGrind = (down: boolean) => {
    inputRef.current.grindHeld = down;
    setActive((prev) => (prev.grindHeld === down ? prev : { ...prev, grindHeld: down }));
  };

  const triggerMove = (
    inputKey: 'spin180Pressed' | 'spin360Pressed' | 'spin540Pressed' | 'frontFlipPressed',
    flashKey: 'm180Flash' | 'm360Flash' | 'm540Flash' | 'flipFlash',
  ) => {
    inputRef.current[inputKey] = true;
    setActive((prev) => ({ ...prev, [flashKey]: true }));
    window.setTimeout(() => {
      setActive((prev) => ({ ...prev, [flashKey]: false }));
    }, 180);
  };

  const dirBtnClass = (isDown: boolean) =>
    `w-10 h-10 rounded-lg border flex items-center justify-center touch-none select-none transition-colors ${
      isDown
        ? 'bg-cyan-400 border-cyan-300 text-slate-950'
        : 'bg-[#071828]/92 border-cyan-400/35 text-cyan-100 hover:border-cyan-300'
    }`;

  // Sit cleanly above the single-row bottom dock when expanded so zero overlap occurs on any screen size
  const bottomOffset = dockExpanded ? 'bottom-16' : 'bottom-3';

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {/* Condensed Left Directional Pad (128x84px) */}
      <div
        aria-label="Touchscreen directional controls"
        className={`pointer-events-auto absolute ${bottomOffset} left-3 grid grid-cols-3 gap-1 touch-none select-none`}
      >
        <div />
        <button
          type="button"
          aria-label="Sprint pump forward"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDir('push', true);
          }}
          onPointerUp={() => setDir('push', false)}
          onPointerCancel={() => setDir('push', false)}
          onLostPointerCapture={() => setDir('push', false)}
          className={dirBtnClass(active.push)}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <div />

        <button
          type="button"
          aria-label="Steer left"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDir('left', true);
          }}
          onPointerUp={() => setDir('left', false)}
          onPointerCancel={() => setDir('left', false)}
          onLostPointerCapture={() => setDir('left', false)}
          className={dirBtnClass(active.left)}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-label="Brake or slow"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDir('brake', true);
          }}
          onPointerUp={() => setDir('brake', false)}
          onPointerCancel={() => setDir('brake', false)}
          onLostPointerCapture={() => setDir('brake', false)}
          className={dirBtnClass(active.brake)}
        >
          <ArrowDown className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-label="Steer right"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDir('right', true);
          }}
          onPointerUp={() => setDir('right', false)}
          onPointerCancel={() => setDir('right', false)}
          onLostPointerCapture={() => setDir('right', false)}
          className={dirBtnClass(active.right)}
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Condensed Right Action Cluster: 4 Core Moves (180°, 360°, 540°, Front Flip) + Grind Rail */}
      <div
        aria-label="Touchscreen trick controls"
        className={`pointer-events-auto absolute ${bottomOffset} right-3 flex flex-col items-end gap-1 touch-none select-none`}
      >
        <div className="grid grid-cols-2 gap-1 w-full">
          <button
            type="button"
            aria-label="180 Spin"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerMove('spin180Pressed', 'm180Flash');
            }}
            className={`h-10 px-3 rounded-lg border font-display text-xs font-bold transition-colors whitespace-nowrap ${
              active.m180Flash
                ? 'bg-cyan-300 border-white text-slate-950'
                : 'bg-[#0b2740]/95 border-cyan-400/50 text-cyan-100 hover:bg-cyan-400/20'
            }`}
          >
            180°
          </button>
          <button
            type="button"
            aria-label="360 Spin"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerMove('spin360Pressed', 'm360Flash');
            }}
            className={`h-10 px-3 rounded-lg border font-display text-xs font-bold transition-colors whitespace-nowrap ${
              active.m360Flash
                ? 'bg-cyan-300 border-white text-slate-950'
                : 'bg-[#0b2740]/95 border-cyan-400/50 text-cyan-100 hover:bg-cyan-400/20'
            }`}
          >
            360°
          </button>
          <button
            type="button"
            aria-label="540 Spin"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerMove('spin540Pressed', 'm540Flash');
            }}
            className={`h-10 px-3 rounded-lg border font-display text-xs font-bold transition-colors whitespace-nowrap ${
              active.m540Flash
                ? 'bg-amber-300 border-white text-slate-950'
                : 'bg-amber-500 border-amber-400 text-slate-950 hover:bg-amber-400'
            }`}
          >
            540°
          </button>
          <button
            type="button"
            aria-label="Front Flip"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerMove('frontFlipPressed', 'flipFlash');
            }}
            className={`h-10 px-3 rounded-lg border font-display text-xs font-bold transition-colors whitespace-nowrap ${
              active.flipFlash
                ? 'bg-pink-300 border-white text-slate-950'
                : 'bg-pink-500 border-pink-400 text-slate-950 hover:bg-pink-400'
            }`}
          >
            Front Flip
          </button>
        </div>

        <button
          type="button"
          aria-label="Grind rail"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setGrind(true);
          }}
          onPointerUp={() => setGrind(false)}
          onPointerCancel={() => setGrind(false)}
          onLostPointerCapture={() => setGrind(false)}
          className={`w-full h-9 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
            active.grindHeld
              ? 'bg-cyan-400 border-cyan-300 text-slate-950'
              : 'bg-[#071828]/92 border-cyan-400/35 text-cyan-100 hover:border-cyan-300'
          }`}
        >
          Grind Rail
        </button>
      </div>
    </div>
  );
}
