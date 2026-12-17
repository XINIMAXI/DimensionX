export type ElementType =
  | 'solar'
  | 'nature'
  | 'frost'
  | 'chronos'
  | 'void'
  | 'slash'
  | 'pierce';

export type SkillTargetType = 'single_enemy' | 'all_enemies' | 'self' | 'all_allies';

export type VfxStyle =
  | 'solar_slash'
  | 'solar_aegis'
  | 'solar_pillar'
  | 'nature_lash'
  | 'nature_bloom'
  | 'nature_wrath'
  | 'frost_thrust'
  | 'frost_aegis'
  | 'frost_zero'
  | 'chronos_slash'
  | 'chronos_gear'
  | 'chronos_cataclysm'
  | 'void_cleave'
  | 'void_dominion'
  | 'void_eclipse';

export interface SkillDefinition {
  id: string;
  name: string;
  nameTh: string;
  element: ElementType;
  targetType: SkillTargetType;
  spCost: number;
  powerMultiplier: number; // e.g., 1.0 basic, 1.8 signature, 3.0 ultimate
  hits: number;
  shieldBreak: number; // shield points stripped per hit if weak (or innate break)
  healRatio?: number; // fraction of maxHp or caster atk healed
  grantsGuard?: boolean;
  grantsAtkUp?: number; // turns
  isUltimate?: boolean;
  vfxStyle: VfxStyle;
  primaryColor: string;
  secondaryColor: string;
  descriptionTh: string;
}

export interface SpriteCropRegion {
  sourceUrl: string;
  // Normalized [0..1] bounding box in the source image
  spriteBox: { x0: number; y0: number; x1: number; y1: number };
  portraitBox: { x0: number; y0: number; x1: number; y1: number };
  facingRight: boolean; // default facing of raw pixel sprite
}

export interface CharacterDefinition {
  id: string;
  name: string;
  title: string;
  titleTh: string;
  roleTh: string;
  faction: string;
  weaponName: string;
  element: ElementType;
  accentHex: string;
  glowHex: string;
  defaultSide: 'hero' | 'boss';
  maxHp: number;
  maxSp: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number; // 0..1
  maxShield: number;
  weaknesses: ElementType[];
  loreTh: string;
  quoteTh: string;
  crop: SpriteCropRegion;
  skills: SkillDefinition[];
}

export interface CombatantState {
  id: string;
  defId: string;
  name: string;
  title: string;
  side: 'hero' | 'boss';
  element: ElementType;
  accentHex: string;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  bp: number; // 0..5 boost points
  atk: number;
  def: number;
  spd: number;
  critRate: number;
  shield: number;
  maxShield: number;
  weaknesses: ElementType[];
  broken: boolean;
  stunnedTurns: number;
  guarding: boolean;
  atkBuffTurns: number;
  actionGauge: number; // used for turn queue ordering
  alive: boolean;
  skills: SkillDefinition[];
}

export interface BattleLogEntry {
  id: number;
  text: string;
  tone: 'hero' | 'boss' | 'break' | 'heal' | 'system';
}

export interface DamageEvent {
  id: number;
  targetId: string;
  amount: number;
  isHeal: boolean;
  isWeak: boolean;
  isCrit: boolean;
  isBreak: boolean;
  isParried: boolean;
  label?: string;
}

export interface BattleStats {
  turnsElapsed: number;
  totalDamageDealt: number;
  breaksTriggered: number;
  parriesLanded: number;
}

export interface BattleState {
  status: 'active' | 'victory' | 'defeat';
  combatants: CombatantState[];
  activeCombatantId: string;
  selectedSkillId: string;
  selectedTargetId: string;
  boostLevel: number; // 0..3
  stats: BattleStats;
  logs: BattleLogEntry[];
  nextLogId: number;
}
