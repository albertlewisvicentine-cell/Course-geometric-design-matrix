import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Volume2, VolumeX } from 'lucide-react';
import {
  CameraMode,
  CourseViewport,
  ViewportOverlays,
} from './components/CourseViewport';
import { EngineeringDrawer } from './components/EngineeringDrawer';
import { BlueprintDrawer } from './components/BlueprintDrawer';
import { TouchControls } from './components/TouchControls';
import {
  MODEL_SCALE_K,
  NODE_MAP,
  SURFACE_LABELS,
  SlopeMode,
} from './sim/courseData';
import { PhysicsTelemetry, SkaterInput, SpawnId } from './sim/physics';

const INITIAL_TELEMETRY: PhysicsTelemetry = {
  x: 1.05,
  y: 27.43,
  z: 7.5,
  vx: 6.4,
  vy: 0,
  vz: -4.2,
  speedMs: 7.65,
  speedKmh: 27.5,
  slopeDeg: 58.0,
  surface: 'halfpipe',
  muR: 0.013,
  triangleId: 202,
  barycentric: [1, 0, 0],
  normal: { x: 0.85, y: 0, z: 0.53 },
  tangentialAccelMs2: 8.3,
  grounded: true,
  grinding: false,
  indieGrabbing: false,
  pedaling: false,
  onHighDeck: false,
  inTunnel: false,
  tunnelHeadroomM: 0,
  airTimeS: 0,
  predictedFlightTimeS: 1.35,
  predictedMaxHeightM: 8.98,
  topSpeedKmh: 27.5,
  grindDistanceM: 0,
  score: 0,
  activeTrick: null,
};

export default function App() {
  const [slopeMode, setSlopeMode] = useState<SlopeMode>('halfpipe-asymmetric');
  const [scaleFactor, setScaleFactor] = useState<number>(1.0);
  const [cameraMode, setCameraMode] = useState<CameraMode>('blueprint');
  const [overlays, setOverlays] = useState<ViewportOverlays>({
    showWireframe: true,
    showNormals: true,
    showTrajectory: true,
    showNodes: true,
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('N8');
  const [activeSpawn, setActiveSpawn] = useState<SpawnId>('Pipe');
  const [spawnTrigger, setSpawnTrigger] = useState<{ id: SpawnId; seq: number }>({
    id: 'Pipe',
    seq: 0,
  });
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [telemetry, setTelemetry] = useState<PhysicsTelemetry>(INITIAL_TELEMETRY);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [layersOpen, setLayersOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(true);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [touchVisible, setTouchVisible] = useState(true);

  const mobileInputRef = useRef<SkaterInput>({
    push: false,
    brake: false,
    left: false,
    right: false,
    indieGrabHeld: false,
    spin360Pressed: false,
    grindHeld: false,
  });

  const handleSpawn = useCallback((id: SpawnId) => {
    setSpawnTrigger((prev) => ({ id, seq: prev.seq + 1 }));
    setActiveSpawn(id);
    setSelectedNodeId(id === 'Pipe' ? 'N8' : id === 'Bowl' ? 'N1' : 'N5');
    setCameraMode('chase');
    setMatrixOpen(false);
  }, []);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setMatrixOpen(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) {
        setHudExpanded((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleOverlay = (key: keyof ViewportOverlays) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const stateSummary = telemetry.grinding
    ? 'Coping Grind'
    : !telemetry.grounded
      ? `Airborne · ${telemetry.airTimeS.toFixed(2)} s`
      : SURFACE_LABELS[telemetry.surface];

  const selectedNode = selectedNodeId ? NODE_MAP[selectedNodeId] : null;

  return (
    <div className="flex flex-col w-screen h-screen overflow-hidden bg-[#061626] text-slate-100">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="relative z-30 flex items-center justify-between gap-8 px-6 py-3 bg-[#071828] border-b border-cyan-400/20 shrink-0">
        <a
          href="#blueprint"
          onClick={(e) => {
            e.preventDefault();
            setCameraMode('blueprint');
            setMatrixOpen(true);
            setBlueprintOpen(false);
          }}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Half-Pipe Skate Lab
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-cyan-100/80">
          <button
            type="button"
            onClick={() => {
              setCameraMode('blueprint');
              setMatrixOpen(true);
              setBlueprintOpen(false);
              setControlsOpen(false);
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === 'blueprint' ? 'text-cyan-300' : 'hover:text-white'
            }`}
          >
            3D Matrix Plot
          </button>
          <button
            type="button"
            onClick={() => setMatrixOpen((v) => !v)}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              matrixOpen ? 'text-cyan-300' : 'hover:text-white'
            }`}
          >
            Coordinate Matrix
          </button>
          <button
            type="button"
            onClick={() => setBlueprintOpen((v) => !v)}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              blueprintOpen ? 'text-cyan-300' : 'hover:text-white'
            }`}
          >
            Reference Diagram
          </button>
          <button
            type="button"
            onClick={() => setControlsOpen((v) => !v)}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              controlsOpen ? 'text-cyan-300' : 'hover:text-white'
            }`}
          >
            Controls
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSpawn('Pipe')}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            Drop In Pipe
          </button>
        </div>
      </header>

      {/* Main Workspace: 3D Blueprint Viewport + Right Spatial Coordinate Matrix Panel */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <div className="relative flex-1 min-w-0 h-full">
          <CourseViewport
            slopeMode={slopeMode}
            scaleFactor={scaleFactor}
            cameraMode={cameraMode}
            overlays={overlays}
            selectedNodeId={selectedNodeId}
            spawnTrigger={spawnTrigger}
            audioEnabled={audioEnabled}
            onTelemetry={setTelemetry}
            onSelectNode={handleSelectNode}
            mobileInputRef={mobileInputRef}
          />

          {/* Compact Corner Telemetry Readout */}
          <section
            aria-label="Live Skater Telemetry"
            className="absolute top-3 left-3 z-10 w-60 rounded-lg border border-cyan-400/25 bg-[#071828]/92 px-3 py-2 pointer-events-auto"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="font-display text-xl font-bold font-mono-tabular text-white">
                  {telemetry.speedKmh.toFixed(1)}
                </span>
                <span className="ml-1 text-xs text-cyan-200/75">km/h</span>
              </div>
              <div className="text-right font-mono-tabular text-[11px] text-cyan-200/80">
                <div>{telemetry.speedMs.toFixed(2)} m/s</div>
                <div>Peak {telemetry.topSpeedKmh.toFixed(1)} km/h</div>
              </div>
            </div>

            <div className="mt-1 pt-1 border-t border-cyan-400/15 flex items-center justify-between text-[11px] text-slate-200">
              <span className="truncate">{stateSummary}</span>
              <span className="font-mono-tabular text-amber-400 shrink-0 ml-2">
                θ {telemetry.slopeDeg.toFixed(1)}°
              </span>
            </div>

            <div className="mt-0.5 flex items-center justify-between text-[11px] font-mono-tabular text-cyan-200/70">
              <span>
                ({telemetry.x.toFixed(1)}, {telemetry.y.toFixed(1)}, {telemetry.z.toFixed(2)}) m
              </span>
              {selectedNode && !matrixOpen && (
                <button
                  type="button"
                  onClick={() => setMatrixOpen(true)}
                  className="text-cyan-300 hover:text-white font-medium shrink-0 ml-1"
                >
                  {selectedNode.id}
                </button>
              )}
            </div>

            {telemetry.activeTrick && (
              <div className="mt-1 pt-1 border-t border-cyan-400/15 flex items-center justify-between text-xs font-medium">
                <span className="text-amber-400">{telemetry.activeTrick}</span>
                <span className="font-mono-tabular text-cyan-200">{telemetry.score} pts</span>
              </div>
            )}
          </section>

          {/* Compact Keyboard Controls Helper */}
          {controlsOpen && (
            <div className="absolute top-3 right-3 z-20 w-64 rounded-lg border border-cyan-400/25 bg-[#071828]/95 px-4 py-3 text-xs text-slate-200 space-y-2">
              <div className="flex items-center justify-between font-medium text-white">
                <span>Rider Controls</span>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  className="text-cyan-200/70 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="space-y-1 font-mono-tabular text-[11px]">
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Auto-Pedal / Brake</span>
                  <span>Auto / S or ↓</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Steer Left / Right</span>
                  <span>A / D or ← / →</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Auto-Ollie Air</span>
                  <span>Auto at edges</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Indie Grab / 360°</span>
                  <span>Hold Space or G / F</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Coping Grind</span>
                  <span>Hold E near lip</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Reset / HUD</span>
                  <span>R / H</span>
                </div>
              </div>
            </div>
          )}

          <TouchControls
            visible={touchVisible}
            dockExpanded={hudExpanded}
            inputRef={mobileInputRef}
          />

          {/* Condensed Single-Row Collapsible Bottom Control Dock (Zero Overlap) */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
            {hudExpanded && layersOpen && (
              <div className="mb-1.5 flex items-center gap-1 px-2 py-1 rounded-lg border border-cyan-400/30 bg-[#071828]/95 shadow-xl">
                {(
                  [
                    ['showWireframe', 'Mesh'],
                    ['showNormals', 'Vectors'],
                    ['showTrajectory', 'Arc'],
                    ['showNodes', 'Labels'],
                  ] as Array<[keyof ViewportOverlays, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleOverlay(key)}
                    className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                      overlays[key]
                        ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                        : 'border-cyan-400/15 bg-[#05121e] text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl border border-cyan-400/25 bg-[#071828]/95 shadow-2xl overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setHudExpanded((v) => !v)}
                aria-label={hudExpanded ? 'Hide controls' : 'Show controls'}
                className="p-1.5 rounded-md bg-[#05121e] border border-cyan-400/20 text-cyan-200 hover:text-white transition-colors shrink-0"
              >
                {hudExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>

              {hudExpanded && (
                <>
                  {/* Camera Modes */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    {(
                      [
                        ['blueprint', 'Plot'],
                        ['chase', 'Chase'],
                        ['orbit', 'Orbit'],
                      ] as Array<[CameraMode, string]>
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCameraMode(mode)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          cameraMode === mode
                            ? 'bg-cyan-400 text-slate-950'
                            : 'text-cyan-100/80 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Spawn Landmarks */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    {(['Pipe', 'Bowl', 'Ledge'] as SpawnId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSpawn(id)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          activeSpawn === id
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-cyan-100/80 hover:text-white'
                        }`}
                      >
                        {id}
                      </button>
                    ))}
                  </div>

                  {/* Wall Angle & Scale */}
                  <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setSlopeMode((m) =>
                          m === 'halfpipe-asymmetric' ? 'halfpipe-symmetric' : 'halfpipe-asymmetric',
                        )
                      }
                      className="px-2 py-1 text-[11px] font-medium rounded text-cyan-100 hover:text-white whitespace-nowrap shrink-0"
                      title="Toggle U-Channel Wall Steepness"
                    >
                      {slopeMode === 'halfpipe-asymmetric' ? '68/76°' : '68° Sym'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScaleFactor((s) => (s === 1.0 ? MODEL_SCALE_K : 1.0))}
                      className="px-2 py-1 text-[11px] font-medium rounded text-cyan-100 hover:text-white whitespace-nowrap shrink-0"
                      title="Toggle 1:1 vs 1:50 Scale"
                    >
                      {scaleFactor === 1.0 ? '1:1' : '1:50'}
                    </button>
                  </div>

                  {/* Layers, Touch & Audio */}
                  <button
                    type="button"
                    onClick={() => setLayersOpen((v) => !v)}
                    aria-label="Toggle overlay layers"
                    className={`p-1.5 rounded-md border transition-colors shrink-0 ${
                      layersOpen
                        ? 'border-cyan-400/60 bg-cyan-400/20 text-cyan-200'
                        : 'border-cyan-400/20 bg-[#05121e] text-cyan-100/80 hover:text-white'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setTouchVisible((t) => !t)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      touchVisible
                        ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                        : 'border-cyan-400/15 bg-[#05121e] text-slate-400 hover:text-white'
                    }`}
                  >
                    Pad
                  </button>

                  <button
                    type="button"
                    onClick={() => setAudioEnabled((a) => !a)}
                    aria-label={audioEnabled ? 'Mute sound' : 'Enable sound'}
                    className={`p-1.5 rounded-md border transition-colors shrink-0 ${
                      audioEnabled
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                        : 'border-cyan-400/15 bg-[#05121e] text-slate-400 hover:text-white'
                    }`}
                  >
                    {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right-Hand Spatial Coordinate Matrix & Scaling Panel */}
        <EngineeringDrawer
          open={matrixOpen}
          slopeMode={slopeMode}
          scaleFactor={scaleFactor}
          selectedNodeId={selectedNodeId}
          telemetry={telemetry}
          onClose={() => setMatrixOpen(false)}
          onSelectNode={(nid) => setSelectedNodeId(nid)}
          onChangeSlopeMode={setSlopeMode}
          onChangeScale={setScaleFactor}
          onSpawn={handleSpawn}
        />
      </div>

      {/* Reference Diagram Modal */}
      <BlueprintDrawer
        open={blueprintOpen}
        scaleFactor={scaleFactor}
        onChangeScale={setScaleFactor}
        onClose={() => setBlueprintOpen(false)}
      />
    </div>
  );
}
