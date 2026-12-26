export type MoveTier = 'very_slow' | 'slow' | 'medium' | 'fast' | 'very_fast';

export type TameStatus = 'yes' | 'summoned' | 'non_beast' | 'boss' | 'unverified';

export type Beast = {
  slug: string;
  name: string;
  dmg: number;
  life: number;
  pct: number;
  move: MoveTier;
  tame: TameStatus;
};

export type SkillCat = 'companion' | 'herald' | 'meta' | 'minion' | 'buff';

export type SpawnZone = {
  area: string;
  act?: number | null;
  level: number | null;
  floor?: number;
  boss?: boolean;
};

export type BeastSpawn = {
  campaign?: SpawnZone[];
  maps?: SpawnZone[];
  genericMaps?: boolean;
};

export type SpiritSkill = {
  slug: string;
  name: string;
  cost: number | null;
  cat: SkillCat;
  icon: string | null;
  note: string | null;
};

export type BeastRow = {
  uid: string;
  kind: 'beast';
  slug: string;
  name: string;
  pct: number;
  enabled: boolean;
};

export type SkillRow = {
  uid: string;
  kind: 'skill';
  slug: string;
  name: string;
  cat: SkillCat;
  icon: string | null;
  baseCost: number;
  needsCost: boolean;
  enabled: boolean;
};

export type BudgetRow = BeastRow | SkillRow;

export type Efficiency = {
  idols: number;
  easyGoing: boolean;
  trustedKinship: boolean;
  companionInc: number;
  nonCompanionInc: number;
};

export type SpiritSources = {
  campaign: number;
  armour: number;
  amulet: number;
  sceptre: number;
  other: number;
  inc: number;
};

export type GearItem = {
  slot: string;
  name: string;
  base: string;
  rarity: string;
  spirit: number | null;
  runes: string[];
  corrupted: boolean;
  mods: string[];
};

export type BuildState = {
  sources: SpiritSources;
  efficiency: Efficiency;
  yriel: boolean;
  sylvan: boolean;
  rows: BudgetRow[];
  equipment: GearItem[];
};
