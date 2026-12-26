import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, ShoppingBag, Volume2, VolumeX } from 'lucide-react';
import {
  CameraMode,
  CourseViewport,
  RaceTelemetry,
  ViewportOverlays,
} from './components/CourseViewport';
import { EngineeringDrawer } from './components/EngineeringDrawer';
import { BlueprintDrawer } from './components/BlueprintDrawer';
import { TouchControls } from './components/TouchControls';
import { SkateShopModal, ShopTabId } from './components/SkateShopModal';
import {
  CharacterId,
  LevelTheme,
  MODEL_SCALE_K,
  NODE_MAP,
  SURFACE_LABELS,
  SlopeMode,
} from './sim/courseData';
import {
  BillboardTag,
  CAN_COLORS,
  CAN_COLOR_MAP,
  CanColorId,
  GEAR_FINISHES,
  GearFinishId,
  LETTER_VALUE_LOWER,
  LETTER_VALUE_UPPER,
  LEVELS,
  LetterSpawn,
  ShopSaveState,
  SprayCanSpawn,
  UPGRADE_SPECS,
  UpgradeKey,
  computeUpgradeMultipliers,
  getLetterChestStatus,
  getTotalInventoryCans,
  getTotalLettersValue,
  loadSaveState,
  persistSaveState,
} from './sim/gameData';
import { PhysicsTelemetry, SkaterInput, SpawnId } from './sim/physics';

const INITIAL_TELEMETRY: PhysicsTelemetry = {
  x: 2.2,
  y: 54.86,
  z: 12.13,
  vx: 8.8,
  vy: 0,
  vz: -5.4,
  speedMs: 10.32,
  speedKmh: 37.2,
  slopeDeg: 58.0,
  surface: 'halfpipe',
  muR: 0.013,
  triangleId: 202,
  barycentric: [1, 0, 0],
  normal: { x: 0.85, y: 0, z: 0.53 },
  tangentialAccelMs2: 8.3,
  grounded: true,
  grinding: false,
  grindingRail: null,
  verticalAir: false,
  pedaling: false,
  onHighDeck: false,
  inTunnel: false,
  tunnelHeadroomM: 0,
  airTimeS: 0,
  predictedFlightTimeS: 1.55,
  predictedMaxHeightM: 13.84,
  topSpeedKmh: 37.2,
  grindDistanceM: 0,
  score: 0,
  activeTrick: null,
};

export default function App() {
  const [slopeMode, setSlopeMode] = useState<SlopeMode>('halfpipe-asymmetric');
  const [levelTheme, setLevelTheme] = useState<LevelTheme>('junkyard');
  const [character, setCharacter] = useState<CharacterId>('kitten');
  const [scaleFactor, setScaleFactor] = useState<number>(1.0);
  const [cameraMode, setCameraMode] = useState<CameraMode>('blueprint');
  const [overlays, setOverlays] = useState<ViewportOverlays>({
    showWireframe: true,
    showNormals: true,
    showTrajectory: true,
    showNodes: true,
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('N8');
  const [activeSpawn, setActiveSpawn] = useState<SpawnId>('Bowl');
  const [spawnTrigger, setSpawnTrigger] = useState<{ id: SpawnId; seq: number }>({
    id: 'Bowl',
    seq: 1,
  });
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [telemetry, setTelemetry] = useState<PhysicsTelemetry>(INITIAL_TELEMETRY);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [layersOpen, setLayersOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [touchVisible, setTouchVisible] = useState(true);
  const [activeLevelId, setActiveLevelId] = useState<number>(1);
  const [saveState, setSaveState] = useState<ShopSaveState>(() => loadSaveState());
  const [shopOpen, setShopOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTabId>('shop');
  const [nearShop, setNearShop] = useState(false);
  const [canResetSeq, setCanResetSeq] = useState(0);
  const [raceResetSeq, setRaceResetSeq] = useState(0);
  const [raceTelemetry, setRaceTelemetry] = useState<RaceTelemetry | null>(null);
  const [shopPurchaseSeq, setShopPurchaseSeq] = useState(0);
  const [bannerText, setBannerText] = useState<string | null>(null);

  const upgradeMults = useMemo(
    () => computeUpgradeMultipliers(saveState.upgrades),
    [saveState.upgrades],
  );

  useEffect(() => {
    persistSaveState(saveState);
  }, [saveState]);

  useEffect(() => {
    if (!bannerText) return;
    const t = window.setTimeout(() => setBannerText(null), 3200);
    return () => window.clearTimeout(t);
  }, [bannerText]);

  const mobileInputRef = useRef<SkaterInput>({
    push: false,
    brake: false,
    left: false,
    right: false,
    spin180Pressed: false,
    spin360Pressed: false,
    spin540Pressed: false,
    frontFlipPressed: false,
    grindHeld: false,
  });

  const handleSpawn = useCallback((id: SpawnId) => {
    setSpawnTrigger((prev) => ({ id, seq: prev.seq + 1 }));
    setActiveSpawn(id);
    setSelectedNodeId(id === 'Pipe' ? 'N8' : id === 'Bowl' ? 'N1' : 'N5');
    setCameraMode('chase');
    setMatrixOpen(false);
  }, []);

  const handleSelectLevel = useCallback(
    (levelId: number) => {
      const lv = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
      setActiveLevelId(lv.id);
      if (lv.isRace) {
        setCameraMode('chase');
        setMatrixOpen(false);
        setRaceResetSeq((s) => s + 1);
        setBannerText(`${lv.shortLabel}: ${lv.name} — First to the Finish Bowl wins!`);
      } else {
        setRaceTelemetry(null);
        handleSpawn(lv.spawn);
        setBannerText(`${lv.shortLabel}: ${lv.name} — ${lv.cans.length} spray cans`);
      }
    },
    [handleSpawn],
  );

  const handleRestartRace = useCallback(() => {
    setCameraMode('chase');
    setRaceResetSeq((s) => s + 1);
  }, []);

  const handleRaceFinish = useCallback((winner: 'player' | 'rival', timeS: number) => {
    const lv = LEVELS.find((l) => l.id === 4);
    const winReward = lv?.clearBonusCash ?? 120;
    const reward = winner === 'player' ? winReward : 40;
    setSaveState((prev) => {
      const isNewBest =
        winner === 'player' && (prev.bestRaceTimeS === null || timeS < prev.bestRaceTimeS);
      setBannerText(
        winner === 'player'
          ? `YOU WIN! +$${reward}${isNewBest ? ' · New Best!' : ''}`
          : `Rival finished first! +$${reward} Consolation`,
      );
      setShopPurchaseSeq((s) => s + 1);
      return {
        ...prev,
        cash: prev.cash + reward,
        bestRaceTimeS: isNewBest ? timeS : prev.bestRaceTimeS,
      };
    });
  }, []);

  const handleCollectCan = useCallback((can: SprayCanSpawn, isRespawn = false) => {
    setSaveState((prev) => {
      const alreadyTracked = prev.collectedIds.includes(can.id);
      if (alreadyTracked && !isRespawn) return prev;
      const nextCollected = alreadyTracked ? prev.collectedIds : [...prev.collectedIds, can.id];
      const nextInventory = {
        ...prev.inventory,
        [can.color]: (prev.inventory[can.color] || 0) + 1,
      };
      const lv = LEVELS.find((l) => l.id === can.levelId);
      const justCleared =
        !alreadyTracked &&
        lv &&
        !prev.clearedLevels.includes(lv.id) &&
        lv.cans.every((c) => nextCollected.includes(c.id));

      if (justCleared && lv) {
        setBannerText(`${lv.name} Cleared! +$${lv.clearBonusCash} Shop Bonus`);
        setShopPurchaseSeq((s) => s + 1);
      }

      return {
        ...prev,
        inventory: nextInventory,
        collectedIds: nextCollected,
        clearedLevels: justCleared && lv ? [...prev.clearedLevels, lv.id] : prev.clearedLevels,
        cash: justCleared && lv ? prev.cash + lv.clearBonusCash : prev.cash,
        totalCansCollected: prev.totalCansCollected + 1,
      };
    });
  }, []);

  const handleTradeColor = useCallback((color: CanColorId) => {
    setSaveState((prev) => {
      const count = prev.inventory[color] || 0;
      if (count <= 0) return prev;
      const spec = CAN_COLOR_MAP[color];
      const earned = count * spec.value;
      setShopPurchaseSeq((s) => s + 1);
      setBannerText(`Traded ${count} ${spec.name} for +$${earned}`);
      return {
        ...prev,
        cash: prev.cash + earned,
        inventory: { ...prev.inventory, [color]: 0 },
        totalCansTraded: prev.totalCansTraded + count,
      };
    });
  }, []);

  const handleTradeAll = useCallback(() => {
    setSaveState((prev) => {
      let count = 0;
      let earned = 0;
      const nextInv = { ...prev.inventory };
      CAN_COLORS.forEach((c) => {
        const qty = prev.inventory[c.id] || 0;
        if (qty > 0) {
          count += qty;
          earned += qty * c.value;
          nextInv[c.id] = 0;
        }
      });
      if (count === 0) return prev;
      setShopPurchaseSeq((s) => s + 1);
      setBannerText(`Traded ${count} cans for +$${earned}!`);
      return {
        ...prev,
        cash: prev.cash + earned,
        inventory: nextInv,
        totalCansTraded: prev.totalCansTraded + count,
      };
    });
  }, []);

  const handleBuyUpgrade = useCallback((key: UpgradeKey) => {
    setSaveState((prev) => {
      const spec = UPGRADE_SPECS.find((u) => u.key === key);
      if (!spec) return prev;
      const currTier = prev.upgrades[key] || 0;
      if (currTier >= 3) return prev;
      const cost = spec.costs[currTier];
      if (prev.cash < cost) return prev;
      setShopPurchaseSeq((s) => s + 1);
      setBannerText(`${spec.label} upgraded to ${spec.tierLabels[currTier + 1]}!`);
      return {
        ...prev,
        cash: prev.cash - cost,
        upgrades: { ...prev.upgrades, [key]: currTier + 1 },
      };
    });
  }, []);

  const handleSelectOrBuyFinish = useCallback((finishId: GearFinishId) => {
    setSaveState((prev) => {
      const spec = GEAR_FINISHES.find((f) => f.id === finishId);
      if (!spec) return prev;
      if (prev.unlockedFinishes.includes(finishId)) {
        return { ...prev, equippedFinish: finishId };
      }
      if (prev.cash < spec.cost) return prev;
      setShopPurchaseSeq((s) => s + 1);
      setBannerText(`Unlocked ${spec.label}!`);
      return {
        ...prev,
        cash: prev.cash - spec.cost,
        unlockedFinishes: [...prev.unlockedFinishes, finishId],
        equippedFinish: finishId,
      };
    });
  }, []);

  const letterSeqRef = useRef(0);
  const handleCollectLetter = useCallback((letter: LetterSpawn, isRespawn = false) => {
    letterSeqRef.current += 1;
    const uniqueStashId = `${letter.id}-${letter.char}-${Date.now()}-${letterSeqRef.current}`;
    setSaveState((prev) => {
      const alreadyTracked = prev.collectedLetterIds.includes(letter.id);
      if (alreadyTracked && !isRespawn) return prev;
      const nextCollectedLetterIds =
        isRespawn || alreadyTracked
          ? prev.collectedLetterIds
          : [...prev.collectedLetterIds, letter.id];
      const nextUpper = letter.isUpper
        ? Array.from(new Set([...prev.letterChestUpper, letter.char]))
        : prev.letterChestUpper;
      const nextLower = !letter.isUpper
        ? Array.from(new Set([...prev.letterChestLower, letter.char]))
        : prev.letterChestLower;
      const status = getLetterChestStatus(nextUpper, nextLower);
      const unlockedStencilsNow = !prev.stencilsUnlocked && status.upperComplete;
      const unlockedBillboardsNow = !prev.billboardsUnlocked && status.lowerComplete;

      if (unlockedStencilsNow && unlockedBillboardsNow) {
        setShopPurchaseSeq((s) => s + 1);
        setBannerText('Full A-Z & a-z Chest Complete! Stencils & Billboards Unlocked!');
      } else if (unlockedStencilsNow) {
        setShopPurchaseSeq((s) => s + 1);
        setBannerText('All 26 CAPITAL Letters Complete! Graffiti Stencils Unlocked!');
      } else if (unlockedBillboardsNow) {
        setShopPurchaseSeq((s) => s + 1);
        setBannerText('All 26 lowercase Letters Complete! Course Billboards Unlocked!');
      }

      return {
        ...prev,
        collectedLetterIds: nextCollectedLetterIds,
        letterInventory: [
          ...prev.letterInventory,
          { id: uniqueStashId, char: letter.char, isUpper: letter.isUpper },
        ],
        letterChestUpper: nextUpper,
        letterChestLower: nextLower,
        stencilsUnlocked: prev.stencilsUnlocked || status.upperComplete,
        billboardsUnlocked: prev.billboardsUnlocked || status.lowerComplete,
        totalLettersCollected: prev.totalLettersCollected + 1,
      };
    });
  }, []);

  const handleSaveBillboardTag = useCallback((levelId: number, tag: BillboardTag) => {
    const lv = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
    setSaveState((prev) => ({
      ...prev,
      billboardTags: {
        ...prev.billboardTags,
        [levelId]: tag,
      },
    }));
    setShopPurchaseSeq((s) => s + 1);
    setBannerText(`Sprayed "${tag.text}" onto ${lv.shortLabel} Billboard!`);
  }, []);

  const handleTradeLetter = useCallback((letterId: string) => {
    setSaveState((prev) => {
      const target = prev.letterInventory.find((l) => l.id === letterId);
      if (!target) return prev;
      const earned = target.isUpper ? LETTER_VALUE_UPPER : LETTER_VALUE_LOWER;
      setShopPurchaseSeq((s) => s + 1);
      setBannerText(
        `Traded ${target.isUpper ? 'CAPITAL' : 'lowercase'} "${target.char}" for +$${earned}!`,
      );
      return {
        ...prev,
        cash: prev.cash + earned,
        letterInventory: prev.letterInventory.filter((l) => l.id !== letterId),
        totalLettersTraded: prev.totalLettersTraded + 1,
      };
    });
  }, []);

  const handleTradeAllLetters = useCallback(() => {
    setSaveState((prev) => {
      if (prev.letterInventory.length === 0) return prev;
      const earned = getTotalLettersValue(prev.letterInventory);
      const count = prev.letterInventory.length;
      setShopPurchaseSeq((s) => s + 1);
      setBannerText(`Traded ${count} letters for +$${earned}!`);
      return {
        ...prev,
        cash: prev.cash + earned,
        letterInventory: [],
        totalLettersTraded: prev.totalLettersTraded + count,
      };
    });
  }, []);

  const handleResetLevelCans = useCallback(() => {
    const lv = LEVELS.find((l) => l.id === activeLevelId) ?? LEVELS[0];
    const idSet = new Set(lv.cans.map((c) => c.id));
    const letterIdSet = new Set(lv.letters.map((lt) => lt.id));
    setSaveState((prev) => ({
      ...prev,
      collectedIds: prev.collectedIds.filter((id) => !idSet.has(id)),
      collectedLetterIds: prev.collectedLetterIds.filter((id) => !letterIdSet.has(id)),
    }));
    setCanResetSeq((s) => s + 1);
    setBannerText(`${lv.name} cans & letters refilled!`);
  }, [activeLevelId]);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setMatrixOpen(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) {
        setHudExpanded((prev) => !prev);
      }
      if (e.code === 'KeyB' && !e.repeat) {
        setShopOpen((prev) => !prev);
      }
      if (e.code === 'Escape' && shopOpen) {
        setShopOpen(false);
      }
      if (e.code === 'KeyC' && !e.repeat) {
        setCameraMode((prev) =>
          prev === 'blueprint'
            ? 'chase'
            : prev === 'chase'
              ? 'helmet'
              : prev === 'helmet'
                ? 'orbit'
                : 'blueprint',
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shopOpen]);

  const toggleOverlay = (key: keyof ViewportOverlays) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const stateSummary = telemetry.grinding
    ? 'Coping Grind'
    : !telemetry.grounded
      ? `Airborne · ${telemetry.airTimeS.toFixed(2)} s`
      : SURFACE_LABELS[telemetry.surface];

  const selectedNode = selectedNodeId ? NODE_MAP[selectedNodeId] : null;
  const activeLevel = LEVELS.find((l) => l.id === activeLevelId) ?? LEVELS[0];
  const levelCansFound = activeLevel.cans.filter((c) =>
    saveState.collectedIds.includes(c.id),
  ).length;
  const levelLettersFound = activeLevel.letters.filter((l) =>
    saveState.collectedLetterIds.includes(l.id),
  ).length;
  const totalStashCans = getTotalInventoryCans(saveState.inventory);
  const totalStashLetters = saveState.letterInventory.length;
  const totalTradeItems = totalStashCans + totalStashLetters;
  const upperStashCount = saveState.letterInventory.filter((l) => l.isUpper).length;
  const lowerStashCount = totalStashLetters - upperStashCount;
  const chestStatus = getLetterChestStatus(
    saveState.letterChestUpper,
    saveState.letterChestLower,
  );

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
            levelTheme={levelTheme}
            character={character}
            activeLevelId={activeLevelId}
            collectedIds={saveState.collectedIds}
            collectedLetterIds={saveState.collectedLetterIds}
            canResetSeq={canResetSeq}
            raceResetSeq={raceResetSeq}
            upgrades={upgradeMults}
            equippedFinish={saveState.equippedFinish}
            shopPurchaseSeq={shopPurchaseSeq}
            letterChestUpper={saveState.letterChestUpper}
            letterChestLower={saveState.letterChestLower}
            stencilsUnlocked={saveState.stencilsUnlocked}
            billboardsUnlocked={saveState.billboardsUnlocked}
            billboardTags={saveState.billboardTags}
            scaleFactor={scaleFactor}
            cameraMode={cameraMode}
            overlays={overlays}
            selectedNodeId={selectedNodeId}
            spawnTrigger={spawnTrigger}
            audioEnabled={audioEnabled}
            onTelemetry={setTelemetry}
            onSelectNode={handleSelectNode}
            onCollectCan={handleCollectCan}
            onCollectLetter={handleCollectLetter}
            onNearShopChange={setNearShop}
            onRaceTelemetry={setRaceTelemetry}
            onRaceFinish={handleRaceFinish}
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

            {/* Compact Spray Can Color Stash & Shop Cash */}
            <button
              type="button"
              onClick={() => setShopOpen(true)}
              className="mt-1.5 pt-1.5 border-t border-cyan-400/15 w-full text-left group"
              title="Open Skate Shop (B)"
            >
              <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                <span className="text-amber-300 font-semibold group-hover:text-amber-200">
                  {activeLevel.shortLabel} Cans {levelCansFound}/{activeLevel.cans.length}
                </span>
                <span className="text-emerald-300 font-bold">${saveState.cash}</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-1">
                {CAN_COLORS.map((c) => {
                  const qty = saveState.inventory[c.id] || 0;
                  return (
                    <span
                      key={c.id}
                      className={`inline-flex items-center gap-0.5 text-[10px] font-mono-tabular ${
                        qty > 0 ? 'text-white font-semibold' : 'text-slate-500'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/30"
                        style={{ backgroundColor: c.hex, opacity: qty > 0 ? 1 : 0.35 }}
                      />
                      {qty}
                    </span>
                  );
                })}
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono-tabular">
                <span className="text-yellow-300/90">
                  Letters {levelLettersFound}/{activeLevel.letters.length}
                </span>
                <span className="text-slate-300">
                  <span className="text-yellow-300 font-semibold">CAP {upperStashCount}</span>
                  {' · '}
                  <span className="text-cyan-300 font-semibold">low {lowerStashCount}</span>
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setShopTab('chest');
                setShopOpen(true);
              }}
              className="mt-0.5 flex items-center justify-between w-full text-[10px] font-mono-tabular text-slate-400 hover:text-amber-200 transition-colors"
              title="Open Letter Chest & Billboard Stencil Studio"
            >
              <span className="text-amber-300/90 underline decoration-dotted">
                Letter Chest
              </span>
              <span>
                <span className={chestStatus.upperComplete ? 'text-lime-300 font-bold' : 'text-yellow-200/80'}>
                  {chestStatus.upperCollected}/{chestStatus.upperTotal}A
                </span>
                {' · '}
                <span className={chestStatus.lowerComplete ? 'text-lime-300 font-bold' : 'text-cyan-200/80'}>
                  {chestStatus.lowerCollected}/{chestStatus.lowerTotal}a
                </span>
              </span>
            </button>
          </section>

          {/* Live Snake Run Race HUD (Level 4: Dog vs. Kitten) */}
          {activeLevelId === 4 && raceTelemetry?.active && (
            <>
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col gap-1.5 w-[310px] sm:w-[360px] rounded-xl border border-amber-400/40 bg-[#071828]/95 px-3.5 py-2 shadow-xl">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-display font-black text-[11px] ${
                        raceTelemetry.playerPlace === 1
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-700 text-slate-100'
                      }`}
                    >
                      {raceTelemetry.playerPlace === 1 ? '1ST' : '2ND'}
                    </span>
                    <span className="font-mono-tabular font-bold text-white">
                      {raceTelemetry.elapsedS.toFixed(2)}s
                    </span>
                    {saveState.bestRaceTimeS !== null && (
                      <span className="text-[10px] font-mono-tabular text-cyan-300/80">
                        Best {saveState.bestRaceTimeS.toFixed(2)}s
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRestartRace}
                    className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/35 transition-colors whitespace-nowrap"
                  >
                    Race Again
                  </button>
                </div>

                {/* Dual Snake Run Progress Bar */}
                <div className="relative h-3.5 rounded-full bg-[#040d17] border border-cyan-400/25 overflow-hidden">
                  <div className="absolute inset-y-0 right-0 w-1.5 bg-amber-400/90" />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 px-1 py-0.5 rounded-full text-[9px] font-black leading-none bg-slate-200 text-slate-950 border border-slate-900 transition-[left] duration-75"
                    style={{ left: `${Math.max(4, Math.min(96, raceTelemetry.rivalProgress * 100))}%` }}
                    title={raceTelemetry.rivalName}
                  >
                    {raceTelemetry.rivalName[0]}
                  </div>
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 px-1 py-0.5 rounded-full text-[9px] font-black leading-none border border-slate-950 shadow transition-[left] duration-75 ${
                      character === 'kitten'
                        ? 'bg-pink-400 text-slate-950'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                    style={{ left: `${Math.max(4, Math.min(96, raceTelemetry.playerProgress * 100))}%` }}
                    title={raceTelemetry.playerName}
                  >
                    {raceTelemetry.playerName[0]}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-cyan-200/75 font-medium">
                  <span>Start Bowl</span>
                  <span>
                    You: {raceTelemetry.playerName} vs {raceTelemetry.rivalName}
                  </span>
                  <span>Finish Bowl</span>
                </div>
              </div>

              {/* 3-2-1-GO Countdown Overlay */}
              {(raceTelemetry.countdown > 0 || (raceTelemetry.elapsedS < 0.7 && !raceTelemetry.finished)) && (
                <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                  <div className="px-8 py-4 rounded-2xl border-2 border-amber-400/80 bg-[#071828]/92 shadow-2xl text-center">
                    <div
                      className={`font-display text-6xl font-black tracking-tight ${
                        raceTelemetry.countdown > 0 ? 'text-amber-400' : 'text-lime-400'
                      }`}
                    >
                      {raceTelemetry.countdown > 0 ? Math.ceil(raceTelemetry.countdown) : 'GO!'}
                    </div>
                  </div>
                </div>
              )}

              {/* Race Finish Banner */}
              {raceTelemetry.finished && (
                <div className="absolute top-28 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2.5 px-6 py-4 rounded-2xl border-2 border-amber-400/80 bg-[#071828]/96 shadow-2xl text-center">
                  <div
                    className={`font-display text-2xl font-black ${
                      raceTelemetry.winner === 'player' ? 'text-lime-400' : 'text-amber-300'
                    }`}
                  >
                    {raceTelemetry.winner === 'player'
                      ? `${raceTelemetry.playerName} Wins!`
                      : `${raceTelemetry.rivalName} Wins!`}
                  </div>
                  <div className="font-mono-tabular text-xs text-cyan-100">
                    Finish Time: <span className="font-bold text-white">{raceTelemetry.elapsedS.toFixed(2)}s</span>
                    {' · '}
                    Reward:{' '}
                    <span className="font-bold text-emerald-300">
                      +${raceTelemetry.winner === 'player' ? 120 : 40}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      type="button"
                      onClick={handleRestartRace}
                      className="px-4 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors"
                    >
                      Race Again
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectLevel(1)}
                      className="px-4 py-1.5 rounded-lg bg-[#0c243a] border border-cyan-400/35 text-cyan-100 text-xs font-semibold hover:bg-[#123352] transition-colors"
                    >
                      Back to Park (L1)
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Non-blocking Toast Banner (Level Clear / Trade-in / Upgrade) */}
          {bannerText && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-lg border border-amber-400/60 bg-[#071828]/95 text-xs font-semibold text-amber-200 shadow-lg pointer-events-none ${
                activeLevelId === 4 && raceTelemetry?.active ? 'top-[100px]' : 'top-3'
              }`}
            >
              {bannerText}
            </div>
          )}

          {/* Contextual Skate Shop Trade-In Prompt when skating on the East Deck */}
          {nearShop && !shopOpen && (
            <button
              type="button"
              onClick={() => setShopOpen(true)}
              className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-lg border border-lime-400/70 bg-[#071828]/95 text-xs font-bold text-lime-300 hover:bg-[#0d273f] shadow-xl transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              Skate Shop — Trade {totalStashCans} Cans &amp; {totalStashLetters} Letters (B)
            </button>
          )}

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
                  <span className="text-cyan-200/75">90° Vert Air</span>
                  <span>Auto past bowl rim</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Auto-Ollie / 90° Vert</span>
                  <span>Auto at every edge</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">180° / 360° / 540°</span>
                  <span>1 / 2 / 3 or J / K / L</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Front Flip</span>
                  <span>4 or U</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Sky / Coping Rail</span>
                  <span>Hold E near rail</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Cycle Camera (Helmet)</span>
                  <span>C</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyan-200/75">Skate Shop</span>
                  <span>B</span>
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
                  {/* Level Theme Switcher: Junkyard vs Blueprint */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    {(
                      [
                        ['junkyard', 'Junkyard'],
                        ['blueprint', 'Blueprint'],
                      ] as Array<[LevelTheme, string]>
                    ).map(([theme, label]) => (
                      <button
                        key={theme}
                        type="button"
                        onClick={() => setLevelTheme(theme)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          levelTheme === theme
                            ? theme === 'junkyard'
                              ? 'bg-orange-500 text-slate-950'
                              : 'bg-cyan-400 text-slate-950'
                            : 'text-cyan-100/80 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Playable Character Switcher: Rollerblading Kitten vs Skateboarding Dog */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    {(
                      [
                        ['kitten', 'Kitten'],
                        ['dog', 'Dog'],
                      ] as Array<[CharacterId, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCharacter(id)}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          character === id
                            ? id === 'kitten'
                              ? 'bg-pink-500 text-slate-950'
                              : 'bg-amber-400 text-slate-950'
                            : 'text-cyan-100/80 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Camera Modes */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    {(
                      [
                        ['blueprint', 'Plot'],
                        ['chase', 'Chase'],
                        ['helmet', 'Helmet'],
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

                  {/* Junkyard Levels (different spray can layouts!) */}
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
                    {LEVELS.map((lv) => (
                      <button
                        key={lv.id}
                        type="button"
                        onClick={() => handleSelectLevel(lv.id)}
                        title={`${lv.name}: ${lv.tagline}`}
                        className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                          activeLevelId === lv.id
                            ? 'bg-lime-400 text-slate-950'
                            : 'text-cyan-100/80 hover:text-white'
                        }`}
                      >
                        {lv.shortLabel}
                      </button>
                    ))}
                  </div>

                  {/* Skate Shop Trigger */}
                  <button
                    type="button"
                    onClick={() => setShopOpen(true)}
                    className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      totalTradeItems > 0
                        ? 'bg-amber-500 border-amber-300 text-slate-950 hover:bg-amber-400'
                        : 'bg-[#05121e] border-amber-400/40 text-amber-300 hover:text-white'
                    }`}
                    title="Open Skate Shop (B)"
                  >
                    <ShoppingBag className="w-3 h-3" />
                    Shop{totalTradeItems > 0 ? ` (${totalTradeItems})` : ''}
                  </button>

                  {/* Spawn Landmarks */}
                  <div className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-md bg-[#05121e] border border-cyan-400/20 shrink-0">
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

      {/* Junkyard Skate Shop Modal */}
      <SkateShopModal
        open={shopOpen}
        initialTab={shopTab}
        activeLevelId={activeLevelId}
        saveState={saveState}
        onClose={() => {
          setShopOpen(false);
          setShopTab('shop');
        }}
        onTradeColor={handleTradeColor}
        onTradeAll={handleTradeAll}
        onTradeLetter={handleTradeLetter}
        onTradeAllLetters={handleTradeAllLetters}
        onBuyUpgrade={handleBuyUpgrade}
        onSelectOrBuyFinish={handleSelectOrBuyFinish}
        onSaveBillboardTag={handleSaveBillboardTag}
        onSelectLevel={handleSelectLevel}
        onResetLevelCans={handleResetLevelCans}
      />
    </div>
  );
}
