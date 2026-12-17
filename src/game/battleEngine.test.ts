import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustBoostLevel,
  chooseBossAction,
  createInitialBattleState,
  executeSkillAction,
  getActiveCombatant,
  getUpcomingTurnQueue,
  setSelectedSkill,
} from './battleEngine';

test('initializes 3 heroes vs 2 bosses with valid active actor and turn queue', () => {
  const state = createInitialBattleState();
  assert.equal(state.status, 'active');
  assert.equal(state.combatants.length, 5);

  const active = getActiveCombatant(state);
  assert.ok(active.alive);

  const queue = getUpcomingTurnQueue(state, 5);
  assert.equal(queue.length, 5);
  assert.equal(queue[0].id, active.id);
});

test('weakness attacks strip Shield and trigger BREAK at zero', () => {
  let state = createInitialBattleState(['aurelius'], ['malakor']);
  // Ensure Aurelius is active
  const aurelius = state.combatants.find((c) => c.defId === 'aurelius')!;
  const malakor = state.combatants.find((c) => c.defId === 'malakor')!;
  state = {
    ...state,
    activeCombatantId: aurelius.id,
    selectedTargetId: malakor.id,
  };
  // Set Malakor shield to 2 so a 2-hit solar skill breaks it
  malakor.shield = 2;

  const res = executeSkillAction(state, 'aurelius_burst', malakor.id, { rng: () => 0.5 });
  const updatedMalakor = res.nextState.combatants.find((c) => c.id === malakor.id)!;

  assert.equal(res.triggeredBreak, true);
  assert.equal(updatedMalakor.shield, 0);
  assert.equal(updatedMalakor.broken, true);
  assert.equal(res.nextState.stats.breaksTriggered, 1);
});

test('BP Boost increases damage and consumes BP', () => {
  let state = createInitialBattleState(['aurelius'], ['malakor']);
  const aurelius = state.combatants.find((c) => c.defId === 'aurelius')!;
  const malakor = state.combatants.find((c) => c.defId === 'malakor')!;
  aurelius.bp = 3;
  state = {
    ...state,
    activeCombatantId: aurelius.id,
    selectedTargetId: malakor.id,
  };

  const unboosted = executeSkillAction(state, 'aurelius_cleave', malakor.id, { rng: () => 0.5 });
  const boostedState = adjustBoostLevel(state, 2);
  assert.equal(boostedState.boostLevel, 2);

  const boosted = executeSkillAction(boostedState, 'aurelius_cleave', malakor.id, {
    rng: () => 0.5,
  });

  assert.ok(boosted.damageEvents[0].amount > unboosted.damageEvents[0].amount);
  const afterAurelius = boosted.nextState.combatants.find((c) => c.id === aurelius.id)!;
  assert.equal(afterAurelius.bp, 1); // 3 - 2 = 1
});

test('healing skill restores party HP without exceeding maxHp', () => {
  let state = createInitialBattleState(['aurelius', 'sylphie'], ['vaelen']);
  const sylphie = state.combatants.find((c) => c.defId === 'sylphie')!;
  const aurelius = state.combatants.find((c) => c.defId === 'aurelius')!;
  aurelius.hp = 500;
  sylphie.hp = sylphie.maxHp;

  state = {
    ...state,
    activeCombatantId: sylphie.id,
  };

  const res = executeSkillAction(state, 'sylphie_bloom', aurelius.id, { rng: () => 0.5 });
  const healedAurelius = res.nextState.combatants.find((c) => c.id === aurelius.id)!;
  const healedSylphie = res.nextState.combatants.find((c) => c.id === sylphie.id)!;

  assert.ok(healedAurelius.hp > 500);
  assert.equal(healedSylphie.hp, healedSylphie.maxHp);
});

test('victory triggers when all bosses reach 0 HP and parried attacks deal heavily reduced damage', () => {
  let state = createInitialBattleState(['aurelius'], ['vaelen']);
  const aurelius = state.combatants.find((c) => c.defId === 'aurelius')!;
  const vaelen = state.combatants.find((c) => c.defId === 'vaelen')!;

  // Test boss attack with vs without parry
  state = {
    ...state,
    activeCombatantId: vaelen.id,
    selectedTargetId: aurelius.id,
  };
  const bossAction = chooseBossAction(state, () => 0.9);
  const normalHit = executeSkillAction(state, bossAction.skillId, aurelius.id, {
    rng: () => 0.5,
    parried: false,
  });
  const parriedHit = executeSkillAction(state, bossAction.skillId, aurelius.id, {
    rng: () => 0.5,
    parried: true,
  });
  assert.ok(parriedHit.damageEvents[0].amount < normalHit.damageEvents[0].amount);
  assert.equal(parriedHit.nextState.stats.parriesLanded, 1);

  // Test victory
  vaelen.hp = 10;
  state = {
    ...state,
    activeCombatantId: aurelius.id,
    selectedTargetId: vaelen.id,
  };
  const winRes = executeSkillAction(state, 'aurelius_cleave', vaelen.id, { rng: () => 0.5 });
  assert.equal(winRes.nextState.status, 'victory');
});

test('setSelectedSkill prevents selecting a skill when SP is insufficient', () => {
  let state = createInitialBattleState(['aurelius'], ['vaelen']);
  const aurelius = state.combatants.find((c) => c.defId === 'aurelius')!;
  aurelius.sp = 5;
  state = {
    ...state,
    activeCombatantId: aurelius.id,
    selectedSkillId: 'aurelius_cleave',
  };
  const unchanged = setSelectedSkill(state, 'aurelius_ult');
  assert.equal(unchanged.selectedSkillId, 'aurelius_cleave');
});
