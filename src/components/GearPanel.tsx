import type { GearItem } from '../lib/types';
import { fmtSpirit } from '../lib/spirit';

const SLOT_LABEL: Record<string, string> = {
  'Weapon 1': 'Arma 1',
  'Weapon 2': 'Arma 2',
  Helmet: 'Casco',
  Amulet: 'Amuleto',
  'Body Armour': 'Pecho',
  Gloves: 'Guantes',
  Boots: 'Botas',
  'Ring 1': 'Anillo 1',
  'Ring 2': 'Anillo 2',
  'Ring 3': 'Anillo 3',
  Belt: 'Cinturón',
};

const SLOT_ORDER = ['Weapon 1', 'Weapon 2', 'Helmet', 'Amulet', 'Body Armour', 'Gloves', 'Boots', 'Ring 1', 'Ring 2', 'Ring 3', 'Belt'];

const RARITY_LABEL: Record<string, string> = {
  NORMAL: 'Normal',
  MAGIC: 'Mágico',
  RARE: 'Raro',
  UNIQUE: 'Único',
  RELIC: 'Reliquia',
};

const slotRank = (slot: string) => {
  const i = SLOT_ORDER.indexOf(slot);
  return i < 0 ? SLOT_ORDER.length : i;
};

const rarityClass = (rarity: string) => rarity.toLowerCase().replace(/[^a-z]/g, '') || 'normal';

type Props = {
  equipment: GearItem[];
};

export default function GearPanel({ equipment }: Props) {
  const items = [...equipment].sort((a, b) => slotRank(a.slot) - slotRank(b.slot));
  const flatSpirit = items.reduce((n, it) => n + (it.spirit ?? 0), 0);
  const runeCount = items.reduce((n, it) => n + it.runes.length, 0);

  return (
    <section className="panel gear-panel" aria-label="Equipo actual">
      <div className="panel-head">
        <h2 className="panel-title">
          <span className="gem gem-gold" aria-hidden="true" />
          Equipo actual
        </h2>
        {items.length > 0 ? (
          <span className="panel-sub" title="Objetos equipados en tu última importación de PoB">
            {items.length === 1 ? '1 objeto' : `${items.length} objetos`}
            {flatSpirit > 0 ? ` · +${fmtSpirit(flatSpirit)} sp en objetos` : ''}
            {runeCount > 0 ? ` · ${runeCount} runas` : ''}
          </span>
        ) : (
          <span className="panel-sub">sin importar</span>
        )}
      </div>

      {items.length === 0 ? (
        <p className="hint gear-empty">
          Importa tu build de Path of Building 2 con «Importar PoB» y aquí verás el equipo que llevas: armas, armadura, joyas, runas e
          ídolos, con su Spirit y sus mods.
        </p>
      ) : (
        <ul className="gear-list">
          {items.map((it, i) => (
            <li key={`${it.slot}-${i}`}>
              <details className={`gear-item rar-${rarityClass(it.rarity)}`}>
                <summary>
                  <span className="gear-slot">{SLOT_LABEL[it.slot] ?? it.slot}</span>
                  <span className="gear-main">
                    <span className="gear-name">{it.name}</span>
                    {it.base && it.base !== it.name && <span className="gear-base">{it.base}</span>}
                    {it.runes.length > 0 && (
                      <span className="gear-runes">
                        {it.runes.map((r, ri) => (
                          <span key={`${r}-${ri}`} className="gear-rune" title="Runa o ídolo engarzado">
                            {r}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="gear-side">
                    {it.spirit != null && (
                      <span className="gear-spirit" title="Spirit base que indica el objeto (sin contar mods ni runas)">
                        +{fmtSpirit(it.spirit)} sp
                      </span>
                    )}
                    {it.corrupted && (
                      <span className="gear-corrupt" title="Objeto corrupto">
                        corrupto
                      </span>
                    )}
                    <span className="gear-chev" aria-hidden="true">
                      ▸
                    </span>
                  </span>
                </summary>
                <div className="gear-mods">
                  <div className="gear-meta">
                    {RARITY_LABEL[it.rarity] ?? it.rarity}
                    {it.spirit != null ? ` · ${fmtSpirit(it.spirit)} Spirit en el objeto` : ''}
                    {it.corrupted ? ' · corrupto' : ''}
                  </div>
                  {it.mods.length > 0 ? (
                    <ul>
                      {it.mods.map((m, mi) => (
                        <li key={mi}>{m}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="hint">Sin mods que mostrar.</p>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
