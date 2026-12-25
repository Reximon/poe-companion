import type { BuildState, BudgetRow, GearItem, SkillCat } from './types';
import { uid } from './spirit';

const KEY = 'spirit-zoo-build-v1';

export function defaultState(): BuildState {
  return {
    sources: { campaign: 100, armour: 0, amulet: 0, sceptre: 0, other: 0, inc: 0 },
    efficiency: { idols: 0, easyGoing: false, trustedKinship: false, companionInc: 0, nonCompanionInc: 0 },
    yriel: false,
    sylvan: false,
    rows: [],
    equipment: [],
  };
}

export function exampleState(): BuildState {
  const first = uid();
  const rows: BudgetRow[] = [
    { uid: first, kind: 'beast', slug: 'Mighty_Silverfist', name: 'Mighty Silverfist', pct: 47.4, enabled: true },
    { uid: uid(), kind: 'beast', slug: 'Venomous_Crab_Matriarch', name: 'Venomous Crab Matriarch', pct: 27.6, enabled: true },
    { uid: uid(), kind: 'beast', slug: 'Bramble_Rhoa', name: 'Bramble Rhoa', pct: 34.2, enabled: true },
  ];
  return {
    sources: { campaign: 100, armour: 0, amulet: 0, sceptre: 0, other: 60, inc: 0 },
    efficiency: { idols: 3, easyGoing: true, trustedKinship: false, companionInc: 0, nonCompanionInc: 0 },
    yriel: false,
    sylvan: true,
    rows,
    equipment: [],
  };
}

const CATS: SkillCat[] = ['companion', 'herald', 'meta', 'minion', 'buff'];

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
}

function numSigned(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function bool(v: unknown): boolean {
  return v === true;
}

function sanitizeRow(raw: unknown): BudgetRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const base = { uid: typeof r.uid === 'string' ? r.uid : uid(), slug: String(r.slug ?? ''), name: String(r.name ?? ''), enabled: r.enabled !== false };
  if (!base.slug || !base.name) return null;
  if (r.kind === 'beast') {
    return { ...base, kind: 'beast', pct: num(r.pct, 0) };
  }
  if (r.kind === 'skill') {
    return {
      ...base,
      kind: 'skill',
      cat: CATS.includes(r.cat as SkillCat) ? (r.cat as SkillCat) : 'buff',
      icon: typeof r.icon === 'string' ? r.icon : null,
      baseCost: num(r.baseCost, 0),
      needsCost: bool(r.needsCost),
    };
  }
  return null;
}

const GEAR_RARITIES = ['NORMAL', 'MAGIC', 'RARE', 'UNIQUE', 'RELIC'];

function sanitizeGear(raw: unknown): GearItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  const slot = typeof g.slot === 'string' ? g.slot : '';
  const name = typeof g.name === 'string' ? g.name : '';
  if (!slot || !name) return null;
  const rarity = typeof g.rarity === 'string' ? g.rarity.toUpperCase() : '';
  const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return {
    slot,
    name,
    base: typeof g.base === 'string' ? g.base : '',
    rarity: GEAR_RARITIES.includes(rarity) ? rarity : 'NORMAL',
    spirit: typeof g.spirit === 'number' && Number.isFinite(g.spirit) ? g.spirit : null,
    runes: strList(g.runes),
    corrupted: bool(g.corrupted),
    mods: strList(g.mods),
  };
}

export function loadState(): BuildState {
  const def = defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return def;
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return def;
    const src = (data.sources ?? {}) as Record<string, unknown>;
    const eff = (data.efficiency ?? {}) as Record<string, unknown>;
    const rows = Array.isArray(data.rows) ? data.rows.map(sanitizeRow).filter((r): r is BudgetRow => r !== null) : [];
    const equipment = Array.isArray(data.equipment) ? data.equipment.map(sanitizeGear).filter((g): g is GearItem => g !== null) : [];
    if (!Array.isArray(data.rows)) return def;
    return {
      sources: {
        campaign: num(src.campaign, def.sources.campaign),
        armour: num(src.armour, 0),
        amulet: num(src.amulet, 0),
        sceptre: num(src.sceptre, 0),
        other: num(src.other, 0),
        inc: numSigned(src.inc, 0, -100, 1000),
      },
      efficiency: {
        idols: num(eff.idols, 0),
        easyGoing: bool(eff.easyGoing),
        trustedKinship: bool(eff.trustedKinship),
        companionInc: numSigned(eff.companionInc, 0, -100, 300),
        nonCompanionInc: numSigned(eff.nonCompanionInc, 0, -100, 300),
      },
      yriel: bool(data.yriel),
      sylvan: bool(data.sylvan),
      rows,
      equipment,
    };
  } catch {
    return def;
  }
}

export function saveState(state: BuildState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // almacenamiento no disponible (modo privado, cuota): seguimos sin persistir
  }
}
