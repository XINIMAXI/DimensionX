import { useCallback, useEffect, useRef, useState } from 'react';
import { BattleHUD, type CutInState } from './components/BattleHUD';
import { CharacterPortfolio } from './components/CharacterPortfolio';
import { HD2DBattleCanvas, type HD2DBattleCanvasHandle } from './components/HD2DBattleCanvas';
import { OutcomeModal } from './components/OutcomeModal';
import { TitleScreen } from './components/TitleScreen';
import { audioSynth } from './game/audioSynth';
import {
  adjustBoostLevel,
  canUseSkill,
  chooseBossAction,
  createInitialBattleState,
  executeSkillAction,
  getActiveCombatant,
  selectTarget,
  setSelectedSkill,
} from './game/battleEngine';
import { CHARACTERS, getCharacterById } from './game/characters';
import { preloadAllCharacterAssets, type ExtractedCharacterAssets } from './game/spriteExtractor';
import type { BattleState, DamageEvent } from './game/types';

type ScreenMode = 'title' | 'playing' | 'portfolio';

export default function App() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [mode, setMode] = useState<ScreenMode>(autostart ? 'playing' : 'title');
  const [returnModeAfterPortfolio, setReturnModeAfterPortfolio] = useState<'title' | 'playing'>(
    autostart ? 'playing' : 'title'
  );
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [assets, setAssets] = useState<Map<string, ExtractedCharacterAssets> | null>(null);
  const [battleState, setBattleState] = useState<BattleState>(() => createInitialBattleState());
  const [portfolioFocusId, setPortfolioFocusId] = useState<string>(CHARACTERS[0].id);
  const [damagePopups, setDamagePopups] = useState<DamageEvent[]>([]);
  const [cutIn, setCutIn] = useState<CutInState | null>(null);
  const [parryPrompt, setParryPrompt] = useState<{
    attackerName: string;
    skillNameTh: string;
  } | null>(null);
  const [isAnimatingAction, setIsAnimatingAction] = useState(false);

  const canvasRef = useRef<HD2DBattleCanvasHandle | null>(null);
  const overlayElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const parriedRef = useRef(false);
  const parryActiveRef = useRef(false);
  const bossTimeoutRef = useRef<number | null>(null);
  const parryTimeoutRef = useRef<number | null>(null);
  const battleStateRef = useRef(battleState);
  battleStateRef.current = battleState;

  // Load & extract all 2D pixel sprites and portraits once
  useEffect(() => {
    let mounted = true;
    preloadAllCharacterAssets()
      .then((map) => {
        if (mounted) setAssets(map);
      })
      .catch((err) => {
        console.error('Asset extraction failed:', err);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync document.body.dataset.state for predictable game lifecycle state
  useEffect(() => {
    if (mode === 'title') {
      document.body.dataset.state = 'title';
    } else if (battleState.status !== 'active') {
      document.body.dataset.state = 'gameover';
    } else if (isPaused || mode === 'portfolio') {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [mode, isPaused, battleState.status]);

  const clearPendingTimers = useCallback(() => {
    if (bossTimeoutRef.current !== null) {
      window.clearTimeout(bossTimeoutRef.current);
      bossTimeoutRef.current = null;
    }
    if (parryTimeoutRef.current !== null) {
      window.clearTimeout(parryTimeoutRef.current);
      parryTimeoutRef.current = null;
    }
    parryActiveRef.current = false;
    parriedRef.current = false;
    setParryPrompt(null);
    setIsAnimatingAction(false);
  }, []);

  const pushDamagePopups = useCallback((events: DamageEvent[]) => {
    if (events.length === 0) return;
    setDamagePopups((prev) => [...prev, ...events]);
    window.setTimeout(() => {
      const ids = new Set(events.map((e) => e.id));
      setDamagePopups((prev) => prev.filter((e) => !ids.has(e.id)));
    }, 1080);
  }, []);

  const showCutIn = useCallback((defId: string, name: string, skillNameTh: string, skillNameEn: string, accent: string) => {
    const id = Date.now() + Math.random();
    setCutIn({
      id,
      characterId: defId,
      characterName: name,
      skillNameTh,
      skillNameEn,
      accentColor: accent,
    });
    window.setTimeout(() => {
      setCutIn((prev) => (prev && prev.id === id ? null : prev));
    }, 1350);
  }, []);

  const commitSkillResolution = useCallback(
    (skillId: string, targetId: string, parried: boolean) => {
      const cur = battleStateRef.current;
      if (cur.status !== 'active') return;

      const res = executeSkillAction(cur, skillId, targetId, { parried });
      const isHealOnly =
        res.skillUsed.powerMultiplier === 0 &&
        (res.skillUsed.targetType === 'all_allies' || res.skillUsed.targetType === 'self');

      audioSynth.playSkillCast(res.skillUsed.element, Boolean(res.skillUsed.isUltimate));

      if (res.skillUsed.isUltimate || res.usedBoost >= 2) {
        showCutIn(
          res.actor.defId,
          res.actor.name,
          res.skillUsed.nameTh,
          res.skillUsed.name,
          res.skillUsed.primaryColor
        );
      }

      canvasRef.current?.triggerSkillCue({
        actorId: res.actor.id,
        targetIds: res.affectedTargets.map((t) => t.id),
        vfxStyle: res.skillUsed.vfxStyle,
        primaryColor: res.skillUsed.primaryColor,
        secondaryColor: res.skillUsed.secondaryColor,
        boostLevel: res.usedBoost,
        isUltimate: res.skillUsed.isUltimate,
        triggeredBreak: res.triggeredBreak,
        parried,
        isHealOnly,
      });

      window.setTimeout(() => {
        const hasCrit = res.damageEvents.some((e) => e.isCrit);
        if (!isHealOnly) {
          audioSynth.playImpact(hasCrit, res.triggeredBreak);
        }
        pushDamagePopups(res.damageEvents);
      }, 170);

      setBattleState(res.nextState);

      if (res.nextState.status === 'victory') {
        window.setTimeout(() => audioSynth.playOutcome(true), 450);
      } else if (res.nextState.status === 'defeat') {
        window.setTimeout(() => audioSynth.playOutcome(false), 450);
      }
    },
    [pushDamagePopups, showCutIn]
  );

  // Trigger Boss AI turns automatically when active combatant is a boss
  useEffect(() => {
    if (mode !== 'playing' || isPaused || battleState.status !== 'active') return;
    const active = getActiveCombatant(battleState);
    if (active.side !== 'boss') return;

    setIsAnimatingAction(true);

    bossTimeoutRef.current = window.setTimeout(() => {
      const latest = battleStateRef.current;
      if (latest.status !== 'active') return;
      const boss = getActiveCombatant(latest);
      if (boss.side !== 'boss') {
        setIsAnimatingAction(false);
        return;
      }

      const action = chooseBossAction(latest);
      const skill = boss.skills.find((s) => s.id === action.skillId) ?? boss.skills[0];

      // If offensive attack, open a 0.85s Expedition Parry window!
      if (skill.powerMultiplier > 0) {
        parriedRef.current = false;
        parryActiveRef.current = true;
        setParryPrompt({ attackerName: boss.name, skillNameTh: skill.nameTh });

        parryTimeoutRef.current = window.setTimeout(() => {
          parryActiveRef.current = false;
          setParryPrompt(null);
          commitSkillResolution(action.skillId, action.targetId, parriedRef.current);
          window.setTimeout(() => setIsAnimatingAction(false), 550);
        }, 850);
      } else {
        commitSkillResolution(action.skillId, action.targetId, false);
        window.setTimeout(() => setIsAnimatingAction(false), 550);
      }
    }, 520);

    return () => {
      if (bossTimeoutRef.current !== null) {
        window.clearTimeout(bossTimeoutRef.current);
        bossTimeoutRef.current = null;
      }
      if (parryTimeoutRef.current !== null) {
        window.clearTimeout(parryTimeoutRef.current);
        parryTimeoutRef.current = null;
      }
    };
  }, [battleState.activeCombatantId, battleState.status, mode, isPaused, commitSkillResolution]);

  const handleStartBattle = useCallback(() => {
    audioSynth.playUiSelect(1.1);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setIsPaused(false);
    setMode('playing');
  }, []);

  const handleRestartBattle = useCallback(
    (heroIds?: string[], bossIds?: string[]) => {
      clearPendingTimers();
      audioSynth.playUiSelect(1.0);
      setBattleState(createInitialBattleState(heroIds, bossIds));
      setDamagePopups([]);
      setCutIn(null);
      setIsPaused(false);
      setMode('playing');
    },
    [clearPendingTimers]
  );

  const handleTestCharacterInBattle = useCallback(
    (characterId: string) => {
      const charDef = getCharacterById(characterId);
      if (charDef.defaultSide === 'hero') {
        const others = ['aurelius', 'sylphie', 'freya'].filter((id) => id !== characterId);
        handleRestartBattle([characterId, ...others], ['vaelen', 'malakor']);
      } else {
        // Put the selected Boss character on the Hero vanguard side so the user can command their skills directly!
        const remainingBoss = ['vaelen', 'malakor'].filter((id) => id !== characterId);
        handleRestartBattle([characterId, 'aurelius', 'sylphie'], [...remainingBoss, 'freya']);
      }
    },
    [handleRestartBattle]
  );

  const handleCastSkill = useCallback(
    (skillId: string) => {
      const cur = battleStateRef.current;
      const actor = getActiveCombatant(cur);
      if (cur.status !== 'active' || actor.side !== 'hero' || isAnimatingAction) return;
      const skill = actor.skills.find((s) => s.id === skillId);
      if (!skill || !canUseSkill(actor, skill)) return;

      setIsAnimatingAction(true);
      commitSkillResolution(skill.id, cur.selectedTargetId, false);
      window.setTimeout(() => setIsAnimatingAction(false), 620);
    },
    [commitSkillResolution, isAnimatingAction]
  );

  const handleTriggerParry = useCallback(() => {
    if (!parryActiveRef.current || parriedRef.current) return;
    parriedRef.current = true;
    parryActiveRef.current = false;
    setParryPrompt(null);
    audioSynth.playParrySuccess();
    const firstHero = battleStateRef.current.combatants.find((c) => c.side === 'hero' && c.alive);
    if (firstHero) {
      canvasRef.current?.triggerParryFlash(firstHero.id);
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioSynth.setMuted(next);
      return next;
    });
  }, []);

  const handleOpenPortfolio = useCallback(() => {
    audioSynth.playUiSelect(1.05);
    const active = getActiveCombatant(battleStateRef.current);
    setPortfolioFocusId(active?.defId ?? CHARACTERS[0].id);
    if (mode === 'playing' || mode === 'title') {
      setReturnModeAfterPortfolio(mode);
    }
    setMode('portfolio');
  }, [mode]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (mode === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartBattle();
        }
        return;
      }

      if (mode === 'portfolio') {
        if (e.key === 'Escape') {
          setMode(returnModeAfterPortfolio);
        }
        return;
      }

      // Playing mode
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (battleStateRef.current.status === 'active') {
          setIsPaused((p) => !p);
        }
        return;
      }
      if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        handleRestartBattle();
        return;
      }
      if (isPaused) return;

      if (e.key === ' ' && parryActiveRef.current) {
        e.preventDefault();
        handleTriggerParry();
        return;
      }

      const cur = battleStateRef.current;
      const actor = getActiveCombatant(cur);
      if (actor.side !== 'hero' || cur.status !== 'active') return;

      if (e.key.toLowerCase() === 'q') {
        audioSynth.playUiSelect(0.9);
        setBattleState((s) => adjustBoostLevel(s, -1));
      } else if (e.key.toLowerCase() === 'e') {
        audioSynth.playBoostPip(cur.boostLevel + 1);
        setBattleState((s) => adjustBoostLevel(s, 1));
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const skill = actor.skills[idx];
        if (skill) {
          handleCastSkill(skill.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    isPaused,
    returnModeAfterPortfolio,
    handleStartBattle,
    handleToggleMute,
    handleRestartBattle,
    handleTriggerParry,
    handleCastSkill,
  ]);

  const modalKind: 'paused' | 'victory' | 'defeat' | null =
    battleState.status === 'victory'
      ? 'victory'
      : battleState.status === 'defeat'
      ? 'defeat'
      : isPaused && mode === 'playing'
      ? 'paused'
      : null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0d14]">
      {/* Persistent 3D HD-2D Cathedral Courtyard Viewport */}
      <HD2DBattleCanvas
        ref={canvasRef}
        battleState={battleState}
        assets={assets}
        mode={mode}
        overlayElementsRef={overlayElementsRef}
        onSelectTarget={(targetId) => {
          audioSynth.playUiSelect(1.15);
          setBattleState((s) => selectTarget(s, targetId));
        }}
      />

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleScreen
          onStartBattle={handleStartBattle}
          onOpenPortfolio={handleOpenPortfolio}
        />
      )}

      {/* Active Battle HUD */}
      {mode === 'playing' && (
        <BattleHUD
          battleState={battleState}
          assets={assets}
          overlayElementsRef={overlayElementsRef}
          damagePopups={damagePopups}
          parryPrompt={parryPrompt}
          cutIn={cutIn}
          isMuted={isMuted}
          isAnimatingAction={isAnimatingAction}
          onSelectSkill={(skillId) => setBattleState((s) => setSelectedSkill(s, skillId))}
          onCastSkill={handleCastSkill}
          onAdjustBoost={(delta) => {
            if (delta > 0) audioSynth.playBoostPip(battleState.boostLevel + 1);
            else audioSynth.playUiSelect(0.9);
            setBattleState((s) => adjustBoostLevel(s, delta));
          }}
          onSelectTarget={(targetId) => {
            audioSynth.playUiSelect(1.15);
            setBattleState((s) => selectTarget(s, targetId));
          }}
          onTriggerParry={handleTriggerParry}
          onOpenPortfolio={handleOpenPortfolio}
          onToggleMute={handleToggleMute}
          onRestart={() => handleRestartBattle()}
          onPause={() => setIsPaused((p) => !p)}
        />
      )}

      {/* Character Portfolio Showcase */}
      {mode === 'portfolio' && (
        <CharacterPortfolio
          assets={assets}
          initialCharacterId={portfolioFocusId}
          onBackToBattle={() => setMode(returnModeAfterPortfolio)}
          onTestCharacterInBattle={handleTestCharacterInBattle}
        />
      )}

      {/* Pause / Victory / Defeat Outcome Modal */}
      {mode === 'playing' && modalKind && (
        <OutcomeModal
          kind={modalKind}
          stats={battleState.stats}
          onResume={modalKind === 'paused' ? () => setIsPaused(false) : undefined}
          onPlayAgain={() => handleRestartBattle()}
          onOpenPortfolio={handleOpenPortfolio}
          onReturnTitle={() => {
            clearPendingTimers();
            setIsPaused(false);
            setBattleState(createInitialBattleState());
            setMode('title');
          }}
        />
      )}
    </div>
  );
}
