import { useState, type ChangeEvent } from 'react';
import { PobError, importPob, type PobSummary } from '../lib/pob';
import { fmtSpirit } from '../lib/spirit';
import type { BuildState } from '../lib/types';

type Props = {
  onApply: (state: BuildState, summary: PobSummary) => void;
  onClose: () => void;
};

export function PobImport({ onApply, onClose }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<PobSummary | null>(null);

  const run = async (raw: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await importPob(raw);
      onApply(res.state, res.summary);
      setSummary(res.summary);
    } catch (e) {
      setSummary(null);
      setError(e instanceof PobError ? e.message : 'no se pudo leer el build; ¿seguro que es un export de Path of Building 2?');
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    let content = '';
    try {
      content = await f.text();
    } catch {
      setError('no se pudo leer el archivo.');
      return;
    }
    setText('');
    await run(content);
  };

  return (
    <div className="pob-box">
      <div className="pob-head">
        <div className="pob-head-text">
          <span className="pob-title">Importar build de Path of Building 2</span>
          <span className="pob-sub">sube tu archivo .pob o pega el código de export (Copy Build)</span>
        </div>
        <button type="button" className="btn-ghost" onClick={onClose}>
          Cerrar
        </button>
      </div>
      <textarea
        className="pob-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="pega aquí el código del build o sube tu archivo .pob…"
        rows={3}
        spellCheck={false}
        aria-label="Código o XML de Path of Building 2"
      />
      <div className="pob-actions">
        <label className="btn-ghost pob-file">
          Subir .pob
          <input type="file" accept=".pob,.txt,.xml,.build,text/plain,application/xml" onChange={onFile} />
        </label>
        <button type="button" className="btn-primary" disabled={busy || !text.trim()} onClick={() => run(text)}>
          {busy ? 'Importando…' : 'Importar código'}
        </button>
      </div>
      {error && (
        <div className="warn pob-err" role="alert">
          {error}
        </div>
      )}
      {summary && <Result summary={summary} />}
    </div>
  );
}

function Result({ summary: s }: { summary: PobSummary }) {
  const spiritMatch = s.spiritPob != null && fmtSpirit(s.spiritPob) === fmtSpirit(s.spiritCalc);
  return (
    <div className="pob-result" role="status">
      <div className="pob-res-head">
        <strong>
          {s.className ?? 'personaje'}
          {s.ascendClassName ? ` · ${s.ascendClassName}` : ''}
        </strong>
        {s.level != null && <span>nivel {s.level}</span>}
        <span className="pob-ok">aplicado a la calculadora</span>
      </div>
      <div className="pob-res-grid">
        <div className="pob-res-row">
          <span>Spirit máx.</span>
          <span>
            PoB {s.spiritPob != null ? fmtSpirit(s.spiritPob) : '—'} · aquí{' '}
            <b className={s.spiritPob != null ? (spiritMatch ? 'pob-match' : 'pob-diff') : undefined}>{fmtSpirit(s.spiritCalc)}</b>
          </span>
        </div>
        <div className="pob-res-row">
          <span>Reservado</span>
          <span>
            PoB {s.reservedPob != null ? fmtSpirit(s.reservedPob) : '—'} · aquí {fmtSpirit(s.reservedCalc)}
          </span>
        </div>
        {s.beasts.length > 0 && (
          <div className="pob-res-row">
            <span>Companions</span>
            <span>{s.beasts.join(', ')}</span>
          </div>
        )}
        {s.skills.length > 0 && (
          <div className="pob-res-row">
            <span>Skills</span>
            <span>{s.skills.join(', ')}</span>
          </div>
        )}
      </div>
      {s.notes.map((n) => (
        <div key={n} className="pob-note">
          {n}
        </div>
      ))}
      {s.warnings.map((w) => (
        <div key={w} className="pob-warn">
          {w}
        </div>
      ))}
    </div>
  );
}
