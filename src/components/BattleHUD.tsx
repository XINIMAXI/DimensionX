import { BookOpen, Pause, RotateCcw, Shield, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import { ELEMENT_META } from '../game/characters';
import { canUseSkill, getActiveCombatant, getUpcomingTurnQueue } from '../game/battleEngine';
import type { ExtractedCharacterAssets } from '../game/spriteExtractor';
import type { BattleState, DamageEvent, SkillDefinition } from '../game/types';

export interface CutInState {
  id: number;
  characterId: string;
  characterName: string;
  skillNameTh: string;
  skillNameEn: string;
  accentColor: string;
}

interface BattleHUDProps {
  battleState: BattleState;
  assets: Map<string, ExtractedCharacterAssets> | null;
  overlayElementsRef: React.MutableRefObject<Map<string, HTMLDivElement>>;
  damagePopups: DamageEvent[];
  parryPrompt: { attackerName: string; skillNameTh: string } | null;
  cutIn: CutInState | null;
  isMuted: boolean;
  isAnimatingAction: boolean;
  onSelectSkill: (skillId: string) => void;
  onCastSkill: (skillId: string) => void;
  onAdjustBoost: (delta: number) => void;
  onSelectTarget: (targetId: string) => void;
  onTriggerParry: () => void;
  onOpenPortfolio: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onPause: () => void;
}

export function BattleHUD({
  battleState,
  assets,
  overlayElementsRef,
  damagePopups,
  parryPrompt,
  cutIn,
  isMuted,
  isAnimatingAction,
  onSelectSkill,
  onCastSkill,
  onAdjustBoost,
  onSelectTarget,
  onTriggerParry,
  onOpenPortfolio,
  onToggleMute,
  onRestart,
  onPause,
}: BattleHUDProps) {
  const activeActor = getActiveCombatant(battleState);
  const isHeroTurn = activeActor.side === 'hero' && battleState.status === 'active' && !isAnimatingAction;
  const turnQueue = getUpcomingTurnQueue(battleState, 6);
  const heroes = battleState.combatants.filter((c) => c.side === 'hero');
  const enemies = battleState.combatants.filter((c) => c.side === 'boss');

  const selectedSkill: SkillDefinition =
    activeActor.skills.find((s) => s.id === battleState.selectedSkillId) ?? activeActor.skills[0];

  const setOverlayRef = (id: string) => (el: HTMLDivElement | null) => {
    if (el) {
      overlayElementsRef.current.set(id, el);
    } else {
      overlayElementsRef.current.delete(id);
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* 1. 3D-Projected Floating Combatant Overlays (HP, Shield, Weaknesses, Damage Popups) */}
      {battleState.combatants.map((c) => {
        const isTarget = c.id === battleState.selectedTargetId;
        const popups = damagePopups.filter((d) => d.targetId === c.id);
        const hpPct = Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100));

        return (
          <div
            key={c.id}
            ref={setOverlayRef(c.id)}
            style={{ left: 0, top: 0, opacity: 0 }}
            className="absolute will-change-transform transition-opacity duration-150"
          >
            {/* Floating Damage / Heal / BREAK numbers */}
            <div className="relative flex flex-col items-center">
              {popups.map((p) => (
                <div
                  key={p.id}
                  className="animate-damage-pop absolute -top-7 left-1/2 whitespace-nowrap font-mono-num font-bold pointer-events-none"
                  style={{
                    color: p.isHeal
                      ? '#34d399'
                      : p.isParried
                      ? '#38bdf8'
                      : p.isBreak
                      ? '#fde047'
                      : p.isWeak
                      ? '#fbbf24'
                      : '#f8fafc',
                    fontSize: p.isCrit || p.isBreak ? '1.65rem' : '1.25rem',
                    textShadow: '0 2px 10px rgba(0,0,0,0.95)',
                  }}
                >
                  {p.isBreak && <span className="block text-xs tracking-widest text-amber-300 text-center">BREAK!</span>}
                  {p.isParried && <span className="block text-xs tracking-widest text-sky-300 text-center">PARRIED!</span>}
                  {p.isHeal ? `+${p.amount}` : `-${p.amount}`}
                  {p.isCrit && !p.isHeal ? '!' : ''}
                </div>
              ))}

              {/* Boss Overhead Tactical Bar (IMG_5762 style) */}
              {c.side === 'boss' && c.alive && (
                <button
                  type="button"
                  onClick={() => onSelectTarget(c.id)}
                  className={`pointer-events-auto flex flex-col items-center px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${
                    isTarget ? 'border-rose-400 shadow-lg' : 'border-white/15'
                  }`}
                  style={{
                    backgroundColor: 'rgba(10, 12, 22, 0.86)',
                    minWidth: '154px',
                  }}
                >
                  <div className="w-full flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-100 truncate">{c.name}</span>
                    <span className="font-mono-num text-slate-300">{c.hp}</span>
                  </div>

                  {/* HP Progress Bar */}
                  <div className="w-full h-1.5 rounded-full bg-white/10 mt-1 overflow-hidden">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${hpPct}%`,
                        backgroundColor: c.broken ? '#fbbf24' : '#f43f5e',
                      }}
                    />
                  </div>

                  {/* Shield Break Pips + Elemental Weaknesses */}
                  <div className="w-full flex items-center justify-between gap-2 mt-1.5">
                    <div className="flex items-center gap-1" title="Shield Points">
                      <Shield className="w-3 h-3 text-amber-300 shrink-0" />
                      {c.broken ? (
                        <span className="text-[10px] font-bold tracking-wider text-amber-300">
                          BROKEN
                        </span>
                      ) : (
                        <span className="font-mono-num text-[11px] font-bold text-amber-200">
                          {c.shield}/{c.maxShield}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {c.weaknesses.map((w) => (
                        <span
                          key={w}
                          title={`Weak to ${ELEMENT_META[w].label}`}
                          className="w-2.5 h-2.5 rounded-sm border border-black/40"
                          style={{ backgroundColor: ELEMENT_META[w].color }}
                        />
                      ))}
                    </div>
                  </div>
                </button>
              )}

              {/* Hero Active Pointer Marker */}
              {c.side === 'hero' && c.alive && c.id === activeActor.id && (
                <div
                  className="px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider text-slate-950"
                  style={{ backgroundColor: c.accentHex }}
                >
                  ACTIVE
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* 2. Top Perimeter Bar: Turn Order Timeline (Left) + Utility Icons (Right) */}
      <div className="flex items-start justify-between gap-2 p-3 md:p-5">
        {/* Turn Order Timeline */}
        <div
          className="pointer-events-auto flex items-center gap-1 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-white/10 min-w-0"
          style={{ backgroundColor: 'rgba(10, 13, 24, 0.85)' }}
        >
          <span className="text-[11px] uppercase tracking-wider text-amber-200/80 mr-1.5 hidden sm:inline">
            Turn Order
          </span>
          {turnQueue.map((unit, idx) => {
            const thumb = assets?.get(unit.defId)?.spriteDataUrl;
            const isFirst = idx === 0;
            return (
              <div
                key={`${unit.id}_${idx}`}
                title={`${unit.name} (${unit.side === 'hero' ? 'Ally' : 'Boss'})`}
                className={`relative flex items-center justify-center rounded-lg border transition-transform ${
                  idx >= 4 ? 'hidden sm:flex' : ''
                } ${
                  isFirst ? 'w-8 h-8 sm:w-9 sm:h-9 scale-105' : 'w-6 h-6 sm:w-7 sm:h-7 opacity-80'
                }`}
                style={{
                  borderColor: isFirst ? unit.accentHex : 'rgba(255,255,255,0.16)',
                  backgroundColor:
                    unit.side === 'hero' ? 'rgba(30, 41, 59, 0.85)' : 'rgba(69, 10, 24, 0.78)',
                }}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={unit.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain pixelated p-0.5"
                  />
                ) : (
                  <span className="text-[10px] font-bold">{unit.name.slice(0, 2)}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Top-Right Compact Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPortfolio();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-medium text-amber-100 border border-amber-300/35 hover:border-amber-300/75 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(10, 13, 24, 0.88)' }}
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden xs:inline sm:inline">Portfolio</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={isMuted ? 'Unmute audio [M]' : 'Mute audio [M]'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="p-1.5 sm:p-2 rounded-lg text-slate-200 border border-white/15 hover:border-white/40 cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 13, 24, 0.88)' }}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart battle [R]"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="p-1.5 sm:p-2 rounded-lg text-slate-200 border border-white/15 hover:border-white/40 cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 13, 24, 0.88)' }}
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause battle [P]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="p-1.5 sm:p-2 rounded-lg text-slate-200 border border-white/15 hover:border-white/40 cursor-pointer"
            style={{ backgroundColor: 'rgba(10, 13, 24, 0.88)' }}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3. Dramatic Expedition Portrait Cut-In Banner */}
      {cutIn && (
        <div
          key={cutIn.id}
          className="animate-cut-in fixed left-0 top-1/4 z-20 flex items-center gap-4 pl-6 pr-10 py-3 border-y border-amber-300/40 pointer-events-none"
          style={{
            background: `linear-gradient(90deg, rgba(10, 12, 22, 0.96) 0%, ${cutIn.accentColor}38 65%, transparent 100%)`,
          }}
        >
          {assets?.get(cutIn.characterId)?.portraitDataUrl && (
            <img
              src={assets.get(cutIn.characterId)!.portraitDataUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-24 w-24 object-contain object-top"
            />
          )}
          <div>
            <div className="text-xs uppercase tracking-[0.22em] text-amber-300 font-semibold">
              {cutIn.characterName}
            </div>
            <div className="font-display text-2xl md:text-3xl font-bold text-white">
              {cutIn.skillNameTh}
            </div>
            <div className="text-xs text-slate-300">{cutIn.skillNameEn}</div>
          </div>
        </div>
      )}

      {/* 4. Expedition Parry Prompt during Boss Attack Windup */}
      {parryPrompt && (
        <div className="fixed inset-x-0 bottom-52 z-20 flex flex-col items-center pointer-events-none">
          <button
            type="button"
            onClick={onTriggerParry}
            className="pointer-events-auto relative flex flex-col items-center justify-center px-7 py-3 rounded-xl border-2 border-amber-300 text-amber-100 shadow-2xl cursor-pointer active:scale-95"
            style={{ backgroundColor: 'rgba(15, 18, 32, 0.94)' }}
          >
            <span
              aria-hidden="true"
              className="animate-parry-ring absolute inset-0 rounded-xl border-2 border-amber-300 pointer-events-none"
            />
            <span className="text-[11px] uppercase tracking-[0.2em] text-amber-300">
              {parryPrompt.attackerName} · {parryPrompt.skillNameTh}
            </span>
            <span className="font-display text-lg font-bold text-white mt-0.5">
              PARRY! [Space]
            </span>
          </button>
        </div>
      )}

      {/* 5. Bottom Unified Party Vitality & Tactical Skill Dock */}
      <div className="fixed inset-x-0 bottom-0 p-3 md:p-5 flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
        {/* Left: Compact Combat Log + 3 Hero Vitality Cards */}
        <div className="flex flex-col gap-2 max-w-2xl">
          {/* Last 2 Battle Log Lines */}
          <div className="hidden md:flex flex-col gap-0.5 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-slate-200/90 max-w-md"
            style={{ backgroundColor: 'rgba(10, 12, 22, 0.80)' }}
          >
            {battleState.logs.slice(-2).map((entry) => (
              <div
                key={entry.id}
                className="truncate"
                style={{
                  color:
                    entry.tone === 'break'
                      ? '#fde047'
                      : entry.tone === 'boss'
                      ? '#fda4af'
                      : entry.tone === 'hero'
                      ? '#bae6fd'
                      : '#cbd5e1',
                }}
              >
                {entry.text}
              </div>
            ))}
          </div>

          {/* Hero Party Status Row */}
          <div className="pointer-events-auto grid grid-cols-3 gap-2">
            {heroes.map((h) => {
              const isTurn = h.id === activeActor.id;
              const thumb = assets?.get(h.defId)?.spriteDataUrl;
              const hpPct = Math.max(0, Math.min(100, (h.hp / h.maxHp) * 100));
              const spPct = Math.max(0, Math.min(100, (h.sp / h.maxSp) * 100));

              return (
                <div
                  key={h.id}
                  className={`p-2.5 rounded-xl border transition-all ${
                    isTurn ? 'border-amber-300/80 shadow-lg' : 'border-white/12'
                  } ${!h.alive ? 'opacity-45' : ''}`}
                  style={{
                    backgroundColor: isTurn
                      ? 'rgba(20, 26, 46, 0.94)'
                      : 'rgba(10, 13, 24, 0.86)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    {thumb && (
                      <img
                        src={thumb}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 object-contain pixelated shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-100 truncate">
                          {h.name}
                        </span>
                        {/* BP Pips */}
                        <div className="flex items-center gap-0.5 shrink-0" title={`Boost Points: ${h.bp}`}>
                          {[0, 1, 2, 3, 4].map((pip) => (
                            <span
                              key={pip}
                              className="w-1.5 h-1.5 rounded-full"
                              style={{
                                backgroundColor:
                                  pip < h.bp ? '#fbbf24' : 'rgba(255,255,255,0.16)',
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      {/* HP Bar */}
                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num text-emerald-300">
                        <span>HP</span>
                        <span>{h.hp}</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-300"
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>

                      {/* SP Bar */}
                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num text-sky-300">
                        <span>SP</span>
                        <span>{h.sp}</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 transition-all duration-300"
                          style={{ width: `${spPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Active Hero Command Dock (Boost + 4 Vivid Skills + Target Switcher) */}
        <div
          className="pointer-events-auto flex flex-col gap-2.5 p-3 rounded-xl border border-amber-400/25 lg:w-[560px]"
          style={{ backgroundColor: 'rgba(10, 13, 24, 0.92)' }}
        >
          {/* Top Command Header: Active Actor + Target Switch + Boost Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: activeActor.accentHex }}
              />
              <span className="font-semibold text-amber-100">
                {isHeroTurn ? `${activeActor.name}'s Turn` : `${activeActor.name} Acting...`}
              </span>
              {enemies.filter((e) => e.alive).length > 1 && isHeroTurn && (
                <div className="flex items-center gap-1 ml-2">
                  {enemies
                    .filter((e) => e.alive)
                    .map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => onSelectTarget(e.id)}
                        className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer whitespace-nowrap ${
                          e.id === battleState.selectedTargetId
                            ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                            : 'border-white/15 text-slate-300 hover:border-white/35'
                        }`}
                      >
                        {e.name}
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Boost Controls */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-amber-200/80">Boost [Q/E]</span>
              <button
                type="button"
                disabled={!isHeroTurn || battleState.boostLevel <= 0}
                onClick={() => onAdjustBoost(-1)}
                className="w-6 h-6 rounded border border-white/15 text-slate-200 disabled:opacity-35 hover:border-amber-300 cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-num font-bold text-amber-300 w-8 text-center">
                x{battleState.boostLevel + 1}
              </span>
              <button
                type="button"
                disabled={
                  !isHeroTurn ||
                  battleState.boostLevel >= Math.min(3, activeActor.bp)
                }
                onClick={() => onAdjustBoost(1)}
                className="w-6 h-6 rounded border border-white/15 text-slate-200 disabled:opacity-35 hover:border-amber-300 cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          {/* 4 Skill Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {activeActor.skills.map((skill, idx) => {
              const affordable = canUseSkill(activeActor, skill);
              const isSelected = skill.id === selectedSkill.id;
              const sElem = ELEMENT_META[skill.element];

              return (
                <button
                  key={skill.id}
                  type="button"
                  disabled={!isHeroTurn || !affordable}
                  onMouseEnter={() => isHeroTurn && affordable && onSelectSkill(skill.id)}
                  onClick={() => {
                    if (!isHeroTurn || !affordable) return;
                    onCastSkill(skill.id);
                  }}
                  className={`relative flex flex-col justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected && isHeroTurn
                      ? 'border-amber-300 bg-white/[0.09] -translate-y-0.5'
                      : 'border-white/12 bg-white/[0.03] hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-num text-[10px] text-slate-400">
                      [{idx + 1}]
                    </span>
                    <span className="font-mono-num text-[10px] font-semibold text-sky-300">
                      {skill.spCost === 0 ? '+15 SP' : `${skill.spCost} SP`}
                    </span>
                  </div>

                  <div className="mt-1">
                    <div className="text-xs font-semibold text-slate-50 truncate">
                      {skill.nameTh}
                    </div>
                    <div
                      className="text-[10px] font-medium truncate"
                      style={{ color: sElem.color }}
                    >
                      {sElem.labelTh} · {skill.targetType === 'all_enemies' ? 'หมู่' : skill.targetType === 'all_allies' ? 'ฟื้นฟูทีม' : skill.targetType === 'self' ? 'ตนเอง' : 'เดี่ยว'}
                    </div>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300">
                    <span className="inline-flex items-center gap-0.5">
                      {skill.isUltimate ? (
                        <Sparkles className="w-3 h-3 text-amber-300" />
                      ) : (
                        <Zap className="w-3 h-3" style={{ color: skill.primaryColor }} />
                      )}
                      {skill.hits > 1 ? `${skill.hits}H` : '1H'}
                    </span>
                    <span
                      className="h-1 w-8 rounded-full"
                      style={{ backgroundColor: skill.primaryColor }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
