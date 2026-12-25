import type { BudgetRow, BuildState, Efficiency, SpiritSources } from './types';

export function maxSpirit(s: SpiritSources): number {
  const base = s.campaign + s.armour + s.amulet + s.sceptre + s.other;
  return Math.max(0, Math.floor(base * (1 + s.inc / 100) + 0.5));
}

export type Reservation = {
  base: number;
  effective: number;
  inc: number;
  mult: number;
};

export function reserve(base: number, isCompanion: boolean, eff: Efficiency): Reservation {
  const incAll = eff.idols * 2;
  const inc = isCompanion
    ? incAll + eff.companionInc + (eff.easyGoing ? 25 : 0)
    : incAll + eff.nonCompanionInc;
  let mult = 1 + inc / 100;
  if (eff.trustedKinship) mult *= isCompanion ? 1.3 : 0.8;
  return { base, effective: base / mult, inc, mult };
}

export function rowIsCompanion(row: BudgetRow): boolean {
  return row.kind === 'beast' || row.cat === 'companion';
}

export function rowCountsForLimit(row: BudgetRow): boolean {
  if (!row.enabled || !rowIsCompanion(row)) return false;
  return !(row.kind === 'skill' && row.slug === 'Wild_Protector');
}

export function rowReservation(row: BudgetRow, max: number, eff: Efficiency): Reservation {
  const base = row.kind === 'beast' ? (max * row.pct) / 100 : row.baseCost;
  return reserve(base, rowIsCompanion(row), eff);
}

export type Totals = {
  max: number;
  reserved: number;
  remaining: number;
  perRow: Map<string, Reservation>;
};

export function totals(state: BuildState): Totals {
  const max = maxSpirit(state.sources);
  const perRow = new Map<string, Reservation>();
  let reserved = 0;
  for (const row of state.rows) {
    const res = rowReservation(row, max, state.efficiency);
    perRow.set(row.uid, res);
    if (row.enabled) reserved += res.effective;
  }
  return { max, reserved, remaining: max - reserved, perRow };
}

export type LimitInfo = {
  limit: number;
  count: number;
  overLimit: boolean;
  duplicates: string[];
  distinctTypesOnly: boolean;
};

export function companionLimit(state: BuildState): LimitInfo {
  const { trustedKinship } = state.efficiency;
  const distinctTypesOnly = state.sylvan || trustedKinship || state.yriel;
  const limit = state.sylvan ? Infinity : distinctTypesOnly ? 2 : 1;
  const counting = state.rows.filter(rowCountsForLimit);
  const seen = new Map<string, string>();
  const duplicates: string[] = [];
  for (const row of counting) {
    if (seen.has(row.slug)) {
      if (!duplicates.includes(row.name)) duplicates.push(row.name);
    } else {
      seen.set(row.slug, row.name);
    }
  }
  return {
    limit,
    count: counting.length,
    overLimit: counting.length > limit,
    duplicates: distinctTypesOnly ? duplicates : [],
    distinctTypesOnly,
  };
}

export function fmtSpirit(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

let seq = 0;
export function uid(): string {
  seq += 1;
  return `r${Date.now().toString(36)}${seq.toString(36)}`;
}
