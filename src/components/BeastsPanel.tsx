import { useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import beastsJson from '../data/beasts.json';
import beastSpawnsJson from '../data/beastSpawns.json';
import {
  BEAST_MODS,
  GUIDE_PICKS,
  MAX_BEAST_MODS,
  MEDIAN_RATIO,
  MOD_GROUP_LABEL,
  overallVerdict,
  statsRatio,
  statsVerdict,
  verdictTier,
  modsVerdict,
} from '../lib/scoring';
import type { ModGroup } from '../lib/scoring';
import { fmtSpirit, reserve, totals, uid } from '../lib/spirit';
import type { Beast, BeastRow, BeastSpawn, BuildState, MoveTier, SpawnZone, TameStatus } from '../lib/types';

const BEASTS = beastsJson as Beast[];
const SPAWNS = beastSpawnsJson as Record<string, BeastSpawn>;
const GROUPS: ModGroup[] = ['aura', 'offense', 'defense'];
const CORE_MIN_WEIGHT = 2;
const DEFAULT_SLUG = BEASTS.some((b) => b.slug === 'Mighty_Silverfist') ? 'Mighty_Silverfist' : BEASTS[0].slug;
const BEAST_ICON = '/icons/Tame_Beast.webp';

const MOVE_LABEL: Record<MoveTier, string> = {
  very_slow: 'Muy lenta',
  slow: 'Lenta',
  medium: 'Normal',
  fast: 'Rápida',
  very_fast: 'Muy rápida',
};
const MOVE_TAG: Record<MoveTier, string> = {
  very_slow: 'very_slow_movement',
  slow: 'slow_movement',
  medium: 'medium_movement',
  fast: 'fast_movement',
  very_fast: 'very_fast_movement',
};
const MOVE_RANK: Record<MoveTier, number> = { very_slow: 1, slow: 2, medium: 3, fast: 4, very_fast: 5 };
const MOVE_TIERS: MoveTier[] = ['very_slow', 'slow', 'medium', 'fast', 'very_fast'];
const moveTitle = (b: Beast) => `Velocidad de movimiento: ${MOVE_LABEL[b.move]} · tag ${MOVE_TAG[b.move]} (poe2db)`;

const TAME_SHORT: Record<Exclude<TameStatus, 'yes'>, string> = {
  summoned: 'No domesticable: compañero invocado con una skill o tótem (variante IsSummoned en poe2db), no hay bestia salvaje que domesticar',
  non_beast: 'No domesticable: su variante no tiene la categoría Beast (tag beast en poe2db), así que Tame Beast no puede apuntarle',
  boss: 'No domesticable: jefe único que la lista de bestias únicas de poe2db marca como untameable',
  unverified: 'Domesticación sin confirmar: la lista de bestias únicas de poe2db marca su domesticación como pendiente de verificar',
};
const TAME_LONG: Record<Exclude<TameStatus, 'yes'>, string> = {
  summoned: 'Es un compañero que se invoca con una skill o tótem; no hay versión salvaje a la que lanzar Tame Beast.',
  non_beast: 'Su variante no tiene la categoría Beast, y Tame Beast solo puede apuntar a monstruos con esa categoría.',
  boss: 'Es un jefe único que no se puede domesticar: la lista de bestias únicas de poe2db lo marca como untameable, así que no hay versión que capturar con Tame Beast.',
  unverified:
    'La lista de bestias únicas de poe2db marca su domesticación como pendiente de verificar (sin datos de esbirro domesticado), así que no se puede dar por domesticable.',
};
const TAMEABLE_COUNT = BEASTS.filter((b) => b.tame === 'yes').length;

const CORE_MODS = BEAST_MODS.filter((m) => m.weight >= CORE_MIN_WEIGHT);
const EXTRA_MODS = BEAST_MODS.filter((m) => m.weight < CORE_MIN_WEIGHT);

const actLabel = (act: number | null | undefined) => (act == null ? '' : act === 6 ? 'Interludio' : `Acto ${act}`);

type ZoneView = { area: string; meta: string; boss: boolean };

function groupZones(zones: SpawnZone[], kind: 'campaign' | 'map'): ZoneView[] {
  const rows: { area: string; act: number | null; level: number | null; floors: number[]; boss: boolean }[] = [];
  for (const z of zones) {
    let row = rows.find((r) => r.area === z.area);
    if (!row) {
      row = { area: z.area, act: z.act ?? null, level: z.level, floors: [], boss: false };
      rows.push(row);
    }
    if (z.floor != null && !row.floors.includes(z.floor)) row.floors.push(z.floor);
    if (z.boss) row.boss = true;
  }
  return rows.map((r) => {
    r.floors.sort((a, b) => a - b);
    const meta = [
      kind === 'campaign' ? actLabel(r.act) : '',
      r.level != null ? `nv ${r.level}` : '',
      r.floors.length === 1 ? `piso ${r.floors[0]}` : r.floors.length > 1 ? `pisos ${r.floors.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return { area: r.area, meta, boss: r.boss };
  });
}

function zoneSummary(spawn: BeastSpawn | undefined): { text: string; none: boolean } {
  const camp = spawn?.campaign?.[0];
  if (camp) {
    const extra = (spawn!.campaign!.length - 1) + (spawn!.maps?.length ?? 0);
    const act = actLabel(camp.act);
    return {
      text: `${act ? `${act} · ` : ''}${camp.area}${camp.boss ? ' · jefe' : ''}${extra > 0 ? ` +${extra}` : ''}`,
      none: false,
    };
  }
  const map = spawn?.maps?.[0];
  if (map) {
    const extra = spawn!.maps!.length - 1;
    return { text: `Mapa · ${map.area}${map.boss ? ' · jefe' : ''}${extra > 0 ? ` +${extra}` : ''}`, none: false };
  }
  if (spawn?.genericMaps) return { text: 'En mapas aleatorios', none: false };
  return { text: 'Sin zona fija', none: true };
}

const ZONE_SEARCH = new Map<string, string>(
  Object.entries(SPAWNS).map(([slug, sp]) => [
    slug,
    [...(sp.campaign ?? []), ...(sp.maps ?? [])]
      .map((z) => z.area)
      .join(' ')
      .toLowerCase(),
  ]),
);

type SortKey = 'value' | 'cost' | 'dmg' | 'life' | 'move' | 'name';
const SORTS: { key: SortKey; label: string; title: string }[] = [
  { key: 'value', label: 'Mejor valor', title: 'Ordena por (daño + vida) ÷ % de spirit: más stats por cada 1% de Spirit' },
  { key: 'cost', label: 'Menor reserva', title: 'Ordena por % de Spirit reservado, de menos a más' },
  { key: 'dmg', label: 'Más daño', title: 'Ordena por Damage% del monstruo' },
  { key: 'life', label: 'Más vida', title: 'Ordena por Life% del monstruo' },
  { key: 'move', label: 'Más rápida', title: 'Ordena por velocidad de movimiento según los tags del monstruo en poe2db, de muy rápida a muy lenta' },
  { key: 'name', label: 'Nombre A–Z', title: 'Orden alfabético' },
];

const COMPARE: Record<SortKey, (a: Beast, b: Beast) => number> = {
  value: (a, b) => statsRatio(b) - statsRatio(a) || a.pct - b.pct || a.name.localeCompare(b.name),
  cost: (a, b) => a.pct - b.pct || statsRatio(b) - statsRatio(a) || a.name.localeCompare(b.name),
  dmg: (a, b) => b.dmg - a.dmg || b.life - a.life || a.name.localeCompare(b.name),
  life: (a, b) => b.life - a.life || b.dmg - a.dmg || a.name.localeCompare(b.name),
  move: (a, b) => MOVE_RANK[b.move] - MOVE_RANK[a.move] || statsRatio(b) - statsRatio(a) || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
};

type Props = {
  state: BuildState;
  setState: Dispatch<SetStateAction<BuildState>>;
};

export default function BeastsPanel({ state, setState }: Props) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('value');
  const [onlyGuide, setOnlyGuide] = useState(false);
  const [onlyTame, setOnlyTame] = useState(false);
  const [onlyFits, setOnlyFits] = useState(false);
  const [speeds, setSpeeds] = useState<MoveTier[]>([]);
  const [selected, setSelected] = useState(DEFAULT_SLUG);
  const [mods, setMods] = useState<string[]>([]);
  const [showAllMods, setShowAllMods] = useState(false);
  const detailRef = useRef<HTMLElement | null>(null);

  const { max, remaining } = useMemo(() => totals(state), [state]);
  const eff = state.efficiency;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = BEASTS.filter((b) => {
      if (q && !b.name.toLowerCase().includes(q) && !(ZONE_SEARCH.get(b.slug)?.includes(q) ?? false)) return false;
      if (onlyGuide && !(b.slug in GUIDE_PICKS)) return false;
      if (onlyTame && b.tame !== 'yes') return false;
      if (onlyFits && reserve((max * b.pct) / 100, true, eff).effective > remaining + 0.049) return false;
      if (speeds.length > 0 && !speeds.includes(b.move)) return false;
      return true;
    });
    return [...filtered].sort(COMPARE[sort]);
  }, [query, sort, onlyGuide, onlyTame, onlyFits, speeds, max, remaining, eff]);

  const filterCount = (onlyGuide ? 1 : 0) + (onlyTame ? 1 : 0) + (onlyFits ? 1 : 0) + speeds.length;

  function toggleSpeed(t: MoveTier) {
    setSpeeds((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  function clearFilters() {
    setOnlyGuide(false);
    setOnlyTame(false);
    setOnlyFits(false);
    setSpeeds([]);
  }

  const beast = BEASTS.find((b) => b.slug === selected) ?? BEASTS[0];
  const stats = statsVerdict(beast);
  const mv = modsVerdict(mods);
  const ov = overallVerdict(beast, mods);
  const cost = reserve((max * beast.pct) / 100, true, eff);
  const inBuild = state.rows.some((r) => r.kind === 'beast' && r.slug === beast.slug);
  const fits = cost.effective <= remaining + 0.049;
  const guideNote = GUIDE_PICKS[beast.slug];
  const visibleMods = showAllMods ? [...CORE_MODS, ...EXTRA_MODS] : CORE_MODS;
  const spawn = SPAWNS[beast.slug];
  const campZones = groupZones(spawn?.campaign ?? [], 'campaign');
  const mapZones = groupZones(spawn?.maps ?? [], 'map');
  const hasZones = campZones.length > 0 || mapZones.length > 0 || !!spawn?.genericMaps;
  const effNotes: string[] = [];
  if (cost.inc > 0) effNotes.push(`+${cost.inc}% eficiencia`);
  if (eff.trustedKinship) effNotes.push('Trusted Kinship ÷1.3');

  function pick(slug: string) {
    setSelected(slug);
    setMods([]);
    if (window.matchMedia('(max-width: 1180px)').matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }

  function toggleMod(id: string) {
    setMods((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_BEAST_MODS ? prev : [...prev, id],
    );
  }

  function addBeast(b: Beast) {
    const row: BeastRow = { uid: uid(), kind: 'beast', slug: b.slug, name: b.name, pct: b.pct, enabled: true };
    setState((prev) => ({ ...prev, rows: [...prev.rows, row] }));
  }

  return (
    <section className="panel" aria-label="Bestias domesticables">
      <div className="panel-head">
        <h2 className="panel-title">
          <span className="gem gem-violet" aria-hidden="true" />
          Bestias · ¿qué tal es?
        </h2>
        <span className="panel-sub">Tame Beast · {BEASTS.length} bestias · conserva hasta {MAX_BEAST_MODS} mods del monstruo</span>
      </div>

      <div className="beasts-grid">
        <div className="catalog">
          <div className="catalog-controls">
            <input
              className="search"
              type="search"
              placeholder="Buscar bestia o zona…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar bestia o zona"
            />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              title={SORTS.find((s) => s.key === sort)?.title}
              aria-label="Ordenar bestias"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="filters" role="group" aria-label="Filtros de bestias">
            <button
              type="button"
              className={'chip chip-filter chip-guide' + (onlyGuide ? ' on' : '')}
              aria-pressed={onlyGuide}
              onClick={() => setOnlyGuide((v) => !v)}
              title="Solo las bestias que recomienda la guía Companion Spirit Walker de Maxroll"
            >
              De la guía
            </button>
            <button
              type="button"
              className={'chip chip-filter' + (onlyFits ? ' on' : '')}
              aria-pressed={onlyFits}
              onClick={() => setOnlyFits((v) => !v)}
              title={`Solo bestias que caben con tu Spirit restante ahora mismo (${fmtSpirit(remaining)} sp)`}
            >
              Cabe en mi build
            </button>
            <button
              type="button"
              className={'chip chip-filter' + (onlyTame ? ' on' : '')}
              aria-pressed={onlyTame}
              onClick={() => setOnlyTame((v) => !v)}
              title={`Solo bestias que se pueden domesticar con Tame Beast (${TAMEABLE_COUNT} de ${BEASTS.length}): variante con categoría Beast que no es un compañero invocado ni un jefe no domesticable`}
            >
              Domesticables
            </button>
            <span className="filters-sep" aria-hidden="true" />
            {MOVE_TIERS.map((t) => {
              const on = speeds.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  className={`chip chip-filter chip-mv mv-${t}` + (on ? ' on' : '')}
                  aria-pressed={on}
                  onClick={() => toggleSpeed(t)}
                  title={`Velocidad ${MOVE_LABEL[t]} (${MOVE_TAG[t]}). Puedes marcar varias a la vez.`}
                >
                  {MOVE_LABEL[t]}
                </button>
              );
            })}
            {filterCount > 0 && (
              <button type="button" className="chip chip-clear" onClick={clearFilters} title="Quitar todos los filtros">
                Limpiar ({filterCount})
              </button>
            )}
          </div>
          <p className="list-meta">
            {list.length === BEASTS.length ? `${BEASTS.length} bestias` : `${list.length} de ${BEASTS.length} bestias`} · coste calculado
            con tu pool de {fmtSpirit(max)} Spirit
          </p>
          <div className="beast-list" role="listbox" aria-label="Bestias domesticables">
            {list.length === 0 && (
              <p className="no-results">
                {query.trim()
                  ? `Ninguna bestia coincide con «${query.trim()}»${filterCount > 0 ? ' y los filtros activos' : ''}.`
                  : 'Ninguna bestia coincide con estos filtros.'}
              </p>
            )}
            {list.map((b) => {
              const st = statsVerdict(b);
              const c = reserve((max * b.pct) / 100, true, eff);
              const pinned = b.slug in GUIDE_PICKS;
              const inB = state.rows.some((r) => r.kind === 'beast' && r.slug === b.slug);
              const tier = verdictTier(st.score, 5);
              const zs = zoneSummary(SPAWNS[b.slug]);
              return (
                <div key={b.slug} className="beast-item">
                  <button
                    type="button"
                    role="option"
                    aria-selected={b.slug === beast.slug}
                    className={'beast-row' + (b.slug === beast.slug ? ' sel' : '')}
                    onClick={() => pick(b.slug)}
                  >
                    <span className="br-top">
                      <span className="br-name">{b.name}</span>
                      {b.tame !== 'yes' && (
                        <span className={'tag ' + (b.tame === 'unverified' ? 'unverified' : 'notame')} title={TAME_SHORT[b.tame]}>
                          {b.tame === 'unverified' ? 'Sin confirmar' : 'No domesticable'}
                        </span>
                      )}
                      {pinned && (
                        <span className="tag guide" title={GUIDE_PICKS[b.slug]}>
                          Guía
                        </span>
                      )}
                      {inB && (
                        <span className="tag inbuild" title="Ya está en tu build">
                          En build
                        </span>
                      )}
                    </span>
                    <span className="br-stats">
                      <span className="s pct" title="Reserva: % de tu Spirit máximo">
                        {b.pct}%
                      </span>
                      <span className="s cost" title="Coste en tu build con tu pool y tu eficiencia">
                        {fmtSpirit(c.effective)} sp
                      </span>
                      <span className="s">
                        <i>Daño</i>
                        {b.dmg}%
                      </span>
                      <span className="s">
                        <i>Vida</i>
                        {b.life}%
                      </span>
                      <span
                        className={`s ratio r-${tier}`}
                        title={`${st.label}: ${st.ratio.toFixed(1)} de stats por cada 1% de spirit`}
                      >
                        {st.ratio.toFixed(1)}
                      </span>
                    </span>
                    <span className="br-foot">
                      <span className={'br-spawn' + (zs.none ? ' none' : '')}>{zs.text}</span>
                      <span className={`s mv mv-${b.move}`} title={moveTitle(b)}>
                        <i>Vel.</i>
                        {MOVE_LABEL[b.move]}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={'br-add' + (inB ? ' in' : '')}
                    disabled={inB}
                    title={inB ? 'Ya está en tu build' : 'Añadir al build'}
                    aria-label={inB ? `${b.name} ya está en tu build` : `Añadir ${b.name} al build`}
                    onClick={() => addBeast(b)}
                  >
                    {inB ? '✓' : '+'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <article className="beast-detail" ref={detailRef} aria-label={`Detalle de ${beast.name}`}>
          <header className="detail-head">
            <img className="detail-icon" src={BEAST_ICON} alt="" />
            <div className="detail-title">
              <h3>
                {beast.name}
                {guideNote && (
                  <span className="tag guide" title={guideNote}>
                    Guía
                  </span>
                )}
              </h3>
              {guideNote && <p className="guide-note">{guideNote}</p>}
            </div>
            <span
              className={`verdict v-${verdictTier(ov.score, ov.max)}`}
              title={ov.complete ? 'Veredicto con stats + mods (sobre 10)' : 'Veredicto solo por stats: marca los mods para completarlo'}
            >
              {ov.label}
            </span>
          </header>

          <div className="cost-box">
            <div className="cost-main">
              <span className="cost-big">
                {fmtSpirit(cost.effective)}
                <em>sp en tu build</em>
              </span>
              <span className="cost-sub">
                {beast.pct}% de {fmtSpirit(max)} = {fmtSpirit(cost.base)} sp
                {effNotes.length > 0 && ` · ${effNotes.join(' · ')} → ×${cost.mult.toFixed(2)}`}
              </span>
            </div>
            {inBuild ? (
              <span className="fit ok">Ya está en tu build</span>
            ) : fits ? (
              <span className="fit ok">Cabe · te quedarían {fmtSpirit(remaining - cost.effective)} sp</span>
            ) : (
              <span className="fit bad">No cabe · te faltan {fmtSpirit(cost.effective - remaining)} sp</span>
            )}
            <button type="button" className="btn-primary" disabled={inBuild} onClick={() => addBeast(beast)}>
              {inBuild ? 'Añadida' : 'Añadir al build'}
            </button>
          </div>

          {beast.tame !== 'yes' && (
            <p className={'notame-box' + (beast.tame === 'unverified' ? ' unverified' : '')}>
              <b>{beast.tame === 'unverified' ? 'Domesticación sin confirmar.' : 'No domesticable con Tame Beast.'}</b> {TAME_LONG[beast.tame]}
            </p>
          )}

          <div className="spawn-box" aria-label="Dónde aparece">
            <div className="spawn-head">
              <span className="mods-title">Dónde aparece</span>
            </div>
            {campZones.length > 0 && (
              <div className="zone-group">
                <span className="zone-label">Campaña</span>
                <div className="zone-chips">
                  {campZones.map((z) => (
                    <span key={z.area} className={'zone-chip' + (z.boss ? ' boss' : '')} title={z.boss ? 'Jefe de la zona' : undefined}>
                      <b>{z.area}</b>
                      {z.meta && <i>{z.meta}</i>}
                      {z.boss && <em>Jefe</em>}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {(mapZones.length > 0 || spawn?.genericMaps) && (
              <div className="zone-group">
                <span className="zone-label">Mapas</span>
                <div className="zone-chips">
                  {mapZones.map((z) => (
                    <span key={z.area} className={'zone-chip map' + (z.boss ? ' boss' : '')} title={z.boss ? 'Jefe de mapa' : undefined}>
                      <b>{z.area}</b>
                      {z.meta && <i>{z.meta}</i>}
                      {z.boss && <em>Jefe</em>}
                    </span>
                  ))}
                  {spawn?.genericMaps && (
                    <span className="zone-chip generic" title="PoB2 la lista como «Found in Maps»: puede aparecer en cualquier mapa">
                      <b>En mapas aleatorios</b>
                    </span>
                  )}
                </div>
              </div>
            )}
            {!hasZones && (
              <p className="hint">
                Sin zona fija en los datos: suele ser un compañero que se invoca con una skill, un jefe de liga o un mob de mapa
                aleatorio.
              </p>
            )}
          </div>

          <div className="quality">
            <div className="q-row">
              <span>Calidad base (stats por % de spirit)</span>
              <span className="q-val">
                <b>{stats.label}</b> · {stats.score}/5
              </span>
            </div>
            <div className="q-bar">
              <span className={`fill t-${verdictTier(stats.score, 5)}`} style={{ width: `${(stats.score / 5) * 100}%` }} />
            </div>
            <p className="hint">
              Ratio {stats.ratio.toFixed(1)} = (daño {beast.dmg} + vida {beast.life}) ÷ {beast.pct} · mediana de la tabla: {MEDIAN_RATIO}.
              Cuanto más alto, más stats por cada 1% de Spirit.
            </p>
          </div>

          <div className="mv-box">
            <div className="q-row">
              <span>Velocidad de movimiento</span>
              <span className="q-val">
                <b className={`mv-text mv-${beast.move}`}>{MOVE_LABEL[beast.move]}</b>
              </span>
            </div>
            <div className="q-bar">
              <span className={`fill mv-${beast.move}`} style={{ width: `${(MOVE_RANK[beast.move] / 5) * 100}%` }} />
            </div>
            <p className="hint">Según el tag {MOVE_TAG[beast.move]} del monstruo en poe2db.</p>
          </div>

          <div className="mods">
            <div className="mods-head">
              <span className="mods-title">
                Mods que conserva <em>(hasta {MAX_BEAST_MODS})</em>
              </span>
              <span className={'mods-count' + (mods.length === MAX_BEAST_MODS ? ' full' : '')}>
                {mods.length}/{MAX_BEAST_MODS}
              </span>
              {mods.length > 0 && (
                <button type="button" className="btn-ghost" onClick={() => setMods([])}>
                  Limpiar
                </button>
              )}
            </div>
            <p className="hint">
              Prioridad de la guía: Haste Aura &gt; Physical Damage Aura &gt; Energy Shield Aura &gt; Heals Allies &gt; Hinder Aura. El número de
              cada mod es su peso.
            </p>
            <div className="mod-groups">
              {GROUPS.map((g) => (
                <div key={g} className="mod-group">
                  <span className="mod-group-label">{MOD_GROUP_LABEL[g]}</span>
                  <div className="mod-chips">
                    {visibleMods
                      .filter((m) => m.group === g)
                      .map((m) => {
                        const on = mods.includes(m.id);
                        const locked = !on && mods.length >= MAX_BEAST_MODS;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={'mod' + (on ? ' on' : '') + (locked ? ' locked' : '')}
                            aria-pressed={on}
                            disabled={locked}
                            onClick={() => toggleMod(m.id)}
                            title={`${m.desc} (peso ${m.weight})`}
                          >
                            {m.name}
                            <b>{m.weight}</b>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="btn-ghost more-mods" onClick={() => setShowAllMods((v) => !v)}>
              {showAllMods ? 'Ver menos mods' : `Ver más mods (${EXTRA_MODS.length})`}
            </button>
          </div>

          <div className="verdict-box">
            <div className="vb-row">
              <span>Mods seleccionados</span>
              <b>{mv.score === null ? 'Sin marcar' : `${mv.label} · ${fmtSpirit(mv.total)} pts`}</b>
            </div>
            <p className="hint">{ov.hint}</p>
          </div>
        </article>
      </div>

      <p className="foot-note">
        Stats: Damage% y Life% del monstruo según poe2db (1.0) · velocidad de movimiento: tags del monstruo en poe2db (very_slow_movement,
        slow_movement, medium_movement, fast_movement, very_fast_movement; si tiene varios se usa el más alto) · domesticables: variante con
        categoría Beast (tag beast) que no es un compañero invocado (sin IsSummoned) ni un jefe marcado como untameable o pendiente de verificar
        en la wiki de poe2db, {TAMEABLE_COUNT} de {BEASTS.length} · reserva: % de tu
        Spirit máximo · pesos de mods: guía Companion Spirit Walker de Maxroll (Haste &gt; Physical Damage &gt; Energy Shield &gt; Heals Allies
        &gt; Hinder; extras: shocks, breaks armour, stuns, chaos/lightning, crits). Los mods son los que un monstruo raro puede conservar al
        domesticarlo con Tame Beast. Zonas: tablas de área y jefes de poe2db, campo Area de cada monstruo y spawnLocation de PoB2
        (Spectres.lua); «sin zona fija» = compañeros invocados o mobs de liga/mapa aleatorio.
      </p>
    </section>
  );
}
