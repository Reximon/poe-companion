import { useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import beastsJson from '../data/beasts.json';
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
import type { Beast, BeastRow, BuildState } from '../lib/types';

const BEASTS = beastsJson as Beast[];
const GROUPS: ModGroup[] = ['aura', 'offense', 'defense'];
const CORE_MIN_WEIGHT = 2;
const DEFAULT_SLUG = BEASTS.some((b) => b.slug === 'Mighty_Silverfist') ? 'Mighty_Silverfist' : BEASTS[0].slug;
const BEAST_ICON = '/icons/Tame_Beast.webp';

const CORE_MODS = BEAST_MODS.filter((m) => m.weight >= CORE_MIN_WEIGHT);
const EXTRA_MODS = BEAST_MODS.filter((m) => m.weight < CORE_MIN_WEIGHT);

type SortKey = 'value' | 'cost' | 'dmg' | 'life' | 'name';
const SORTS: { key: SortKey; label: string; title: string }[] = [
  { key: 'value', label: 'Mejor valor', title: 'Ordena por (daño + vida) ÷ % de spirit: más stats por cada 1% de Spirit' },
  { key: 'cost', label: 'Menor reserva', title: 'Ordena por % de Spirit reservado, de menos a más' },
  { key: 'dmg', label: 'Más daño', title: 'Ordena por Damage% del monstruo' },
  { key: 'life', label: 'Más vida', title: 'Ordena por Life% del monstruo' },
  { key: 'name', label: 'Nombre A–Z', title: 'Orden alfabético' },
];

const COMPARE: Record<SortKey, (a: Beast, b: Beast) => number> = {
  value: (a, b) => statsRatio(b) - statsRatio(a) || a.pct - b.pct || a.name.localeCompare(b.name),
  cost: (a, b) => a.pct - b.pct || statsRatio(b) - statsRatio(a) || a.name.localeCompare(b.name),
  dmg: (a, b) => b.dmg - a.dmg || b.life - a.life || a.name.localeCompare(b.name),
  life: (a, b) => b.life - a.life || b.dmg - a.dmg || a.name.localeCompare(b.name),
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
  const [selected, setSelected] = useState(DEFAULT_SLUG);
  const [mods, setMods] = useState<string[]>([]);
  const [showAllMods, setShowAllMods] = useState(false);
  const detailRef = useRef<HTMLElement | null>(null);

  const { max, remaining } = useMemo(() => totals(state), [state]);
  const eff = state.efficiency;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = BEASTS.filter(
      (b) => (!q || b.name.toLowerCase().includes(q)) && (!onlyGuide || b.slug in GUIDE_PICKS),
    );
    return [...filtered].sort(COMPARE[sort]);
  }, [query, sort, onlyGuide]);

  const beast = BEASTS.find((b) => b.slug === selected) ?? BEASTS[0];
  const stats = statsVerdict(beast);
  const mv = modsVerdict(mods);
  const ov = overallVerdict(beast, mods);
  const cost = reserve((max * beast.pct) / 100, true, eff);
  const inBuild = state.rows.some((r) => r.kind === 'beast' && r.slug === beast.slug);
  const fits = cost.effective <= remaining + 0.049;
  const guideNote = GUIDE_PICKS[beast.slug];
  const visibleMods = showAllMods ? [...CORE_MODS, ...EXTRA_MODS] : CORE_MODS;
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
              placeholder="Buscar bestia…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar bestia"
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
            <button
              type="button"
              className={'chip chip-guide' + (onlyGuide ? ' on' : '')}
              aria-pressed={onlyGuide}
              onClick={() => setOnlyGuide((v) => !v)}
              title="Solo las bestias que recomienda la guía Companion Spirit Walker de Maxroll"
            >
              De la guía
            </button>
          </div>
          <p className="list-meta">
            {list.length === BEASTS.length ? `${BEASTS.length} bestias` : `${list.length} de ${BEASTS.length} bestias`} · coste calculado
            con tu pool de {fmtSpirit(max)} Spirit
          </p>
          <div className="beast-list" role="listbox" aria-label="Bestias domesticables">
            {list.length === 0 && <p className="no-results">Ninguna bestia coincide con «{query.trim()}».</p>}
            {list.map((b) => {
              const st = statsVerdict(b);
              const c = reserve((max * b.pct) / 100, true, eff);
              const pinned = b.slug in GUIDE_PICKS;
              const inB = state.rows.some((r) => r.kind === 'beast' && r.slug === b.slug);
              const tier = verdictTier(st.score, 5);
              return (
                <button
                  key={b.slug}
                  type="button"
                  role="option"
                  aria-selected={b.slug === beast.slug}
                  className={'beast-row' + (b.slug === beast.slug ? ' sel' : '')}
                  onClick={() => pick(b.slug)}
                >
                  <span className="br-top">
                    <span className="br-name">{b.name}</span>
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
                </button>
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

          <div className="detail-stats">
            <div>
              <span>Daño</span>
              <b>{beast.dmg}%</b>
            </div>
            <div>
              <span>Vida</span>
              <b>{beast.life}%</b>
            </div>
            <div>
              <span>Reserva</span>
              <b>{beast.pct}%</b>
            </div>
          </div>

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
        Stats: Damage% y Life% del monstruo según poe2db (1.0) · reserva: % de tu Spirit máximo · pesos de mods: guía Companion Spirit
        Walker de Maxroll (Haste &gt; Physical Damage &gt; Energy Shield &gt; Heals Allies &gt; Hinder; extras: shocks, breaks armour, stuns,
        chaos/lightning, crits). Los mods son los que un monstruo raro puede conservar al domesticarlo con Tame Beast.
      </p>
    </section>
  );
}
