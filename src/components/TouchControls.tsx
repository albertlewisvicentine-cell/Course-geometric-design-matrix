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
    indieGrabHeld: boolean;
    spinFlash: boolean;
  }>({
    push: false,
    brake: false,
    left: false,
    right: false,
    grindHeld: false,
    indieGrabHeld: false,
    spinFlash: false,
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

  const setIndieGrab = (down: boolean) => {
    inputRef.current.indieGrabHeld = down;
    setActive((prev) => (prev.indieGrabHeld === down ? prev : { ...prev, indieGrabHeld: down }));
  };

  const trigger360 = () => {
    inputRef.current.spin360Pressed = true;
    setActive((prev) => ({ ...prev, spinFlash: true }));
    window.setTimeout(() => {
      setActive((prev) => ({ ...prev, spinFlash: false }));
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

      {/* Condensed Right Action Cluster: Grind Coping + 360 + Indie Grab */}
      <div
        aria-label="Touchscreen trick controls"
        className={`pointer-events-auto absolute ${bottomOffset} right-3 flex flex-col items-end gap-1 touch-none select-none`}
      >
        <button
          type="button"
          aria-label="Grind coping"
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
          Grind Coping
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="360 Spin"
            onPointerDown={(e) => {
              e.preventDefault();
              trigger360();
            }}
            className={`w-14 h-11 rounded-lg border font-display text-xs font-bold transition-colors whitespace-nowrap ${
              active.spinFlash
                ? 'bg-cyan-300 border-white text-slate-950'
                : 'bg-[#0b2740]/95 border-cyan-400/60 text-cyan-200 hover:bg-cyan-400/20'
            }`}
          >
            360
          </button>

          <button
            type="button"
            aria-label="Indie Grab"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              setIndieGrab(true);
            }}
            onPointerUp={() => setIndieGrab(false)}
            onPointerCancel={() => setIndieGrab(false)}
            onLostPointerCapture={() => setIndieGrab(false)}
            className={`px-3 h-11 rounded-lg border font-display text-xs font-bold transition-colors whitespace-nowrap ${
              active.indieGrabHeld
                ? 'bg-amber-300 border-white text-slate-950'
                : 'bg-amber-500 border-amber-400 text-slate-950 hover:bg-amber-400'
            }`}
          >
            Indie Grab
          </button>
        </div>
      </div>
    </div>
  );
}
