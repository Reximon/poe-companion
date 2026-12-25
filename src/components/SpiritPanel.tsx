import { useMemo, useState } from 'react';
import type { Dispatch, InputHTMLAttributes, SetStateAction } from 'react';
import skillsJson from '../data/spiritSkills.json';
import type { BuildState, Efficiency, SkillCat, SkillRow, SpiritSkill, SpiritSources } from '../lib/types';
import { companionLimit, fmtSpirit, totals, uid } from '../lib/spirit';
import { exampleState } from '../lib/storage';
import { PobImport } from './PobImport';

const SKILLS = skillsJson as SpiritSkill[];

const CAT_LABEL: Record<SkillCat, string> = {
  companion: 'Companions',
  herald: 'Heralds',
  minion: 'Minions',
  meta: 'Meta / Invocations',
  buff: 'Buffs y auras',
};
const CAT_ORDER: SkillCat[] = ['companion', 'herald', 'minion', 'meta', 'buff'];

type FlatSourceKey = Exclude<keyof SpiritSources, 'inc'>;

const SOURCE_FIELDS: { key: FlatSourceKey; label: string; title: string }[] = [
  { key: 'campaign', label: 'Campaña', title: 'Spirit base de la campaña (100 por defecto)' },
  { key: 'armour', label: 'Pecho', title: 'Spirit en armadura de cuerpo' },
  { key: 'amulet', label: 'Amuleto', title: 'Spirit en amuleto' },
  { key: 'sceptre', label: 'Cetro', title: 'Spirit en cetro / focus' },
  { key: 'other', label: 'Otros', title: 'Otras fuentes: escudo, anillos, pasivas…' },
];

const PALETTE = ['#6fe3f2', '#a78bfa', '#f0abfc', '#fbbf24', '#fb7185', '#a3e635', '#60a5fa', '#fb923c', '#34d399', '#e879f9', '#facc15', '#f87171'];

const BEAST_ICON = '/icons/Tame_Beast.webp';

function clampInt(raw: string, min: number, max: number): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

type DraftNumberProps = {
  value: number;
  min: number;
  max: number;
  integer?: boolean;
  onCommit: (n: number) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'type'>;

// allows intermediate states ("-", "12.") while typing signed values
function DraftNumber({ value, min, max, integer, onCommit, ...rest }: DraftNumberProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={draft ?? String(value)}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const n = Number(raw);
        if (raw.trim() === '' || !Number.isFinite(n)) return;
        const clamped = Math.max(min, Math.min(max, integer ? Math.round(n) : Math.round(n * 100) / 100));
        if (clamped !== value) onCommit(clamped);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

type Props = {
  state: BuildState;
  setState: Dispatch<SetStateAction<BuildState>>;
};

export default function SpiritPanel({ state, setState }: Props) {
  const { sources, efficiency } = state;
  const { max, reserved, remaining, perRow } = useMemo(() => totals(state), [state]);
  const limit = useMemo(() => companionLimit(state), [state]);
  const [pobOpen, setPobOpen] = useState(false);

  const over = remaining < -0.049;
  const overBy = Math.max(0, -remaining);
  const pctUsed = max > 0 ? (reserved / max) * 100 : 0;
  const enabledRows = state.rows.filter((r) => r.enabled);
  const presentSkills = new Set(state.rows.flatMap((r) => (r.kind === 'skill' ? [r.slug] : [])));
  const limitWarn = limit.overLimit || limit.duplicates.length > 0;

  const barBasis = over ? reserved : Math.max(max, 1e-9);
  const freePct = over ? 0 : Math.max(0, remaining) / barBasis * 100;

  function setSource(key: FlatSourceKey, raw: string) {
    const value = clampInt(raw, 0, 999);
    setState((prev) => ({ ...prev, sources: { ...prev.sources, [key]: value } }));
  }

  function setInc(n: number) {
    setState((prev) => ({ ...prev, sources: { ...prev.sources, inc: n } }));
  }

  function setEff(patch: Partial<Efficiency>) {
    setState((prev) => ({ ...prev, efficiency: { ...prev.efficiency, ...patch } }));
  }

  function addSkill(slug: string) {
    const sk = SKILLS.find((s) => s.slug === slug);
    if (!sk) return;
    const row: SkillRow = {
      uid: uid(),
      kind: 'skill',
      slug: sk.slug,
      name: sk.name,
      cat: sk.cat,
      icon: sk.icon,
      baseCost: sk.cost ?? 0,
      needsCost: sk.cost === null,
      enabled: true,
    };
    setState((prev) => ({ ...prev, rows: [...prev.rows, row] }));
  }

  function removeRow(id: string) {
    setState((prev) => ({ ...prev, rows: prev.rows.filter((r) => r.uid !== id) }));
  }

  function toggleRow(id: string) {
    setState((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.uid === id ? { ...r, enabled: !r.enabled } : r)),
    }));
  }

  function setCost(id: string, raw: string) {
    const baseCost = clampInt(raw, 0, 999);
    setState((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.uid === id && r.kind === 'skill' ? { ...r, baseCost, needsCost: false } : r)),
    }));
  }

  function clearRows() {
    setState((prev) => ({ ...prev, rows: [] }));
  }

  function loadExample() {
    setState(exampleState());
  }

  return (
    <section className="panel" aria-label="Presupuesto de Spirit">
      <div className="panel-head">
        <h2 className="panel-title">
          <span className="gem" aria-hidden="true" />
          Presupuesto de Spirit
        </h2>
        <div className="panel-actions">
          <button
            type="button"
            className={'btn-ghost' + (pobOpen ? ' on' : '')}
            aria-expanded={pobOpen}
            onClick={() => setPobOpen((v) => !v)}
            title="Importa tu build de Path of Building 2: rellena fuentes de Spirit, eficiencias y reservas"
          >
            Importar PoB
          </button>
          <button type="button" className="btn-ghost" onClick={loadExample} title="Carga un zoo de ejemplo: 3 bestias, 160 de Spirit, Idolatría y Easy Going">
            Ejemplo
          </button>
          {state.rows.length > 0 && (
            <button type="button" className="btn-ghost" onClick={clearRows} title="Quita todas las reservas (mantiene fuentes y eficiencia)">
              Vaciar
            </button>
          )}
        </div>
      </div>

      {pobOpen && <PobImport onApply={(st) => setState(st)} onClose={() => setPobOpen(false)} />}

      <div className="stats3">
        <div className="stat">
          <span className="stat-label">Spirit máximo</span>
          <span className="stat-num spirit">{fmtSpirit(max)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Reservado</span>
          <span className="stat-num">{fmtSpirit(reserved)}</span>
          <span className="stat-sub">{fmtSpirit(pctUsed)}% del pool</span>
        </div>
        <div className={'stat' + (over ? ' stat-bad' : '')}>
          <span className="stat-label">{over ? 'Te pasas por' : 'Restante'}</span>
          <span className={'stat-num' + (over ? ' bad' : remaining > 0.049 ? ' ok' : '')}>
            {fmtSpirit(over ? overBy : remaining)}
          </span>
        </div>
      </div>

      <div
        className={'spirit-bar' + (over ? ' over' : '')}
        role="img"
        aria-label={`${fmtSpirit(reserved)} de ${fmtSpirit(max)} de Spirit reservado`}
      >
        {enabledRows.map((r, i) => {
          const res = perRow.get(r.uid);
          if (!res || res.effective <= 0) return null;
          return (
            <span
              key={r.uid}
              className="seg"
              style={{ width: `${(res.effective / barBasis) * 100}%`, background: PALETTE[i % PALETTE.length] }}
              title={`${r.name}: ${fmtSpirit(res.effective)} sp`}
            />
          );
        })}
        {freePct > 0 && <span className="seg seg-free" style={{ width: `${freePct}%` }} />}
        {enabledRows.length === 0 && <span className="seg seg-free" style={{ width: '100%' }} />}
      </div>

      <div className="subblock">
        <div className="subblock-title">
          <span>Fuentes de Spirit</span>
          <span className="sub-extra">total {fmtSpirit(max)}</span>
        </div>
        <div className="sources">
          {SOURCE_FIELDS.map((f) => (
            <label key={f.key} className="source" title={f.title}>
              <span>{f.label}</span>
              <input
                type="number"
                min={0}
                max={999}
                step={5}
                value={sources[f.key]}
                onChange={(e) => setSource(f.key, e.target.value)}
              />
            </label>
          ))}
          <label className="source" title="Spirit aumentado total: % increased/reduced de árbol y objetos, aplicado a todo el pool">
            <span>Inc. %</span>
            <DraftNumber min={-100} max={1000} step={1} value={sources.inc} onCommit={setInc} />
          </label>
        </div>
      </div>

      <div className="subblock">
        <div className="subblock-title">
          <span>Eficiencia de reserva</span>
          <span className="sub-extra">coste = base ÷ (1 + % eficiencia)</span>
        </div>
        <div className="eff-grid">
          <div className="eff-item" title="Idolatría (ascendencia Spirit Walker): +2% increased Reservation Efficiency of Skills por cada ídolo equipado">
            <span className="eff-name">Idolatría</span>
            <div className="stepper">
              <button type="button" onClick={() => setEff({ idols: Math.max(0, efficiency.idols - 1) })} aria-label="Quitar un ídolo">
                −
              </button>
              <input
                type="number"
                min={0}
                max={20}
                value={efficiency.idols}
                onChange={(e) => setEff({ idols: clampInt(e.target.value, 0, 20) })}
                aria-label="Número de ídolos"
              />
              <button type="button" onClick={() => setEff({ idols: Math.min(20, efficiency.idols + 1) })} aria-label="Añadir un ídolo">
                +
              </button>
            </div>
            <span className="eff-val">{efficiency.idols > 0 ? `+${efficiency.idols * 2}% a todas` : 'sin ídolos'}</span>
          </div>
          <button
            type="button"
            className={'chip' + (efficiency.easyGoing ? ' on' : '')}
            aria-pressed={efficiency.easyGoing}
            onClick={() => setEff({ easyGoing: !efficiency.easyGoing })}
            title="Easy Going (notable): +25% increased Reservation Efficiency of Companion Skills"
          >
            <b>Easy Going</b>
            <span>+25% eficiencia companions</span>
          </button>
          <label className="extra-inc" title="Eficiencia aumentada extra para skills companion (p. ej. +8% Idol of Ralakesh en yelmo, +15% Idol of Grold en cetro). Admite negativos">
            <span>Companions +</span>
            <DraftNumber
              min={-100}
              max={300}
              integer
              value={efficiency.companionInc}
              onCommit={(n) => setEff({ companionInc: n })}
              aria-label="Eficiencia aumentada extra para companions"
            />
            <span>%</span>
          </label>
          <label className="extra-inc" title="Eficiencia aumentada extra para el resto de skills (p. ej. +8% Idol of Ralakesh). Admite negativos">
            <span>Otras +</span>
            <DraftNumber
              min={-100}
              max={300}
              integer
              value={efficiency.nonCompanionInc}
              onCommit={(n) => setEff({ nonCompanionInc: n })}
              aria-label="Eficiencia aumentada extra para el resto de skills"
            />
            <span>%</span>
          </label>
        </div>
      </div>

      <div className="subblock">
        <div className="subblock-title">
          <span>Companions</span>
          <span className={'count' + (limitWarn ? ' bad' : '')}>
            {limit.count} / {limit.limit === Infinity ? '∞' : limit.limit}
          </span>
        </div>
        <div className="chip-wrap">
          <button
            type="button"
            className={'chip' + (efficiency.trustedKinship ? ' on' : '')}
            aria-pressed={efficiency.trustedKinship}
            onClick={() => setEff({ trustedKinship: !efficiency.trustedKinship })}
            title="Trusted Kinship (keystone): 2 companions de distinto tipo. 30% more Reservation Efficiency para skills companion y 20% less para el resto."
          >
            <b>Trusted Kinship</b>
            <span>2 tipos · companions ÷1.3, resto ×1.25</span>
          </button>
          <button
            type="button"
            className={'chip' + (state.yriel ? ' on' : '')}
            aria-pressed={state.yriel}
            onClick={() => setState((prev) => ({ ...prev, yriel: !prev.yriel }))}
            title="Yriel's Fostering: permite 2 companions de distinto tipo (según la guía de Spirit Walker)"
          >
            <b>Yriel's Fostering</b>
            <span>2 de distinto tipo</span>
          </button>
          <button
            type="button"
            className={'chip' + (state.sylvan ? ' on' : '')}
            aria-pressed={state.sylvan}
            onClick={() => setState((prev) => ({ ...prev, sylvan: !prev.sylvan }))}
            title="Sylvan's Effigy: cualquier número de companions de distinto tipo; +50–75% increased Spirit y grants Azmerian Wolf"
          >
            <b>Sylvan's Effigy</b>
            <span>ilimitados (distintos tipos)</span>
          </button>
        </div>
        <p className="hint">Wild Protector (ascendencia) no cuenta para el límite.</p>
        {limit.overLimit && (
          <p className="warn">
            Tienes {limit.count} companions y tu límite es {limit.limit}. Activa Trusted Kinship, Yriel's Fostering o Sylvan's Effigy.
          </p>
        )}
        {limit.duplicates.length > 0 && (
          <p className="warn">Tipos repetidos: {limit.duplicates.join(', ')}. Con tipos distintos no puedes llevar dos iguales.</p>
        )}
      </div>

      <div className="subblock">
        <div className="subblock-title">
          <span>Reservas</span>
          <span className="sub-extra">
            {enabledRows.length} activas
            {state.rows.length > enabledRows.length ? ` · ${state.rows.length - enabledRows.length} apagadas` : ''}
          </span>
        </div>

        {state.rows.length === 0 ? (
          <div className="empty">
            <p>Aún no reservas Spirit. Añade skills aquí o bestias desde el panel de bestias.</p>
            <button type="button" className="btn" onClick={loadExample}>
              Cargar ejemplo: zoo con Mighty Silverfist
            </button>
          </div>
        ) : (
          <ul className="rows">
            {state.rows.map((r) => {
              const res = perRow.get(r.uid);
              if (!res) return null;
              const icon = r.kind === 'beast' ? BEAST_ICON : (r.icon ?? BEAST_ICON);
              const reduced = res.effective < res.base - 0.001;
              return (
                <li key={r.uid} className={'row' + (r.enabled ? '' : ' off')}>
                  <img className="row-icon" src={icon} alt="" loading="lazy" />
                  <div className="row-main">
                    <div className="row-name" title={r.name}>
                      {r.name}
                    </div>
                    <div className="row-calc">
                      {r.kind === 'beast' ? (
                        <>
                          {r.pct}% × {fmtSpirit(max)} = {fmtSpirit(res.base)} sp
                          {reduced && (
                            <>
                              {' '}
                              → <b>{fmtSpirit(res.effective)}</b> sp
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          <input
                            className={'cost-input' + (r.needsCost ? ' needs' : '')}
                            type="number"
                            min={0}
                            max={999}
                            value={r.baseCost}
                            onChange={(e) => setCost(r.uid, e.target.value)}
                            title={r.needsCost ? 'Coste no publicado en poe2db: ajústalo a mano' : 'Coste base en Spirit'}
                            aria-label={`Coste base de ${r.name}`}
                          />
                          sp
                          {reduced && (
                            <>
                              {' '}
                              → <b>{fmtSpirit(res.effective)}</b> sp
                            </>
                          )}
                          {r.needsCost && <em className="needs-note">coste a confirmar</em>}
                        </>
                      )}
                    </div>
                  </div>
                  <span className="row-cost" title="Spirit reservado">
                    {fmtSpirit(res.effective)}
                  </span>
                  <button
                    type="button"
                    className={'sw' + (r.enabled ? ' on' : '')}
                    role="switch"
                    aria-checked={r.enabled}
                    aria-label={`${r.enabled ? 'Desactivar' : 'Activar'} ${r.name}`}
                    title={r.enabled ? 'Activa: reserva Spirit' : 'Apagada: no reserva Spirit'}
                    onClick={() => toggleRow(r.uid)}
                  >
                    <span />
                  </button>
                  <button type="button" className="x" aria-label={`Quitar ${r.name}`} title="Quitar" onClick={() => removeRow(r.uid)}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <select
          className="add-select"
          value=""
          onChange={(e) => addSkill(e.target.value)}
          aria-label="Añadir skill de Spirit"
        >
          <option value="">+ Añadir skill de Spirit…</option>
          {CAT_ORDER.map((cat) => (
            <optgroup key={cat} label={CAT_LABEL[cat]}>
              {SKILLS.filter((s) => s.cat === cat).map((s) => (
                <option key={s.slug} value={s.slug} disabled={presentSkills.has(s.slug)}>
                  {s.name} — {s.cost === null ? 'coste ?' : `${s.cost} sp`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <details className="formula">
        <summary>¿Cómo se calcula?</summary>
        <p>
          Skills: reserva efectiva = base ÷ (1 + % de eficiencia aumentada) ÷ más/menos. Las bestias de Tame Beast reservan un % de tu
          Spirit máximo, así que subir el pool encarece cada bestia. El Spirit máximo es (base × (1 + Inc.% / 100)) redondeado. Idolatría da
          +2% de eficiencia por ídolo equipado; Easy Going +25% a skills companion; Trusted Kinship divide los companions entre 1.3 y
          multiplica el resto por 1.25. Los costes salen de poe2db (1.0); los companions sin coste publicado se editan a mano en su fila.
          «Importar PoB» lee tu build de Path of Building 2 (.pob o código de export) y rellena todo esto automáticamente.
        </p>
      </details>
    </section>
  );
}
