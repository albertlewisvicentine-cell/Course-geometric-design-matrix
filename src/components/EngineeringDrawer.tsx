import { useState } from 'react';
import { X } from 'lucide-react';
import {
  COURSE_NODES,
  COURSE_SPEC,
  FT_TO_M,
  MODEL_SCALE_K,
  SlopeMode,
  getScaleTransformCoords,
} from '../sim/courseData';
import { PhysicsTelemetry, SpawnId } from '../sim/physics';

interface EngineeringDrawerProps {
  open: boolean;
  slopeMode: SlopeMode;
  scaleFactor: number;
  selectedNodeId: string | null;
  telemetry: PhysicsTelemetry;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onChangeSlopeMode: (mode: SlopeMode) => void;
  onChangeScale: (k: number) => void;
  onSpawn: (spawn: SpawnId) => void;
}

export function EngineeringDrawer({
  open,
  slopeMode,
  scaleFactor,
  selectedNodeId,
  telemetry,
  onClose,
  onSelectNode,
  onChangeSlopeMode,
  onChangeScale,
  onSpawn,
}: EngineeringDrawerProps) {
  const [tab, setTab] = useState<'matrix' | 'equations'>('matrix');

  if (!open) return null;

  return (
    <aside
      aria-label="Spatial Coordinate Matrix and Scaling Panel"
      className="w-full lg:w-[430px] shrink-0 h-full flex flex-col border-l border-cyan-400/20 bg-[#071828] text-slate-100 overflow-hidden z-20"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-cyan-400/20 bg-[#081d30]">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#05121e] border border-cyan-400/20">
          <button
            type="button"
            onClick={() => setTab('matrix')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'matrix'
                ? 'bg-cyan-400 text-slate-950'
                : 'text-cyan-100/80 hover:text-white'
            }`}
          >
            Matrix [M_scene]
          </button>
          <button
            type="button"
            onClick={() => setTab('equations')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'equations'
                ? 'bg-cyan-400 text-slate-950'
                : 'text-cyan-100/80 hover:text-white'
            }`}
          >
            Ramp &amp; Physics
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close matrix panel"
          className="p-1.5 rounded-lg text-cyan-200/70 hover:text-white hover:bg-cyan-400/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {tab === 'matrix' ? (
          <>
            {/* Spatial Coordinate Matrix [M_scene] */}
            <section className="rounded-lg border border-cyan-400/25 bg-[#081d30] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xs font-semibold tracking-wide text-cyan-200">
                  Spatial Coordinate Matrix [M_scene]
                </h2>
                <span className="font-mono-tabular text-[11px] text-cyan-300/80">
                  k = {scaleFactor.toFixed(2)}
                </span>
              </div>

              <div className="overflow-x-auto rounded border border-cyan-400/20 bg-[#05121e]">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#0a2338] text-cyan-200 border-b border-cyan-400/20">
                    <tr>
                      <th className="py-1.5 px-2 font-medium">Node</th>
                      <th className="py-1.5 px-1.5 font-medium">Feature</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">X (ft/m)</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">Y (ft/m)</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">Z (ft/m)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-400/10 font-mono-tabular">
                    {COURSE_NODES.map((node) => {
                      const scaled = getScaleTransformCoords(node, scaleFactor);
                      const ftX = (node.x / FT_TO_M).toFixed(1);
                      const ftY = (node.y / FT_TO_M).toFixed(1);
                      const ftZ = (node.z / FT_TO_M).toFixed(1);
                      const isSelected = selectedNodeId === node.id;
                      return (
                        <tr
                          key={node.id}
                          onClick={() => onSelectNode(node.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-cyan-400/20 text-white' : 'hover:bg-cyan-400/10 text-slate-200'
                          }`}
                        >
                          <td className="py-1.5 px-2 font-semibold text-cyan-300">{node.id}</td>
                          <td className="py-1.5 px-1.5 font-sans text-slate-200 truncate max-w-[115px]">
                            {node.feature}
                          </td>
                          <td className="py-1.5 px-1.5 text-right">{ftX}/{scaled.x.toFixed(1)}</td>
                          <td className="py-1.5 px-1.5 text-right">{ftY}/{scaled.y.toFixed(1)}</td>
                          <td className="py-1.5 px-1.5 text-right">{ftZ}/{scaled.z.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 3D Scaling Transformation [S] */}
            <section className="rounded-lg border border-cyan-400/25 bg-[#081d30] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xs font-semibold tracking-wide text-cyan-200">
                  3D Scaling Transformation [S]
                </h2>
                <div className="flex items-center gap-1 p-0.5 rounded bg-[#05121e] border border-cyan-400/20">
                  <button
                    type="button"
                    onClick={() => onChangeScale(1.0)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                      scaleFactor === 1.0 ? 'bg-cyan-400 text-slate-950' : 'text-cyan-100/80 hover:text-white'
                    }`}
                  >
                    1:1 Skate
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeScale(MODEL_SCALE_K)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                      scaleFactor === MODEL_SCALE_K
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-cyan-100/80 hover:text-white'
                    }`}
                  >
                    1:50 Model
                  </button>
                </div>
              </div>

              <div className="rounded border border-cyan-400/15 bg-[#05121e] px-3 py-2 font-mono-tabular text-[11px] text-cyan-100 flex items-center justify-between gap-3">
                <div>
                  <div className="text-cyan-300/80">S = diag(k, k, k, 1)</div>
                  <div className="mt-1">k = {scaleFactor.toFixed(2)}</div>
                </div>
                <div className="grid grid-cols-4 gap-x-2.5 gap-y-0.5 text-right border-l border-r border-cyan-400/40 px-2.5">
                  <span>{scaleFactor.toFixed(2)}</span><span>0</span><span>0</span><span>0</span>
                  <span>0</span><span>{scaleFactor.toFixed(2)}</span><span>0</span><span>0</span>
                  <span>0</span><span>0</span><span>{scaleFactor.toFixed(2)}</span><span>0</span>
                  <span>0</span><span>0</span><span>0</span><span>1</span>
                </div>
              </div>
              <div className="font-mono-tabular text-[11px] text-cyan-200/80 flex justify-between">
                <span>x_model = k·x</span>
                <span>y_model = k·y</span>
                <span>z_model = k·z</span>
              </div>
            </section>

            {/* Geometric Parameters & Quick Skate Launch */}
            <section className="rounded-lg border border-cyan-400/25 bg-[#081d30] p-3.5 space-y-2.5">
              <h2 className="font-display text-xs font-semibold tracking-wide text-cyan-200">
                Geometric Parameters
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                <div className="rounded bg-[#05121e] border border-cyan-400/15 px-2.5 py-2">
                  <div className="text-cyan-300/70 text-[11px]">Half-Pipe (W × L × H)</div>
                  <div className="text-white mt-0.5">{COURSE_SPEC.widthFt} × {COURSE_SPEC.sectionLengthFt} × {COURSE_SPEC.pipeHeightFt} ft</div>
                </div>
                <div className="rounded bg-[#05121e] border border-cyan-400/15 px-2.5 py-2">
                  <div className="text-cyan-300/70 text-[11px]">Bowl (W × L × Depth)</div>
                  <div className="text-white mt-0.5">{COURSE_SPEC.widthFt} × {COURSE_SPEC.sectionLengthFt} × {COURSE_SPEC.bowlDepthFt} ft</div>
                </div>
                <div className="rounded bg-[#05121e] border border-cyan-400/15 px-2.5 py-2">
                  <div className="text-cyan-300/70 text-[11px]">Peak Lip / Drop</div>
                  <div className="text-white mt-0.5">{COURSE_SPEC.highLipFt} ft ({COURSE_SPEC.highLipZ.toFixed(2)} m) / {COURSE_SPEC.bowlDepthFt} ft</div>
                </div>
                <div className="rounded bg-[#05121e] border border-cyan-400/15 px-2.5 py-2">
                  <div className="text-cyan-300/70 text-[11px]">Skater Height</div>
                  <div className="text-white mt-0.5">5.7 ft (1.74 m)</div>
                </div>
              </div>

                <div className="pt-1 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onSpawn('Pipe')}
                  className="px-2.5 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Drop Pipe
                </button>
                <button
                  type="button"
                  onClick={() => onSpawn('Bowl')}
                  className="px-2.5 py-2 text-xs font-semibold rounded-lg bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
                >
                  Drop Bowl
                </button>
                <button
                  type="button"
                  onClick={() => onSpawn('Ledge')}
                  className="px-2.5 py-2 text-xs font-medium rounded-lg bg-[#05121e] border border-cyan-400/30 text-cyan-100 hover:border-cyan-300 transition-colors"
                >
                  {COURSE_SPEC.bowlDepthFt}ft Ledge
                </button>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="rounded-lg border border-cyan-400/25 bg-[#081d30] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-semibold text-cyan-200">
                  01. {COURSE_SPEC.pipeHeightFt} ft Half-Pipe Transition Profile
                </h3>
                <div className="flex items-center gap-1 p-0.5 rounded bg-[#05121e] border border-cyan-400/20">
                  <button
                    type="button"
                    onClick={() => onChangeSlopeMode('halfpipe-asymmetric')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                      slopeMode === 'halfpipe-asymmetric' ? 'bg-cyan-400 text-slate-950' : 'text-cyan-100/80'
                    }`}
                  >
                    68° / 76°
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSlopeMode('halfpipe-symmetric')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                      slopeMode === 'halfpipe-symmetric' ? 'bg-cyan-400 text-slate-950' : 'text-cyan-100/80'
                    }`}
                  >
                    68° Sym
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Riding fast up any curved U-channel wall or sunken bowl coping automatically converts outward ramp
                momentum into vertical airtime above the lip before dropping back smoothly into the transition.
              </p>
            </section>

            <section className="rounded-lg border border-cyan-400/25 bg-[#081d30] p-3.5 space-y-2.5">
              <h3 className="font-display text-xs font-semibold text-cyan-200">
                02. Live Ramp &amp; Normal Physics
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                <div className="p-2 rounded bg-[#05121e] border border-cyan-400/15">
                  <div className="text-cyan-300/70 text-[11px]">Surface &amp; Slope</div>
                  <div className="text-white mt-0.5">
                    {telemetry.surface} · {telemetry.slopeDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="p-2 rounded bg-[#05121e] border border-cyan-400/15">
                  <div className="text-cyan-300/70 text-[11px]">Surface Normal n</div>
                  <div className="text-white mt-0.5">
                    ({telemetry.normal.x.toFixed(2)}, {telemetry.normal.y.toFixed(2)}, {telemetry.normal.z.toFixed(2)})
                  </div>
                </div>
                <div className="p-2 rounded bg-[#05121e] border border-cyan-400/15">
                  <div className="text-cyan-300/70 text-[11px]">Tangential |g_t|</div>
                  <div className="text-white mt-0.5">{telemetry.tangentialAccelMs2.toFixed(2)} m/s²</div>
                </div>
                <div className="p-2 rounded bg-[#05121e] border border-cyan-400/15">
                  <div className="text-cyan-300/70 text-[11px]">Rolling Friction μ_r</div>
                  <div className="text-white mt-0.5">{telemetry.muR.toFixed(3)}</div>
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-cyan-400/25 bg-[#081d30] p-3.5 space-y-2.5">
              <h3 className="font-display text-xs font-semibold text-cyan-200">
                03. Vertical Airtime Trajectory
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                <div className="p-2 rounded bg-[#05121e] border border-cyan-400/15">
                  <div className="text-cyan-300/70 text-[11px]">Flight Time t</div>
                  <div className="text-white mt-0.5">{telemetry.predictedFlightTimeS.toFixed(2)} s</div>
                </div>
                <div className="p-2 rounded bg-[#05121e] border border-cyan-400/15">
                  <div className="text-cyan-300/70 text-[11px]">Peak Trajectory Z</div>
                  <div className="text-white mt-0.5">{telemetry.predictedMaxHeightM.toFixed(2)} m</div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
