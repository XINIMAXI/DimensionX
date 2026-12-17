import { CHARACTERS, getCharacterById } from './characters';
import type {
  BattleLogEntry,
  BattleState,
  CombatantState,
  DamageEvent,
  SkillDefinition,
} from './types';

export interface SkillExecutionResult {
  nextState: BattleState;
  damageEvents: DamageEvent[];
  triggeredBreak: boolean;
  skillUsed: SkillDefinition;
  actor: CombatantState;
  affectedTargets: CombatantState[];
  usedBoost: number;
}

const DEFAULT_HERO_IDS = ['aurelius', 'sylphie', 'freya'];
const DEFAULT_BOSS_IDS = ['vaelen', 'malakor'];

function createCombatant(defId: string, side: 'hero' | 'boss', instanceIdx: number): CombatantState {
  const def = getCharacterById(defId);
  const hpScale = side === 'boss' && def.defaultSide === 'hero' ? 1.55 : 1;
  const maxHp = Math.round(def.maxHp * hpScale);
  return {
    id: `${def.id}_${side}_${instanceIdx}`,
    defId: def.id,
    name: def.name,
    title: def.title,
    side,
    element: def.element,
    accentHex: def.accentHex,
    hp: maxHp,
    maxHp,
    sp: def.maxSp,
    maxSp: def.maxSp,
    bp: side === 'hero' ? 1 : 0,
    atk: def.atk,
    def: def.def,
    spd: def.spd,
    critRate: def.critRate,
    shield: def.maxShield,
    maxShield: def.maxShield,
    weaknesses: [...def.weaknesses],
    broken: false,
    stunnedTurns: 0,
    guarding: false,
    atkBuffTurns: 0,
    actionGauge: Math.max(10, 1000 / Math.max(40, def.spd)) + instanceIdx * 0.25,
    alive: true,
    skills: def.skills,
  };
}

export function createInitialBattleState(
  heroIds: string[] = DEFAULT_HERO_IDS,
  bossIds: string[] = DEFAULT_BOSS_IDS
): BattleState {
  const heroes = heroIds.map((id, idx) => createCombatant(id, 'hero', idx));
  const bosses = bossIds.map((id, idx) => createCombatant(id, 'boss', idx));
  const combatants = [...heroes, ...bosses];

  // Pick fastest alive combatant to go first
  const sorted = [...combatants].sort((a, b) => a.actionGauge - b.actionGauge);
  const first = sorted[0];
  const baseline = first.actionGauge;
  for (const c of combatants) {
    c.actionGauge -= baseline;
  }

  const firstBoss = bosses[0];
  return {
    status: 'active',
    combatants,
    activeCombatantId: first.id,
    selectedSkillId: first.skills[0].id,
    selectedTargetId: firstBoss ? firstBoss.id : combatants[0].id,
    boostLevel: 0,
    stats: {
      turnsElapsed: 1,
      totalDamageDealt: 0,
      breaksTriggered: 0,
      parriesLanded: 0,
    },
    logs: [
      {
        id: 1,
        text: 'การต่อสู้เริ่มต้นขึ้น! โจมตีจุดอ่อนเพื่อทำลาย Shield และปลดปล่อยพลัง Boost',
        tone: 'system',
      },
    ],
    nextLogId: 2,
  };
}

export function getActiveCombatant(state: BattleState): CombatantState {
  return (
    state.combatants.find((c) => c.id === state.activeCombatantId) ??
    state.combatants.find((c) => c.alive) ??
    state.combatants[0]
  );
}

/**
 * Predicts the next N turns deterministically without mutating state.
 */
export function getUpcomingTurnQueue(state: BattleState, count = 7): CombatantState[] {
  const alive = state.combatants.filter((c) => c.alive);
  if (alive.length === 0) return [];

  const sim = alive.map((c) => ({
    combatant: c,
    gauge: c.id === state.activeCombatantId ? -0.001 : c.actionGauge,
    step: 1000 / Math.max(40, c.spd),
  }));

  const queue: CombatantState[] = [];
  for (let i = 0; i < count; i++) {
    sim.sort((a, b) => a.gauge - b.gauge);
    const next = sim[0];
    queue.push(next.combatant);
    const minG = next.gauge;
    for (const item of sim) {
      item.gauge -= minG;
    }
    next.gauge += next.step;
  }
  return queue;
}

export function canUseSkill(actor: CombatantState, skill: SkillDefinition): boolean {
  return actor.alive && actor.sp >= skill.spCost;
}

export function setSelectedSkill(state: BattleState, skillId: string): BattleState {
  const actor = getActiveCombatant(state);
  const skill = actor.skills.find((s) => s.id === skillId);
  if (!skill || !canUseSkill(actor, skill)) {
    return state;
  }

  let nextTargetId = state.selectedTargetId;
  if (skill.targetType === 'self') {
    nextTargetId = actor.id;
  } else if (skill.targetType === 'all_allies') {
    const ally = state.combatants.find((c) => c.alive && c.side === actor.side);
    if (ally) nextTargetId = ally.id;
  } else {
    const validEnemy = state.combatants.find(
      (c) => c.id === nextTargetId && c.alive && c.side !== actor.side
    );
    if (!validEnemy) {
      const firstEnemy = state.combatants.find((c) => c.alive && c.side !== actor.side);
      if (firstEnemy) nextTargetId = firstEnemy.id;
    }
  }

  return {
    ...state,
    selectedSkillId: skill.id,
    selectedTargetId: nextTargetId,
  };
}

export function adjustBoostLevel(state: BattleState, delta: number): BattleState {
  const actor = getActiveCombatant(state);
  if (actor.side !== 'hero') return state;
  const maxAllowed = Math.min(3, actor.bp);
  const nextBoost = Math.max(0, Math.min(maxAllowed, state.boostLevel + delta));
  return {
    ...state,
    boostLevel: nextBoost,
  };
}

export function selectTarget(state: BattleState, targetId: string): BattleState {
  const target = state.combatants.find((c) => c.id === targetId && c.alive);
  if (!target) return state;
  return {
    ...state,
    selectedTargetId: target.id,
  };
}

function resolveTargets(
  combatants: CombatantState[],
  actor: CombatantState,
  skill: SkillDefinition,
  selectedTargetId: string
): CombatantState[] {
  if (skill.targetType === 'self') {
    return [actor];
  }
  if (skill.targetType === 'all_allies') {
    return combatants.filter((c) => c.alive && c.side === actor.side);
  }
  if (skill.targetType === 'all_enemies') {
    return combatants.filter((c) => c.alive && c.side !== actor.side);
  }
  const exact = combatants.find(
    (c) => c.id === selectedTargetId && c.alive && c.side !== actor.side
  );
  if (exact) return [exact];
  const fallback = combatants.find((c) => c.alive && c.side !== actor.side);
  return fallback ? [fallback] : [];
}

export interface ExecuteSkillOptions {
  rng?: () => number;
  parried?: boolean;
}

export function executeSkillAction(
  state: BattleState,
  skillId: string,
  targetId: string,
  options: ExecuteSkillOptions = {}
): SkillExecutionResult {
  const rng = options.rng ?? Math.random;
  const parried = Boolean(options.parried);

  const combatants = state.combatants.map((c) => ({
    ...c,
    weaknesses: [...c.weaknesses],
  }));

  const actor = combatants.find((c) => c.id === state.activeCombatantId)!;
  const skill = actor.skills.find((s) => s.id === skillId) ?? actor.skills[0];

  const boostUsed = actor.side === 'hero' ? Math.min(state.boostLevel, actor.bp, 3) : 0;
  actor.bp = Math.max(0, actor.bp - boostUsed);
  actor.sp = Math.max(0, actor.sp - skill.spCost);

  // Basic attacks (spCost === 0) recover SP
  if (skill.spCost === 0) {
    actor.sp = Math.min(actor.maxSp, actor.sp + 15);
  }

  const targets = resolveTargets(combatants, actor, skill, targetId);
  const damageEvents: DamageEvent[] = [];
  let nextLogId = state.nextLogId;
  const newLogs: BattleLogEntry[] = [...state.logs];
  let triggeredBreak = false;
  let totalHeroDmg = 0;
  let breaksAdded = 0;

  const boostMultiplier = 1 + boostUsed * 0.55;
  const effectiveHits =
    skill.powerMultiplier > 0 && skill.targetType !== 'all_allies' && skill.targetType !== 'self'
      ? skill.hits + (boostUsed >= 2 ? 1 : 0)
      : skill.hits;

  const atkFactor = actor.atkBuffTurns > 0 ? 1.3 : 1.0;

  for (const target of targets) {
    // Healing / Buff Skills
    if (skill.healRatio && skill.healRatio > 0 && target.side === actor.side) {
      const healAmount = Math.round(target.maxHp * skill.healRatio * boostMultiplier);
      target.hp = Math.min(target.maxHp, target.hp + healAmount);
      damageEvents.push({
        id: nextLogId++,
        targetId: target.id,
        amount: healAmount,
        isHeal: true,
        isWeak: false,
        isCrit: false,
        isBreak: false,
        isParried: false,
      });
    }

    if (skill.grantsGuard && target.id === actor.id) {
      actor.guarding = true;
    }

    if (skill.grantsAtkUp && skill.grantsAtkUp > 0 && target.side === actor.side) {
      target.atkBuffTurns = Math.max(target.atkBuffTurns, skill.grantsAtkUp);
    }

    // Offensive Damage
    if (skill.powerMultiplier > 0 && target.side !== actor.side) {
      const isWeak = target.weaknesses.includes(skill.element);
      const alreadyBroken = target.broken;
      let brokeThisTarget = false;

      // Shield Break check
      if (!target.broken && skill.shieldBreak > 0 && (isWeak || skill.isUltimate)) {
        const strip = (skill.shieldBreak + (boostUsed > 0 ? 1 : 0)) * effectiveHits;
        const appliedStrip = isWeak ? strip : Math.max(1, Math.floor(strip / 2));
        target.shield = Math.max(0, target.shield - appliedStrip);
        if (target.shield === 0) {
          target.broken = true;
          target.stunnedTurns = 1;
          target.actionGauge += 1000 / Math.max(40, target.spd);
          brokeThisTarget = true;
          triggeredBreak = true;
          breaksAdded += 1;
        }
      }

      const variance = 0.94 + rng() * 0.12;
      const isCrit = rng() < actor.critRate + boostUsed * 0.06;
      const critMod = isCrit ? 1.35 : 1.0;
      const weakMod = isWeak ? 1.3 : 1.0;
      const breakMod = target.broken || alreadyBroken ? 1.5 : 1.0;
      const guardMod = target.guarding ? 0.5 : 1.0;
      const parryMod = parried ? 0.15 : 1.0;

      const rawBase = Math.max(25, actor.atk * atkFactor * 1.45 - target.def * 0.55);
      const rawTotal =
        rawBase *
        skill.powerMultiplier *
        boostMultiplier *
        critMod *
        weakMod *
        breakMod *
        guardMod *
        parryMod *
        variance;

      const finalDamage = Math.max(1, Math.round(rawTotal));
      target.hp = Math.max(0, target.hp - finalDamage);

      // Life siphon for skills that deal damage AND heal caster
      if (skill.healRatio && skill.healRatio > 0 && target.side !== actor.side) {
        const siphonAmt = Math.round(finalDamage * skill.healRatio * 2.5);
        actor.hp = Math.min(actor.maxHp, actor.hp + siphonAmt);
        damageEvents.push({
          id: nextLogId++,
          targetId: actor.id,
          amount: siphonAmt,
          isHeal: true,
          isWeak: false,
          isCrit: false,
          isBreak: false,
          isParried: false,
        });
      }

      if (actor.side === 'hero') {
        totalHeroDmg += finalDamage;
      }

      if (target.hp === 0) {
        target.alive = false;
      }

      damageEvents.push({
        id: nextLogId++,
        targetId: target.id,
        amount: finalDamage,
        isHeal: false,
        isWeak,
        isCrit,
        isBreak: brokeThisTarget,
        isParried: parried,
      });

      if (brokeThisTarget) {
        newLogs.push({
          id: nextLogId++,
          text: `BREAK! เกราะของ ${target.name} แตกสลาย! (${target.name} มึนงง 1 เทิร์น)`,
          tone: 'break',
        });
      }
    }
  }

  // Summary log
  const boostText = boostUsed > 0 ? ` [Boost x${boostUsed + 1}]` : '';
  const parryText = parried ? ' (ถูก Parry!)' : '';
  newLogs.push({
    id: nextLogId++,
    text: `${actor.name} ใช้ ${skill.nameTh}${boostText}${parryText}`,
    tone: actor.side === 'hero' ? 'hero' : 'boss',
  });

  // Check victory / defeat
  const heroesAlive = combatants.some((c) => c.side === 'hero' && c.alive);
  const bossesAlive = combatants.some((c) => c.side === 'boss' && c.alive);

  let status: BattleState['status'] = 'active';
  if (!bossesAlive) {
    status = 'victory';
    newLogs.push({
      id: nextLogId++,
      text: 'ชัยชนะ! เหล่าผู้พิทักษ์แห่งรุ่งอรุณกำราบศัตรูได้สำเร็จ',
      tone: 'system',
    });
  } else if (!heroesAlive) {
    status = 'defeat';
    newLogs.push({
      id: nextLogId++,
      text: 'พ่ายแพ้... แสงแห่งคณะเดินทางดับลงกลางลานวิหาร',
      tone: 'system',
    });
  }

  // Advance actor turn gauge & end-of-turn timers
  if (actor.atkBuffTurns > 0 && !skill.grantsAtkUp) {
    actor.atkBuffTurns -= 1;
  }
  actor.actionGauge += 1000 / Math.max(40, actor.spd);

  // Find next alive combatant (skip stunned/broken turns cleanly!)
  let nextActiveId = actor.id;
  if (status === 'active') {
    for (let guard = 0; guard < 12; guard++) {
      const alive = combatants.filter((c) => c.alive);
      alive.sort((a, b) => a.actionGauge - b.actionGauge);
      const candidate = alive[0];
      const minG = candidate.actionGauge;
      for (const c of alive) {
        c.actionGauge -= minG;
      }

      if (candidate.stunnedTurns > 0) {
        candidate.stunnedTurns -= 1;
        candidate.broken = false;
        candidate.shield = candidate.maxShield;
        candidate.actionGauge += 1000 / Math.max(40, candidate.spd);
        newLogs.push({
          id: nextLogId++,
          text: `${candidate.name} ฟื้นจากสถานะ BREAK และกู้คืน Shield (${candidate.maxShield})`,
          tone: 'system',
        });
        continue;
      }

      // Grant +1 BP at start of hero turn (and clear guarding)
      candidate.guarding = false;
      if (candidate.side === 'hero' && boostUsed === 0) {
        // Every hero recovers +1 BP at the start of their new turn unless they just boosted
        candidate.bp = Math.min(5, candidate.bp + 1);
      } else if (candidate.side === 'hero' && candidate.id !== actor.id) {
        candidate.bp = Math.min(5, candidate.bp + 1);
      }

      nextActiveId = candidate.id;
      break;
    }
  }

  const nextActor = combatants.find((c) => c.id === nextActiveId) ?? actor;
  const firstEnemyForNext = combatants.find((c) => c.alive && c.side !== nextActor.side);

  return {
    nextState: {
      status,
      combatants,
      activeCombatantId: nextActiveId,
      selectedSkillId: nextActor.skills[0].id,
      selectedTargetId: firstEnemyForNext ? firstEnemyForNext.id : nextActor.id,
      boostLevel: 0,
      stats: {
        turnsElapsed: state.stats.turnsElapsed + 1,
        totalDamageDealt: state.stats.totalDamageDealt + totalHeroDmg,
        breaksTriggered: state.stats.breaksTriggered + breaksAdded,
        parriesLanded: state.stats.parriesLanded + (parried ? 1 : 0),
      },
      logs: newLogs.slice(-14),
      nextLogId,
    },
    damageEvents,
    triggeredBreak,
    skillUsed: skill,
    actor,
    affectedTargets: targets,
    usedBoost: boostUsed,
  };
}

/**
 * Deterministic Boss AI: picks an affordable skill (prefers Ultimate when SP allows,
 * or targets weakest hero).
 */
export function chooseBossAction(
  state: BattleState,
  rng: () => number = Math.random
): { skillId: string; targetId: string } {
  const actor = getActiveCombatant(state);
  const aliveHeroes = state.combatants.filter((c) => c.alive && c.side !== actor.side);
  const target =
    aliveHeroes.length > 0
      ? aliveHeroes[Math.floor(rng() * aliveHeroes.length)]
      : actor;

  const affordable = actor.skills.filter((s) => actor.sp >= s.spCost);
  const ult = affordable.find((s) => s.isUltimate);
  if (ult && rng() < 0.45) {
    return { skillId: ult.id, targetId: target.id };
  }

  const nonBasic = affordable.filter((s) => s.spCost > 0);
  if (nonBasic.length > 0 && rng() < 0.7) {
    const picked = nonBasic[Math.floor(rng() * nonBasic.length)];
    return { skillId: picked.id, targetId: target.id };
  }

  return { skillId: actor.skills[0].id, targetId: target.id };
}

export function getAllAvailableRosterIds(): string[] {
  return CHARACTERS.map((c) => c.id);
}
