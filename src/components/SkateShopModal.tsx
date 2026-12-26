import { useEffect, useRef, useState } from 'react';
import { Check, Lock, RefreshCw, ShoppingBag, Sparkles, Unlock, X } from 'lucide-react';
import {
  BILLBOARD_BACKGROUNDS,
  BillboardTag,
  CAN_COLORS,
  CanColorId,
  DEFAULT_BILLBOARD_TAGS,
  GEAR_FINISHES,
  GearFinishId,
  LETTER_VALUE_LOWER,
  LETTER_VALUE_UPPER,
  LEVELS,
  REQUIRED_LOWER_LETTERS,
  REQUIRED_UPPER_LETTERS,
  STENCIL_STYLES,
  ShopSaveState,
  UPGRADE_SPECS,
  UpgradeKey,
  getLetterChestStatus,
  getLevelsContainingLetter,
  getTotalInventoryCans,
  getTotalInventoryValue,
  getTotalLettersValue,
} from '../sim/gameData';
import { drawBillboardCanvas } from '../sim/billboard';

export type ShopTabId = 'shop' | 'chest';

interface SkateShopModalProps {
  open: boolean;
  initialTab?: ShopTabId;
  activeLevelId: number;
  saveState: ShopSaveState;
  onClose: () => void;
  onTradeColor: (color: CanColorId) => void;
  onTradeAll: () => void;
  onTradeLetter: (letterId: string) => void;
  onTradeAllLetters: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectOrBuyFinish: (finishId: GearFinishId) => void;
  onSaveBillboardTag: (levelId: number, tag: BillboardTag) => void;
  onSelectLevel: (levelId: number) => void;
  onResetLevelCans: () => void;
}

function SprayCanIcon({ bodyHex, capHex }: { bodyHex: string; capHex: string }) {
  return (
    <svg viewBox="0 0 24 32" className="w-5 h-7 shrink-0" aria-hidden="true">
      <rect x="9" y="2" width="6" height="4" rx="1" fill={capHex} stroke="#0f172a" strokeWidth="1" />
      <path d="M5 10 Q12 5 19 10 Z" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1" />
      <rect x="5" y="10" width="14" height="19" rx="2" fill={bodyHex} stroke="#0f172a" strokeWidth="1.2" />
      <rect x="5.5" y="17" width="13" height="5" fill="#f8fafc" fillOpacity="0.92" />
      <rect x="7" y="12" width="2.2" height="14" rx="1" fill="#ffffff" fillOpacity="0.32" />
    </svg>
  );
}

export function SkateShopModal({
  open,
  initialTab = 'shop',
  activeLevelId,
  saveState,
  onClose,
  onTradeColor,
  onTradeAll,
  onTradeLetter,
  onTradeAllLetters,
  onBuyUpgrade,
  onSelectOrBuyFinish,
  onSaveBillboardTag,
  onSelectLevel,
  onResetLevelCans,
}: SkateShopModalProps) {
  const [tab, setTab] = useState<ShopTabId>(initialTab);
  const [editLevelId, setEditLevelId] = useState<number>(activeLevelId);
  const [draftTag, setDraftTag] = useState<BillboardTag>(
    () => saveState.billboardTags[activeLevelId] ?? DEFAULT_BILLBOARD_TAGS[activeLevelId] ?? DEFAULT_BILLBOARD_TAGS[1],
  );
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setTab(initialTab);
      setEditLevelId(activeLevelId);
      setDraftTag(
        saveState.billboardTags[activeLevelId] ??
          DEFAULT_BILLBOARD_TAGS[activeLevelId] ??
          DEFAULT_BILLBOARD_TAGS[1],
      );
    }
    prevOpenRef.current = open;
  }, [open, initialTab, activeLevelId, saveState.billboardTags]);

  const chestStatus = getLetterChestStatus(
    saveState.letterChestUpper,
    saveState.letterChestLower,
  );
  const stencilsUnlocked = saveState.stencilsUnlocked || chestStatus.upperComplete;
  const billboardsUnlocked = saveState.billboardsUnlocked || chestStatus.lowerComplete;
  const editLevel = LEVELS.find((l) => l.id === editLevelId) ?? LEVELS[0];

  useEffect(() => {
    if (!open || tab !== 'chest' || !previewCanvasRef.current) return;
    const ctx = previewCanvasRef.current.getContext('2d');
    if (!ctx) return;
    drawBillboardCanvas(ctx, previewCanvasRef.current.width, previewCanvasRef.current.height, {
      tag: draftTag,
      billboardsUnlocked,
      stencilsUnlocked,
      lowerCollected: chestStatus.lowerCollected,
      upperCollected: chestStatus.upperCollected,
      courseLabel: `${editLevel.shortLabel} · ${editLevel.name}`,
    });
  }, [
    open,
    tab,
    draftTag,
    billboardsUnlocked,
    stencilsUnlocked,
    chestStatus.lowerCollected,
    chestStatus.upperCollected,
    editLevel.shortLabel,
    editLevel.name,
  ]);

  if (!open) return null;

  const upperSet = new Set(saveState.letterChestUpper);
  const lowerSet = new Set(saveState.letterChestLower);
  const totalCans = getTotalInventoryCans(saveState.inventory);
  const totalValue = getTotalInventoryValue(saveState.inventory);
  const letters = saveState.letterInventory;
  const totalLettersValue = getTotalLettersValue(letters);
  const upperCount = letters.filter((l) => l.isUpper).length;
  const lowerCount = letters.length - upperCount;
  const activeLevel = LEVELS.find((l) => l.id === activeLevelId) ?? LEVELS[0];
  const collectedInLevel = activeLevel.cans.filter((c) =>
    saveState.collectedIds.includes(c.id),
  ).length;
  const collectedLettersInLevel = activeLevel.letters.filter((l) =>
    saveState.collectedLetterIds.includes(l.id),
  ).length;

  const handleSelectEditCourse = (levelId: number) => {
    setEditLevelId(levelId);
    setDraftTag(
      saveState.billboardTags[levelId] ??
        DEFAULT_BILLBOARD_TAGS[levelId] ??
        DEFAULT_BILLBOARD_TAGS[1],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Junkyard Skate Shop"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-amber-400/45 bg-[#091826] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#0f2336] border-b border-amber-400/25 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold tracking-tight text-white truncate">
                Junkyard Skate Shop
              </h2>
              <p className="text-[11px] text-cyan-200/80 truncate">
                Trade spray cans &amp; letters · Unlock graffiti stencils &amp; course billboards
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-[#05121e] border border-emerald-400/40 text-right">
              <div className="text-[10px] uppercase tracking-wider text-emerald-300/80">Cash</div>
              <div className="font-display text-lg font-bold font-mono-tabular text-emerald-300 leading-none">
                ${saveState.cash}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Skate Shop"
              className="p-2 rounded-lg bg-[#05121e] border border-cyan-400/25 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Add-On Tab Bar: Shop & Trade vs Letter Chest & Stencil Billboard Studio */}
        <div className="flex items-center gap-2 px-5 py-2 bg-[#0b1d2e] border-b border-cyan-400/15 shrink-0">
          <button
            type="button"
            onClick={() => setTab('shop')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
              tab === 'shop'
                ? 'bg-amber-500 border-amber-300 text-slate-950'
                : 'bg-[#06131f] border-cyan-400/20 text-cyan-100/80 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Shop &amp; Trade
          </button>
          <button
            type="button"
            onClick={() => setTab('chest')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
              tab === 'chest'
                ? 'bg-yellow-400 border-yellow-200 text-slate-950'
                : 'bg-[#06131f] border-yellow-400/25 text-yellow-200 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Letter Chest
            <span
              className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-mono-tabular leading-none ${
                tab === 'chest'
                  ? 'bg-slate-950/20 text-slate-950'
                  : stencilsUnlocked && billboardsUnlocked
                    ? 'bg-lime-400/20 text-lime-300'
                    : 'bg-slate-800 text-cyan-200'
              }`}
            >
              {chestStatus.upperCollected}/{chestStatus.upperTotal} · {chestStatus.lowerCollected}/
              {chestStatus.lowerTotal}
            </span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'chest' ? (
            <>
              {/* Capital Letter Chest (A-Z -> Graffiti Stencils) */}
              <section className="rounded-xl border border-yellow-400/35 bg-[#0e1e2e] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-black uppercase tracking-wider text-yellow-300">
                        Capital Letter Chest — Graffiti Stencils
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          stencilsUnlocked
                            ? 'bg-lime-400/20 border border-lime-400/50 text-lime-300'
                            : 'bg-slate-800 border border-slate-700 text-slate-300'
                        }`}
                      >
                        {stencilsUnlocked ? (
                          <>
                            <Unlock className="w-3 h-3" /> STENCILS UNLOCKED
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" /> {chestStatus.upperCollected}/
                            {chestStatus.upperTotal}
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Collect all 26 CAPITAL letters (A–Z) to unlock all 4 graffiti stencil styles. Collected spray cans respawn and cycle through both cases.
                    </p>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[#050f19] border border-yellow-400/20 overflow-hidden">
                  <div
                    className="h-full bg-yellow-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (chestStatus.upperCollected / Math.max(1, chestStatus.upperTotal)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                  {REQUIRED_UPPER_LETTERS.map((ch) => {
                    const has = upperSet.has(ch);
                    const where = getLevelsContainingLetter(ch, true).join('/');
                    return (
                      <div
                        key={ch}
                        title={has ? `CAPITAL "${ch}" collected!` : `Find "${ch}" on ${where}`}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-lg border text-center ${
                          has
                            ? 'bg-[#2a1f07] border-yellow-400/80 text-yellow-300 shadow'
                            : 'bg-[#06111b] border-slate-800 text-slate-600'
                        }`}
                      >
                        <span className="font-display text-base font-black leading-none">{ch}</span>
                        <span
                          className={`text-[9px] font-mono-tabular mt-0.5 ${
                            has ? 'text-yellow-200/80' : 'text-slate-600'
                          }`}
                        >
                          {has ? 'OK' : where}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Lowercase Letter Chest (a-z -> Course Billboards) */}
              <section className="rounded-xl border border-cyan-400/35 bg-[#0c1d2d] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
                        Lowercase Letter Chest — Course Billboards
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          billboardsUnlocked
                            ? 'bg-lime-400/20 border border-lime-400/50 text-lime-300'
                            : 'bg-slate-800 border border-slate-700 text-slate-300'
                        }`}
                      >
                        {billboardsUnlocked ? (
                          <>
                            <Unlock className="w-3 h-3" /> BILLBOARDS UNLOCKED
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" /> {chestStatus.lowerCollected}/
                            {chestStatus.lowerTotal}
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Collect all 26 lowercase letters (a–z) to unlock the giant graffiti billboard in every course. Spray cans respawn and cycle through both cases.
                    </p>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[#050f19] border border-cyan-400/20 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (chestStatus.lowerCollected / Math.max(1, chestStatus.lowerTotal)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                  {REQUIRED_LOWER_LETTERS.map((ch) => {
                    const has = lowerSet.has(ch);
                    const where = getLevelsContainingLetter(ch, false).join('/');
                    return (
                      <div
                        key={ch}
                        title={has ? `lowercase "${ch}" collected!` : `Find "${ch}" on ${where}`}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-lg border text-center ${
                          has
                            ? 'bg-[#082c3e] border-cyan-400/80 text-white shadow'
                            : 'bg-[#06111b] border-slate-800 text-slate-600'
                        }`}
                      >
                        <span className="font-display text-base font-black leading-none">{ch}</span>
                        <span
                          className={`text-[9px] font-mono-tabular mt-0.5 ${
                            has ? 'text-cyan-200/80' : 'text-slate-600'
                          }`}
                        >
                          {has ? 'OK' : where}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Billboard & Stencil Painter Studio */}
              <section className="rounded-xl border border-amber-400/35 bg-[#0a1a28] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                      Course Billboard Stencil Studio
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Pick a course billboard and spray your unlocked capital graffiti stencils onto the 3D park sign.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {LEVELS.map((lv) => (
                      <button
                        key={lv.id}
                        type="button"
                        onClick={() => handleSelectEditCourse(lv.id)}
                        className={`px-2 py-1 rounded text-[11px] font-bold border transition-colors ${
                          editLevelId === lv.id
                            ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                            : 'bg-[#05121e] border-cyan-400/20 text-cyan-100 hover:border-cyan-300'
                        }`}
                      >
                        {lv.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Billboard Canvas Preview */}
                <div className="rounded-lg border-2 border-slate-700 overflow-hidden bg-slate-950 shadow-inner">
                  <canvas
                    ref={previewCanvasRef}
                    width={768}
                    height={336}
                    className="w-full h-auto block"
                  />
                </div>

                {/* Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-cyan-200">
                      Stencil Tag (up to 10 letters)
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      disabled={!stencilsUnlocked}
                      value={draftTag.text}
                      onChange={(e) =>
                        setDraftTag((prev) => ({
                          ...prev,
                          text: e.target.value.replace(/[^a-zA-Z0-9 ]/g, '').toUpperCase().slice(0, 10),
                        }))
                      }
                      placeholder="SKATE"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#05121e] border border-cyan-400/35 text-sm font-display font-black tracking-widest text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-400 disabled:opacity-50"
                    />
                    <div className="flex flex-wrap gap-1">
                      {STENCIL_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          disabled={!stencilsUnlocked}
                          onClick={() => setDraftTag((prev) => ({ ...prev, style: st.id }))}
                          title={st.description}
                          className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors disabled:opacity-40 ${
                            draftTag.style === st.id
                              ? 'bg-amber-400 border-amber-200 text-slate-950'
                              : 'bg-[#05121e] border-slate-700 text-slate-300 hover:border-cyan-400'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-cyan-200">
                      Spray Paint Color &amp; Backdrop
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CAN_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          disabled={!stencilsUnlocked}
                          onClick={() => setDraftTag((prev) => ({ ...prev, color: c.id }))}
                          title={c.name}
                          className={`w-6 h-6 rounded-full border-2 transition-transform disabled:opacity-40 ${
                            draftTag.color === c.id
                              ? 'border-white scale-110'
                              : 'border-slate-800 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {BILLBOARD_BACKGROUNDS.map((bg) => (
                        <button
                          key={bg.id}
                          type="button"
                          disabled={!billboardsUnlocked}
                          onClick={() => setDraftTag((prev) => ({ ...prev, bgHex: bg.hex }))}
                          className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors disabled:opacity-40 ${
                            draftTag.bgHex === bg.hex
                              ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                              : 'bg-[#05121e] border-slate-700 text-slate-300 hover:border-cyan-400'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-400">
                    {stencilsUnlocked && billboardsUnlocked
                      ? `Ready to spray onto ${editLevel.shortLabel}: ${editLevel.name}`
                      : !billboardsUnlocked && !stencilsUnlocked
                        ? 'Unlock both collections in the Letter Chest above to paint 3D billboards.'
                        : !billboardsUnlocked
                          ? `Need ${chestStatus.lowerTotal - chestStatus.lowerCollected} more lowercase letters to unlock billboards.`
                          : `Need ${chestStatus.upperTotal - chestStatus.upperCollected} more CAPITAL letters to unlock stencils.`}
                  </span>
                  <button
                    type="button"
                    disabled={!stencilsUnlocked || !billboardsUnlocked}
                    onClick={() => {
                      const cleanText = (draftTag.text || 'SKATE').trim().toUpperCase().slice(0, 10) || 'SKATE';
                      onSaveBillboardTag(editLevelId, { ...draftTag, text: cleanText });
                    }}
                    className={`px-4 py-1.5 rounded-lg text-xs font-black transition-colors whitespace-nowrap ${
                      stencilsUnlocked && billboardsUnlocked
                        ? 'bg-lime-400 text-slate-950 hover:bg-lime-300'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Spray on {editLevel.shortLabel} Billboard
                  </button>
                </div>
              </section>
            </>
          ) : (
            <>
          {/* Spray Can Inventory & Trade-In Counter */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Spray Can Stash ({totalCans} ready to trade)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Lifetime collected: {saveState.totalCansCollected} · Traded: {saveState.totalCansTraded}
                </p>
              </div>
              <button
                type="button"
                disabled={totalCans === 0}
                onClick={onTradeAll}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  totalCans > 0
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {totalCans > 0 ? `Trade All (+$${totalValue})` : 'Collect Cans to Trade'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CAN_COLORS.map((c) => {
                const count = saveState.inventory[c.id] || 0;
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                      count > 0
                        ? 'bg-[#0e2235] border-cyan-400/35'
                        : 'bg-[#06131f] border-slate-800 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <SprayCanIcon bodyHex={c.hex} capHex={`#${c.capHex.toString(16).padStart(6, '0')}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{c.name}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-300">
                          ×{count} · <span className="text-emerald-300">${c.value}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={count === 0}
                      onClick={() => onTradeColor(c.id)}
                      className={`px-2 py-1 text-[10px] font-bold rounded transition-colors shrink-0 ${
                        count > 0
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'bg-slate-800 text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      Trade
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Graffiti Letters Trade-In Section (CAPITAL & lowercase) */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-yellow-300">
                  Graffiti Letters ({letters.length} ready · {upperCount} CAP / {lowerCount} low)
                </h3>
                <p className="text-[11px] text-slate-400">
                  CAPITAL: ${LETTER_VALUE_UPPER} ea · lowercase: ${LETTER_VALUE_LOWER} ea · Traded:{' '}
                  {saveState.totalLettersTraded}
                </p>
              </div>
              <button
                type="button"
                disabled={letters.length === 0}
                onClick={onTradeAllLetters}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  letters.length > 0
                    ? 'bg-yellow-400 text-slate-950 hover:bg-yellow-300'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {letters.length > 0
                  ? `Trade Letters (+$${totalLettersValue})`
                  : 'No Letters Collected'}
              </button>
            </div>

            {letters.length === 0 ? (
              <div className="px-3 py-2.5 rounded-lg border border-slate-800 bg-[#06131f] text-[11px] text-slate-400">
                Ride the rails and launch above the half-pipe to snag floating CAPITAL &amp; lowercase graffiti letters.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {letters.map((lt) => (
                  <button
                    key={lt.id}
                    type="button"
                    onClick={() => onTradeLetter(lt.id)}
                    title={`Trade ${lt.isUpper ? 'CAPITAL' : 'lowercase'} "${lt.char}" for $${
                      lt.isUpper ? LETTER_VALUE_UPPER : LETTER_VALUE_LOWER
                    }`}
                    className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                      lt.isUpper
                        ? 'bg-[#1f1608] border-yellow-400/60 hover:bg-yellow-500/25'
                        : 'bg-[#0b1c2d] border-cyan-400/50 hover:bg-cyan-500/20'
                    }`}
                  >
                    <span
                      className={`font-display text-base font-black leading-none ${
                        lt.isUpper ? 'text-yellow-300' : 'text-white'
                      }`}
                    >
                      {lt.char}
                    </span>
                    <span className="text-[10px] font-mono-tabular text-emerald-300">
                      ${lt.isUpper ? LETTER_VALUE_UPPER : LETTER_VALUE_LOWER}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Upgrades Bench */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Performance Upgrades
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {UPGRADE_SPECS.map((spec) => {
                const tier = saveState.upgrades[spec.key] || 0;
                const maxed = tier >= 3;
                const nextCost = maxed ? 0 : spec.costs[tier];
                const canAfford = !maxed && saveState.cash >= nextCost;

                return (
                  <div
                    key={spec.key}
                    className="flex flex-col justify-between gap-2 p-3 rounded-lg border border-cyan-400/20 bg-[#0c1d2e]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white">{spec.label}</div>
                        <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                          {spec.description}
                        </p>
                      </div>
                      <span
                        className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-[#05121e] border border-cyan-400/25 shrink-0"
                        style={{ color: spec.accentHex }}
                      >
                        {spec.tierLabels[tier]}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-1 flex-1">
                        {[0, 1, 2].map((seg) => (
                          <div
                            key={seg}
                            className="h-2 flex-1 rounded-sm border border-slate-700"
                            style={{
                              backgroundColor: seg < tier ? spec.accentHex : '#0a1622',
                            }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyUpgrade(spec.key)}
                        className={`px-3 py-1 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          maxed
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 cursor-default'
                            : canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'MAXED' : `Buy $${nextCost}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Paint Finishes */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-pink-300">
              Board &amp; Skate Glow Finishes
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GEAR_FINISHES.map((fin) => {
                const unlocked = saveState.unlockedFinishes.includes(fin.id);
                const equipped = saveState.equippedFinish === fin.id;
                const canAfford = unlocked || saveState.cash >= fin.cost;

                return (
                  <button
                    key={fin.id}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onSelectOrBuyFinish(fin.id)}
                    className={`flex flex-col items-start gap-1.5 p-2.5 rounded-lg border text-left transition-colors ${
                      equipped
                        ? 'bg-[#122a40] border-amber-400'
                        : unlocked
                          ? 'bg-[#0b1c2c] border-cyan-400/30 hover:border-cyan-300'
                          : canAfford
                            ? 'bg-[#0b1c2c] border-slate-700 hover:border-amber-400/70'
                            : 'bg-[#06131f] border-slate-800 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        style={{ backgroundColor: fin.swatchHex }}
                      />
                      {equipped && <Check className="w-3.5 h-3.5 text-amber-300" />}
                    </div>
                    <div className="text-xs font-semibold text-white">{fin.label}</div>
                    <div className="text-[10px] font-mono-tabular text-emerald-300">
                      {equipped ? 'Equipped' : unlocked ? 'Equip' : `$${fin.cost}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
            </>
          )}
        </div>

        {/* Footer: Level Picker & Respawn Cans */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[#0f2336] border-t border-cyan-400/20 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {LEVELS.map((lv) => {
              const found = lv.cans.filter((c) => saveState.collectedIds.includes(c.id)).length;
              const isCurr = lv.id === activeLevelId;
              return (
                <button
                  key={lv.id}
                  type="button"
                  onClick={() => {
                    onSelectLevel(lv.id);
                    onClose();
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    isCurr
                      ? 'bg-orange-500 border-orange-400 text-slate-950'
                      : 'bg-[#061626] border-cyan-400/25 text-cyan-100 hover:border-cyan-300'
                  }`}
                >
                  {lv.shortLabel}: {lv.name} ({found}/{lv.cans.length})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onResetLevelCans}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#061626] border border-cyan-400/25 text-cyan-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            Refill {activeLevel.shortLabel} ({collectedInLevel}/{activeLevel.cans.length} ·{' '}
            {collectedLettersInLevel}/{activeLevel.letters.length})
          </button>
        </div>
      </div>
    </div>
  );
}
