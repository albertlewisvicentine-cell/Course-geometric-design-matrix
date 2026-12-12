import { useState } from 'react';
import { X } from 'lucide-react';
import { COURSE_SPEC, MODEL_SCALE_K } from '../sim/courseData';

interface BlueprintDrawerProps {
  open: boolean;
  scaleFactor: number;
  onChangeScale: (k: number) => void;
  onClose: () => void;
}

export function BlueprintDrawer({
  open,
  scaleFactor,
  onChangeScale,
  onClose,
}: BlueprintDrawerProps) {
  const [imgError, setImgError] = useState(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="47ft x 120ft Half-Pipe and Bowl Blueprint Diagram"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="w-full max-w-4xl rounded-xl border border-cyan-400/25 bg-[#071828] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-cyan-400/20">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              3D Spatial Coordinate Matrix Blueprint (45 ft × 120 ft)
            </h2>
            <p className="text-xs text-cyan-200/75 mt-0.5">
              Footprint: {COURSE_SPEC.widthM.toFixed(2)} m × {COURSE_SPEC.totalLengthM.toFixed(2)} m · Bowl Depth: 10 ft (3.05 m) · Half-Pipe Height: 20 ft (6.10 m)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close blueprint"
            className="p-2 rounded-lg text-cyan-200/70 hover:text-white hover:bg-cyan-400/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          <div className="relative rounded-lg overflow-hidden border border-cyan-400/20 bg-[#05121e] aspect-video">
            {!imgError ? (
              <img
                src="/assets/aistudio/1797109282891_1b519454.jpg"
                alt="3D Spatial Coordinate Matrix Charting Diagram for Half-Pipe and Bowl Structure"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-900 to-slate-950">
                <p className="font-display text-base font-semibold text-slate-200">
                  45 ft × 120 ft Half-Pipe &amp; Bowl Blueprint
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-md">
                  Nodes N1–N10 mapped to the 10 ft deep sunken bowl basin and 20 ft tall U-channel half-pipe.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#081d30] border border-cyan-400/20 space-y-1.5">
              <div className="font-medium text-cyan-200">Scale Transform S = diag(k, k, k, 1)</div>
              <div className="font-mono-tabular text-slate-100">
                p&apos; = S · p where k = {scaleFactor.toFixed(2)}
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onChangeScale(1.0)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    scaleFactor === 1 ? 'bg-amber-500 text-slate-950' : 'bg-[#05121e] text-slate-200 hover:bg-cyan-400/15'
                  }`}
                >
                  1:1 Skate (k=1.0)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeScale(MODEL_SCALE_K)}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    scaleFactor === MODEL_SCALE_K
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#05121e] text-slate-200 hover:bg-cyan-400/15'
                  }`}
                >
                  1:50 Model (k=0.02)
                </button>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#081d30] border border-cyan-400/20 space-y-1.5">
              <div className="font-medium text-cyan-200">Upper Half-Pipe (45 × 60 × 20 ft)</div>
              <div className="font-mono-tabular text-slate-100">Trough 3.05 m · Lip 9.14 m</div>
              <p className="text-slate-300">
                20 ft vertical walls accelerate riders across the trough for automatic vert airtime off both coping lips.
              </p>
            </div>

            <div className="p-4 rounded-lg bg-[#081d30] border border-cyan-400/20 space-y-1.5">
              <div className="font-medium text-cyan-200">Lower Bowl (45 × 60 × 10 ft deep)</div>
              <div className="font-mono-tabular text-slate-100">Depth 3.05 m · Skater 5.7 ft</div>
              <p className="text-slate-300">
                Drop 10 ft over N5 into the sunken bowl and carve curved radial corners to launch off the steel coping.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
