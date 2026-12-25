import type { Beast } from './types';

export type ModGroup = 'aura' | 'offense' | 'defense';

export type ModDef = {
  id: string;
  name: string;
  group: ModGroup;
  weight: number;
  desc: string;
};

export const MAX_BEAST_MODS = 4;

export const MOD_GROUP_LABEL: Record<ModGroup, string> = {
  aura: 'Auras',
  offense: 'Ofensivos',
  defense: 'Defensivos',
};

export const BEAST_MODS: ModDef[] = [
  { id: 'haste-aura', name: 'Haste Aura', group: 'aura', weight: 5, desc: 'Aura de velocidad. Prioridad nº 1 de la guía.' },
  { id: 'phys-aura', name: 'Physical Damage Aura', group: 'aura', weight: 4.5, desc: 'Aura de daño físico extra para ti y tus aliados.' },
  { id: 'es-aura', name: 'Energy Shield Aura', group: 'aura', weight: 4, desc: 'Aura de escudo de energía.' },
  { id: 'heals-allies', name: 'Heals Allies', group: 'aura', weight: 3.5, desc: 'Heals Allies and Suppresses Foe Recovery: cura a los aliados y suprime la recuperación de los enemigos.' },
  { id: 'hinder-aura', name: 'Hinder Aura', group: 'aura', weight: 3, desc: 'Aura que ralentiza (Hinder) a los enemigos cercanos.' },
  { id: 'ele-res-aura', name: 'Elemental Resistance Aura', group: 'aura', weight: 2.5, desc: 'Aura de resistencia elemental para ti y tus aliados.' },
  { id: 'blinding-aura', name: 'Blinding Aura', group: 'aura', weight: 2, desc: 'Aura que ciega a los enemigos cercanos.' },
  { id: 'temporal-bubble', name: 'Temporal Bubble', group: 'aura', weight: 1.5, desc: 'Burbuja temporal: ralentiza proyectiles y acciones enemigas.' },
  { id: 'no-recovery', name: 'Prevents Recovery Above 50%', group: 'aura', weight: 1, desc: 'Los enemigos cerca de la bestia no pueden recuperar vida por encima del 50%.' },
  { id: 'always-shock', name: 'Always Shocks', group: 'offense', weight: 4, desc: 'Los golpes aplican siempre Shock.' },
  { id: 'breaks-armour', name: 'Breaks Armour', group: 'offense', weight: 3.5, desc: 'Rompe la armadura de los enemigos: más daño físico para todo el equipo.' },
  { id: 'extra-lightning', name: 'Extra Lightning Damage', group: 'offense', weight: 3, desc: 'Parte del daño físico se añade como daño de rayo extra.' },
  { id: 'extra-chaos', name: 'Extra Chaos Damage', group: 'offense', weight: 3, desc: 'Parte del daño físico se añade como daño de caos extra.' },
  { id: 'extra-fire', name: 'Extra Fire Damage', group: 'offense', weight: 2.5, desc: 'Parte del daño físico se añade como daño de fuego extra.' },
  { id: 'extra-cold', name: 'Extra Cold Damage', group: 'offense', weight: 2.5, desc: 'Parte del daño físico se añade como daño de frío extra.' },
  { id: 'extra-crits', name: 'Extra Crits', group: 'offense', weight: 2.5, desc: 'Probabilidad de crítico muy aumentada.' },
  { id: 'stuns', name: 'Stuns', group: 'offense', weight: 2.5, desc: 'Acumulación de aturdimiento aumentada.' },
  { id: 'always-bleed', name: 'Always Bleeds', group: 'offense', weight: 2, desc: 'Los golpes físicos aplican siempre sangrado.' },
  { id: 'always-poison', name: 'Always Poisons', group: 'offense', weight: 2, desc: 'Los golpes aplican siempre veneno.' },
  { id: 'always-ignite', name: 'All Damage Ignites', group: 'offense', weight: 2, desc: 'Todo el daño puede prender (ignite) con más facilidad.' },
  { id: 'extra-proj', name: 'Additional Projectiles', group: 'offense', weight: 2, desc: '+4 proyectiles adicionales.' },
  { id: 'always-chill', name: 'All Damage Chills', group: 'offense', weight: 1.5, desc: 'Todo el daño aplica enfriamiento (Chill).' },
  { id: 'always-impale', name: 'All Damage Impales', group: 'offense', weight: 1.5, desc: 'Todo el daño empala.' },
  { id: 'inc-aoe', name: 'Increased Area of Effect', group: 'offense', weight: 1.5, desc: 'Área de efecto muy aumentada en sus habilidades.' },
  { id: 'trail-fire', name: 'Trail of Fire', group: 'offense', weight: 1, desc: 'Deja un rastro de fuego al moverse.' },
  { id: 'trail-ice', name: 'Trail of Ice', group: 'offense', weight: 1, desc: 'Deja un rastro de hielo al moverse.' },
  { id: 'trail-lightning', name: 'Trail of Lightning', group: 'offense', weight: 1, desc: 'Deja un rastro de rayos al moverse.' },
  { id: 'empowered', name: 'Empowered', group: 'defense', weight: 2.5, desc: '50% increased Life y 25% increased Damage.' },
  { id: 'inc-life', name: 'Increased Life', group: 'defense', weight: 2, desc: '50% increased maximum Life.' },
  { id: 'extra-es', name: 'Extra Energy Shield', group: 'defense', weight: 2, desc: 'Parte de la vida como escudo de energía extra.' },
  { id: 'regen-life', name: 'Regenerates Life', group: 'defense', weight: 1.5, desc: 'Regenera vida por segundo.' },
  { id: 'armoured', name: 'Armoured', group: 'defense', weight: 1.5, desc: 'Armadura aumentada.' },
  { id: 'evasive', name: 'Evasive', group: 'defense', weight: 1.5, desc: 'Evasión aumentada.' },
  { id: 'cannot-stun', name: 'Cannot be Stunned', group: 'defense', weight: 1.5, desc: 'No puede ser aturdida.' },
  { id: 'slow-resistant', name: 'Slow Resistant', group: 'defense', weight: 1.5, desc: 'Resistente a ralentizaciones.' },
  { id: 'crit-resistant', name: 'Crit Resistant', group: 'defense', weight: 1, desc: 'Resistente a golpes críticos.' },
  { id: 'fire-resistant', name: 'Fire Resistant', group: 'defense', weight: 1, desc: 'Resistencia al fuego aumentada.' },
  { id: 'cold-resistant', name: 'Cold Resistant', group: 'defense', weight: 1, desc: 'Resistencia al frío aumentada.' },
  { id: 'lightning-resistant', name: 'Lightning Resistant', group: 'defense', weight: 1, desc: 'Resistencia al rayo aumentada.' },
  { id: 'chaos-resistant', name: 'Chaos Resistant', group: 'defense', weight: 1, desc: 'Resistencia al caos aumentada.' },
];

export const MOD_BY_ID: ReadonlyMap<string, ModDef> = new Map(BEAST_MODS.map((m) => [m.id, m]));

export function statsRatio(b: Beast): number {
  return (b.dmg + b.life) / b.pct;
}

export const MEDIAN_RATIO = 8.2;

type Tier = { min: number; score: number; label: string };

const STATS_TIERS: Tier[] = [
  { min: 12, score: 5, label: 'Excelente' },
  { min: 10, score: 4, label: 'Muy buena' },
  { min: 8.2, score: 3, label: 'Buena' },
  { min: 5, score: 2, label: 'Normal' },
  { min: 2.5, score: 1, label: 'Floja' },
  { min: 0, score: 0, label: 'Muy floja' },
];

export type StatsVerdict = { ratio: number; score: number; label: string };

export function statsVerdict(b: Beast): StatsVerdict {
  const ratio = statsRatio(b);
  const tier = STATS_TIERS.find((t) => ratio >= t.min) ?? STATS_TIERS[STATS_TIERS.length - 1];
  return { ratio, score: tier.score, label: tier.label };
}

export type ModsVerdict = { total: number; score: number | null; label: string; count: number };

export function modsVerdict(ids: string[]): ModsVerdict {
  if (ids.length === 0) return { total: 0, score: null, label: 'Sin evaluar', count: 0 };
  const total = ids.reduce((acc, id) => acc + (MOD_BY_ID.get(id)?.weight ?? 0), 0);
  const label =
    total >= 13 ? 'Mods top' : total >= 9.5 ? 'Muy buenos mods' : total >= 6.5 ? 'Buenos mods' : total >= 3.5 ? 'Mods aceptables' : 'Mods flojos';
  const score = total >= 13 ? 5 : total >= 9.5 ? 4 : total >= 6.5 ? 3 : total >= 3.5 ? 2 : 1;
  return { total, score, label, count: ids.length };
}

export type OverallVerdict = {
  score: number;
  max: number;
  label: string;
  complete: boolean;
  hint: string;
};

export function overallVerdict(b: Beast, modIds: string[]): OverallVerdict {
  const s = statsVerdict(b);
  const m = modsVerdict(modIds);
  if (m.score === null) {
    return {
      score: s.score,
      max: 5,
      label: s.label,
      complete: false,
      hint: `Sin mods marcados: veredicto solo por stats (${s.score}/5). Marca hasta ${MAX_BEAST_MODS} mods para completarlo.`,
    };
  }
  const score = s.score + m.score;
  const label = score >= 8.5 ? 'Bestia top' : score >= 7 ? 'Muy buena' : score >= 5 ? 'Buena' : score >= 3 ? 'Normal' : 'Floja';
  const advice =
    score >= 8
      ? 'Merece la pena cazarla con estos mods.'
      : score >= 6
        ? 'Buena opción si no tienes algo mejor.'
        : score >= 4
          ? 'Úsala de relleno o como portadora de aura.'
          : 'Mejor busca otra.';
  return {
    score,
    max: 10,
    label,
    complete: true,
    hint: `Stats ${s.label} (${s.score}/5) + mods ${m.label} (${m.score}/5) = ${score}/10. ${advice}`,
  };
}

export type VerdictTier = 's' | 'a' | 'b' | 'c' | 'd';

export function verdictTier(score: number, max: number): VerdictTier {
  const f = max > 0 ? score / max : 0;
  return f >= 0.85 ? 's' : f >= 0.7 ? 'a' : f >= 0.5 ? 'b' : f >= 0.3 ? 'c' : 'd';
}

export const GUIDE_PICKS: Record<string, string> = {
  Mighty_Silverfist: 'Starter de la guía: jefe de las Jungle Ruins (Acto 3), 463% de daño base.',
  The_Crowbell: 'Se domestica en Hunting Grounds con Tame Beast al completar el primer trial de ascendencia (guía).',
  Venomous_Crab_Matriarch: 'Portadora de aura barata: 27.6% de reserva (guía).',
  Bramble_Rhoa: 'Portadora de aura barata: 34.2% de reserva (guía).',
  Alpha_Primate: 'Portadora de aura barata: 39.6% de reserva (guía).',
};
