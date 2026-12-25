import { useEffect, useState } from 'react';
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
  'Flask 1': 'Frasco 1',
  'Flask 2': 'Frasco 2',
};

const slotLabel = (slot: string) => SLOT_LABEL[slot] ?? slot;

const RARITY_LABEL: Record<string, string> = {
  NORMAL: 'Normal',
  MAGIC: 'Mágico',
  RARE: 'Raro',
  UNIQUE: 'Único',
  RELIC: 'Reliquia',
};

const rarityClass = (rarity: string) => rarity.toLowerCase().replace(/[^a-z]/g, '') || 'normal';

const ITEM_CDN = 'https://cdn.poe2db.tw/image/';
type IconMaps = { base: Record<string, string>; unique: Record<string, string> };
const iconCache = new Map<string, string | null>();
let sortedBases: string[] | null = null;

// Unique/relic items use their own art; everything else uses the base-type art.
// Magic item names embed the base ("Soaked Stone Charm of the Bountiful" → "Stone Charm").
function iconPath(it: GearItem, icons: IconMaps): string | null {
  const key = `${it.rarity}|${it.name}|${it.base}`;
  const cached = iconCache.get(key);
  if (cached !== undefined) return cached;
  sortedBases ??= Object.keys(icons.base).sort((a, b) => b.length - a.length);
  const name = it.name.trim();
  const base = it.base.trim();
  let out: string | null = null;
  if (it.rarity === 'UNIQUE' || it.rarity === 'RELIC') {
    out = icons.unique[name] ?? icons.base[base] ?? icons.unique[base] ?? icons.base[name] ?? null;
  } else {
    out = icons.base[base] ?? icons.base[name] ?? null;
    if (!out) {
      const match = sortedBases.find((bn) => name.includes(bn));
      out = match ? (icons.base[match] ?? null) : null;
    }
    if (!out) out = icons.unique[name] ?? null;
  }
  iconCache.set(key, out);
  return out;
}

const DOLL_SLOTS = new Set([
  'Weapon 1',
  'Weapon 2',
  'Helmet',
  'Amulet',
  'Body Armour',
  'Gloves',
  'Boots',
  'Belt',
  'Ring 1',
  'Ring 2',
  'Ring 3',
  'Flask 1',
  'Flask 2',
]);
const isCharm = (slot: string) => /^Charm \d+/.test(slot);

const slotRank = (slot: string) => {
  const m = /^Charm (\d+)$/.exec(slot);
  if (m) return 100 + Number(m[1]);
  const fixed = ['Weapon 1', 'Weapon 2', 'Helmet', 'Amulet', 'Body Armour', 'Gloves', 'Boots', 'Ring 1', 'Ring 2', 'Ring 3', 'Belt', 'Flask 1', 'Flask 2'];
  const i = fixed.indexOf(slot);
  return i < 0 ? 200 : i;
};

type TileProps = {
  item?: GearItem;
  area: string;
  selected: boolean;
  icons: IconMaps | null;
  onSelect: (slot: string) => void;
};

function GearTile({ item, area, selected, icons, onSelect }: TileProps) {
  if (!item) {
    return <span className={`gear-tile gear-tile--${area} gear-tile--ghost`} aria-hidden="true" />;
  }
  const icon = icons ? iconPath(item, icons) : null;
  const cls = [
    'gear-tile',
    `gear-tile--${area}`,
    `rar-${rarityClass(item.rarity)}`,
    item.corrupted ? 'is-corrupt' : '',
    selected ? 'is-active' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const tip = [item.name, item.base && item.base !== item.name ? item.base : '', item.spirit != null ? `+${fmtSpirit(item.spirit)} sp` : '', item.corrupted ? 'corrupto' : '']
    .filter(Boolean)
    .join(' · ');
  return (
    <button
      type="button"
      className={cls}
      data-slot={item.slot}
      onClick={() => onSelect(item.slot)}
      aria-pressed={selected}
      aria-label={`${slotLabel(item.slot)}: ${tip}`}
      title={tip}
    >
      {icons ? (
        icon ? (
          <img src={ITEM_CDN + icon} alt="" referrerPolicy="no-referrer" draggable={false} />
        ) : (
          <span className="gear-tile-fallback">{item.name}</span>
        )
      ) : null}
    </button>
  );
}

type Props = {
  equipment: GearItem[];
};

export default function GearPanel({ equipment }: Props) {
  const [selSlot, setSelSlot] = useState<string | null>(null);
  const [icons, setIcons] = useState<IconMaps | null>(null);
  const hasItems = equipment.length > 0;
  useEffect(() => {
    if (!hasItems || icons) return;
    let alive = true;
    import('../data/itemIcons.json').then((m) => {
      if (alive) setIcons(m.default as IconMaps);
    });
    return () => {
      alive = false;
    };
  }, [hasItems, icons]);
  const items = [...equipment].sort((a, b) => slotRank(a.slot) - slotRank(b.slot));
  const bySlot = new Map(items.map((it) => [it.slot, it]));
  const selected = selSlot ? bySlot.get(selSlot) ?? null : null;
  const flatSpirit = items.reduce((n, it) => n + (it.spirit ?? 0), 0);
  const runeCount = items.reduce((n, it) => n + it.runes.length, 0);
  const charms = items.filter((it) => isCharm(it.slot));
  const others = items.filter((it) => !DOLL_SLOTS.has(it.slot) && !isCharm(it.slot));
  const charmPad = Math.max(0, 3 - charms.length);
  const hasRing3 = bySlot.has('Ring 3');

  const toggle = (slot: string) => setSelSlot((cur) => (cur === slot ? null : slot));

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
        <>
          <div className="gear-doll" role="group" aria-label="Equipo equipado">
            <GearTile item={bySlot.get('Weapon 1')} area="wpn-l" selected={selected?.slot === 'Weapon 1'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Helmet')} area="helm" selected={selected?.slot === 'Helmet'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Amulet')} area="amul" selected={selected?.slot === 'Amulet'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Body Armour')} area="body" selected={selected?.slot === 'Body Armour'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Ring 1')} area="ring1" selected={selected?.slot === 'Ring 1'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Ring 2')} area="ring2" selected={selected?.slot === 'Ring 2'} icons={icons} onSelect={toggle} />
            {hasRing3 && (
              <GearTile item={bySlot.get('Ring 3')} area="ring3" selected={selected?.slot === 'Ring 3'} icons={icons} onSelect={toggle} />
            )}
            <GearTile item={bySlot.get('Gloves')} area="glov" selected={selected?.slot === 'Gloves'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Belt')} area="belt" selected={selected?.slot === 'Belt'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Boots')} area="boot" selected={selected?.slot === 'Boots'} icons={icons} onSelect={toggle} />
            <GearTile item={bySlot.get('Weapon 2')} area="wpn-r" selected={selected?.slot === 'Weapon 2'} icons={icons} onSelect={toggle} />
          </div>

          <div className="gear-doll-bottom">
            <GearTile item={bySlot.get('Flask 1')} area="flask" selected={selected?.slot === 'Flask 1'} icons={icons} onSelect={toggle} />
            <div className="gear-charms" role="group" aria-label="Charms">
              {charms.map((it) => (
                <GearTile key={it.slot} item={it} area="charm" selected={selected?.slot === it.slot} icons={icons} onSelect={toggle} />
              ))}
              {Array.from({ length: charmPad }, (_, i) => (
                <GearTile key={`charm-ghost-${i}`} area="charm" selected={false} icons={icons} onSelect={toggle} />
              ))}
            </div>
            <GearTile item={bySlot.get('Flask 2')} area="flask" selected={selected?.slot === 'Flask 2'} icons={icons} onSelect={toggle} />
          </div>

          {others.length > 0 && (
            <div className="gear-extra">
              {others.map((it) => (
                <GearTile key={it.slot} item={it} area="extra" selected={selected?.slot === it.slot} icons={icons} onSelect={toggle} />
              ))}
            </div>
          )}

          {selected ? (
            <div className={`gear-detail rar-${rarityClass(selected.rarity)}`}>
              <div className="gear-detail-head">
                <div className="gear-detail-titles">
                  <span className="gear-slot">{slotLabel(selected.slot)}</span>
                  <span className="gear-name">{selected.name}</span>
                  {selected.base && selected.base !== selected.name && <span className="gear-base">{selected.base}</span>}
                </div>
                <span className="gear-side">
                  {selected.spirit != null && (
                    <span className="gear-spirit" title="Spirit base que indica el objeto (sin contar mods ni runas)">
                      +{fmtSpirit(selected.spirit)} sp
                    </span>
                  )}
                  {selected.corrupted && (
                    <span className="gear-corrupt" title="Objeto corrupto">
                      corrupto
                    </span>
                  )}
                </span>
              </div>
              {selected.runes.length > 0 && (
                <div className="gear-runes">
                  {selected.runes.map((r, ri) => (
                    <span key={`${r}-${ri}`} className="gear-rune" title="Runa o ídolo engarzado">
                      {r}
                    </span>
                  ))}
                </div>
              )}
              <div className="gear-mods">
                <div className="gear-meta">
                  {RARITY_LABEL[selected.rarity] ?? selected.rarity}
                  {selected.spirit != null ? ` · ${fmtSpirit(selected.spirit)} Spirit en el objeto` : ''}
                  {selected.corrupted ? ' · corrupto' : ''}
                </div>
                {selected.mods.length > 0 ? (
                  <ul>
                    {selected.mods.map((m, mi) => (
                      <li key={mi}>{m}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="hint">Sin mods que mostrar.</p>
                )}
              </div>
            </div>
          ) : (
            <p className="hint gear-tap">Pulsa un objeto del equipo para ver sus mods, runas y Spirit. Las casillas vacías son huecos sin equipar.</p>
          )}
        </>
      )}
    </section>
  );
}
