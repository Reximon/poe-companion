export type Beast = {
  slug: string;
  name: string;
  dmg: number;
  life: number;
  pct: number;
};

export type SkillCat = 'companion' | 'herald' | 'meta' | 'minion' | 'buff';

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

export type BuildState = {
  sources: SpiritSources;
  efficiency: Efficiency;
  yriel: boolean;
  sylvan: boolean;
  rows: BudgetRow[];
};
