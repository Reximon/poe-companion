import beastsJson from '../data/beasts.json';
import pobBeastsJson from '../data/pobBeasts.json';
import pobIdolRunesJson from '../data/pobIdolRunes.json';
import skillsJson from '../data/spiritSkills.json';
import { fmtSpirit, maxSpirit, totals, uid } from './spirit';
import type { Beast, BeastRow, BudgetRow, BuildState, GearItem, SkillRow, SpiritSkill, SpiritSources } from './types';

const BEASTS = beastsJson as Beast[];
const SKILLS = skillsJson as SpiritSkill[];
const POB_BEASTS = pobBeastsJson as Record<string, string>;
const IDOL_RUNES = new Set<string>(pobIdolRunesJson as string[]);

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const NAME_STOP_WORDS = new Set(['the', 'of', 'a', 'an']);
const BEAST_BY_SLUG = new Map(BEASTS.map((b) => [b.slug, b]));
const BEAST_BY_NAME = new Map(BEASTS.map((b) => [norm(b.name), b]));
const BEAST_WORDS = BEASTS.map((b) => ({ beast: b, words: norm(b.name).split(' ').filter((w) => !NAME_STOP_WORDS.has(w)) }));
const SKILL_BY_SLUG = new Map(SKILLS.map((s) => [s.slug, s]));
const SKILL_BY_NAME = new Map(SKILLS.map((s) => [norm(s.name), s]));

const POB_BEATS: Record<string, string[]> = {};
for (const [id, slug] of Object.entries(POB_BEASTS)) (POB_BEATS[slug] ??= []).push(id);

// Resolves shortened or slightly different companion labels ("Eridon" → "Eridon, Champion of Sand")
// only when the words uniquely identify one catalog beast. With `prefixOnly` (gems without the
// "Companion:" prefix) the label must be a word-aligned prefix of the beast name or vice versa,
// so plain skill names such as "Comet" never land on a beast like "Verisium Comet-Spawn".
function fuzzyBeastByName(nm: string, prefixOnly = false): Beast | null {
  const q = norm(nm).split(' ').filter((w) => w !== '' && !NAME_STOP_WORDS.has(w));
  if (q.length === 0) return null;
  const hits: Beast[] = [];
  for (const { beast, words } of BEAST_WORDS) {
    let ok: boolean;
    if (prefixOnly) {
      const short = q.length <= words.length ? q : words;
      const long = q.length <= words.length ? words : q;
      ok = short.every((w, i) => long[i] === w);
    } else {
      ok = q.every((w) => words.includes(w)) || words.every((w) => q.includes(w));
    }
    if (ok) hits.push(beast);
  }
  return hits.length === 1 ? hits[0] : null;
}

export class PobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PobError';
  }
}

export type PobSummary = {
  className: string | null;
  ascendClassName: string | null;
  level: number | null;
  spiritPob: number | null;
  spiritCalc: number;
  reservedPob: number | null;
  reservedCalc: number;
  beasts: string[];
  skills: string[];
  warnings: string[];
  notes: string[];
};

export type PobImportResult = { state: BuildState; summary: PobSummary };

// ---------- share code ----------

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.length);
  new Uint8Array(buf).set(bytes);
  return buf;
}

async function inflate(bytes: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<string> {
  const stream = new Blob([toArrayBuffer(bytes)]).stream().pipeThrough(new DecompressionStream(format));
  return new Response(stream).text();
}

export async function decodePobInput(raw: string): Promise<string> {
  const trimmed = raw.trim();
  if (!trimmed) throw new PobError('Pega un código de Path of Building 2 o sube tu archivo .pob.');
  if (trimmed.startsWith('<')) return trimmed;
  const compact = trimmed.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=_-]+$/.test(compact)) {
    throw new PobError('El texto no parece un export de Path of Building 2.');
  }
  const b64 = compact.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  let bytes: Uint8Array;
  try {
    const bin = atob(padded);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch {
    throw new PobError('No se pudo decodificar el código (base64 no válido).');
  }
  try {
    return await inflate(bytes, 'deflate');
  } catch {
    try {
      return await inflate(bytes, 'deflate-raw');
    } catch {
      throw new PobError('No se pudo descomprimir el código. ¿Seguro que es un export de Path of Building 2?');
    }
  }
}

// ---------- tiny XML parser ----------

type XmlNode = { name: string; attrs: Record<string, string>; children: XmlNode[]; text: string };

const NAMED_ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decodeEntities(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return NAMED_ENTITIES[e] ?? m;
  });
}

function xmlFail(msg: string): never {
  throw new PobError(msg);
}

function parseXml(src: string): XmlNode {
  let i = 0;
  const n = src.length;
  const skipWs = () => {
    while (i < n && /\s/.test(src[i])) i++;
  };
  const skipProlog = () => {
    for (;;) {
      skipWs();
      if (src.startsWith('<?', i)) {
        const e = src.indexOf('?>', i + 2);
        if (e < 0) xmlFail('El XML del build está incompleto.');
        i = e + 2;
      } else if (src.startsWith('<!--', i)) {
        const e = src.indexOf('-->', i + 4);
        if (e < 0) xmlFail('El XML del build está incompleto.');
        i = e + 3;
      } else if (src.startsWith('<!', i)) {
        let depth = 0;
        while (i < n) {
          if (src[i] === '[') depth++;
          else if (src[i] === ']') depth--;
          else if (src[i] === '>' && depth <= 0) {
            i++;
            break;
          }
          i++;
        }
      } else break;
    }
  };

  function parseElement(): XmlNode {
    if (src[i] !== '<') xmlFail('El XML del build no es válido.');
    i++;
    const nm = /^[A-Za-z_][\w.:-]*/.exec(src.slice(i, i + 128));
    if (!nm) xmlFail('El XML del build no es válido.');
    i += nm[0].length;
    const attrs: Record<string, string> = {};
    for (;;) {
      skipWs();
      if (i >= n) xmlFail('El XML del build está incompleto.');
      if (src.startsWith('/>', i)) {
        i += 2;
        return { name: nm[0], attrs, children: [], text: '' };
      }
      if (src[i] === '>') {
        i++;
        break;
      }
      const am = /^([A-Za-z_][\w.:-]*)\s*=\s*/.exec(src.slice(i, i + 128));
      if (!am) xmlFail('El XML del build no es válido.');
      i += am[0].length;
      const q = src[i];
      if (q !== '"' && q !== "'") xmlFail('El XML del build no es válido.');
      const end = src.indexOf(q, i + 1);
      if (end < 0) xmlFail('El XML del build está incompleto.');
      attrs[am[1]] = decodeEntities(src.slice(i + 1, end));
      i = end + 1;
    }
    const node: XmlNode = { name: nm[0], attrs, children: [], text: '' };
    let text = '';
    for (;;) {
      if (i >= n) xmlFail('El XML del build está incompleto.');
      if (src.startsWith('</', i)) {
        const end = src.indexOf('>', i + 2);
        if (end < 0) xmlFail('El XML del build está incompleto.');
        i = end + 1;
        node.text = text;
        return node;
      }
      if (src.startsWith('<!--', i)) {
        const e = src.indexOf('-->', i + 4);
        if (e < 0) xmlFail('El XML del build está incompleto.');
        i = e + 3;
        continue;
      }
      if (src.startsWith('<![CDATA[', i)) {
        const e = src.indexOf(']]>', i + 9);
        if (e < 0) xmlFail('El XML del build está incompleto.');
        text += src.slice(i + 9, e);
        i = e + 3;
        continue;
      }
      if (src[i] === '<') {
        node.children.push(parseElement());
        continue;
      }
      const lt = src.indexOf('<', i);
      if (lt < 0) xmlFail('El XML del build está incompleto.');
      text += decodeEntities(src.slice(i, lt));
      i = lt;
    }
  }

  skipProlog();
  if (src[i] !== '<') xmlFail('El contenido no parece un build de Path of Building 2.');
  return parseElement();
}

function child(node: XmlNode | undefined, name: string): XmlNode | undefined {
  return node?.children.find((c) => c.name === name);
}

function kids(node: XmlNode | undefined, name: string): XmlNode[] {
  return node ? node.children.filter((c) => c.name === name) : [];
}

function num(v: string | undefined): number | null {
  if (v == null || v.trim() === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function nonEmpty(v: string | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t ? t : null;
}

// ---------- item raw parsing (mirrors PoB2 Item:ParseRaw + variant rules) ----------

type RawModLine = { text: string; bonded: boolean };

type ItemSpec = {
  rarity: string;
  label: string;
  base: string;
  spiritHeader: number | null;
  localSpirit: boolean;
  runes: string[];
  filledRunes: number;
  hasIdolRune: boolean;
  corrupted: boolean;
  mods: RawModLine[];
  unlockIdols: boolean;
  ringSlotLine: boolean;
};

function parseIdSpec(spec: string, positiveOnly = false): Set<number> {
  const ids = new Set<number>();
  for (const m of spec.matchAll(/\d+/g)) {
    const id = Number(m[0]);
    if (!positiveOnly || id > 0) ids.add(id);
  }
  return ids;
}

const ALT_SUFFIX = ['', ' Two', ' Three', ' Four', ' Five'];

function parseItem(raw: string): ItemSpec {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const implIdx = lines.findIndex((l) => /^Implicits: \d+$/.test(l));
  const header = implIdx < 0 ? lines : lines.slice(0, implIdx);
  const modSection = implIdx < 0 ? [] : lines.slice(implIdx + 1);

  let rarity = '';
  let label = '';
  let base = '';
  let spiritHeader: number | null = null;
  const runes: string[] = [];
  let corrupted = false;

  let versionList: string[] | null = null;
  let variantList: string[] | null = null;
  let baseList: string[] | null = null;
  let selectedVersion: number | null = null;
  let variant: number | null = null;
  let selectedBase: number | null = null;
  const groupSel = new Map<number, number>();
  const hasAlt = [false, false, false, false, false];
  const alt: (number | null)[] = [null, null, null, null, null];

  for (let li = 0; li < header.length; li++) {
    const line = header[li];
    if (li === 0) {
      if (line.startsWith('Rarity:')) rarity = line.slice(7).trim().toUpperCase();
      continue;
    }
    if (li === 1) {
      label = line;
      continue;
    }
    if (li === 2 && (rarity === 'RARE' || rarity === 'UNIQUE') && !line.includes(':')) {
      base = line;
      continue;
    }
    if (line.startsWith('Spirit:')) {
      const n = num(line.slice(7));
      if (n != null) spiritHeader = n;
      continue;
    }
    if (line.startsWith('Rune:')) {
      const rn = line.slice(5).trim();
      if (rn) runes.push(rn);
      continue;
    }
    const cidx = line.indexOf(':');
    if (cidx < 0) continue;
    const name = line.slice(0, cidx).trim();
    const val = line.slice(cidx + 1).trim();
    if (name === 'Version') {
      (versionList ??= []).push(val);
    } else if (name === 'Variant') {
      (variantList ??= []).push(val.replace(/^\{[^}]*\}/, ''));
    } else if (name === 'Base Variant') {
      (baseList ??= []).push(val);
      if (selectedBase == null) selectedBase = 1;
    } else if (name === 'Selected Version') {
      selectedVersion = num(val);
    } else if (name === 'Selected Variant') {
      variant = num(val);
    } else if (name === 'Selected Base Variant') {
      const n = num(val);
      if (n != null) selectedBase = n;
    } else if (name === 'Selected Variant Group') {
      const m = /^(\d+)\s*=\s*(\d+)$/.exec(val);
      if (m) groupSel.set(Number(m[1]), Number(m[2]));
    } else {
      for (let ai = 0; ai < 5; ai++) {
        if (name === 'Has Alt Variant' + ALT_SUFFIX[ai]) {
          if (val === 'true') hasAlt[ai] = true;
          break;
        }
        if (name === 'Selected Alt Variant' + ALT_SUFFIX[ai]) {
          alt[ai] = num(val);
          break;
        }
      }
    }
  }

  // group -> variantId -> eligible version ids (0 = any version); built from tagged lines like PoB does
  const variantGroups = new Map<number, Map<number, Set<number>>>();
  for (const line of lines) {
    if (!line.includes('{group:')) continue;
    const groupSpec = /\{group:([^}]*)\}/.exec(line)?.[1];
    const variantSpec = /\{variant:([^}]*)\}/.exec(line)?.[1];
    if (groupSpec == null || variantSpec == null) continue;
    const gids = parseIdSpec(groupSpec, true);
    const vids = parseIdSpec(variantSpec);
    if (vids.size === 0) continue;
    const versionSpec = /\{version:([^}]*)\}/.exec(line)?.[1];
    const verIds = versionSpec != null ? parseIdSpec(versionSpec) : null;
    for (const g of gids) {
      let gmap = variantGroups.get(g);
      if (!gmap) {
        gmap = new Map();
        variantGroups.set(g, gmap);
      }
      for (const v of vids) {
        if (!variantList || v < 1 || v > variantList.length) continue;
        let vs = gmap.get(v);
        if (!vs) {
          vs = new Set();
          gmap.set(v, vs);
        }
        if (verIds) {
          for (const ver of verIds) if (versionList && ver >= 1 && ver <= versionList.length) vs.add(ver);
        } else vs.add(0);
      }
    }
  }

  const hasVariantGroups = variantGroups.size > 0;
  const hasIndependentVariants = versionList != null && variantList != null && !hasVariantGroups;
  const usesVersionedOrGrouped = versionList != null || hasVariantGroups;
  const clampIdx = (v: number, len: number) => Math.max(1, Math.min(len, v));
  const eligible = (g: number, v: number): boolean => {
    const vs = variantGroups.get(g)?.get(v);
    if (!vs) return false;
    return vs.has(0) || (selectedVersion != null && vs.has(selectedVersion));
  };
  const variantOptions = (g: number): number[] => {
    const out: number[] = [];
    const len = variantList ? variantList.length : 0;
    for (let v = 1; v <= len; v++) if (eligible(g, v)) out.push(v);
    return out;
  };

  if (usesVersionedOrGrouped) {
    selectedVersion = versionList && versionList.length > 0 ? clampIdx(selectedVersion ?? versionList.length, versionList.length) : null;
    if (hasIndependentVariants && variantList) variant = clampIdx(variant ?? variantList.length, variantList.length);
    for (const g of [...groupSel.keys()]) if (!variantGroups.has(g)) groupSel.delete(g);
    const used = new Set<number>();
    const needs: number[] = [];
    for (const g of [...variantGroups.keys()].sort((a, b) => a - b)) {
      if (variantOptions(g).length === 0) continue;
      const sel = groupSel.get(g);
      if (sel != null && eligible(g, sel) && !used.has(sel)) used.add(sel);
      else needs.push(g);
    }
    for (const g of needs) {
      const pick = variantOptions(g).find((v) => !used.has(v));
      if (pick != null) {
        groupSel.set(g, pick);
        used.add(pick);
      } else groupSel.delete(g);
    }
  }
  if (variantList && !hasVariantGroups) variant = clampIdx(variant ?? variantList.length, variantList.length);
  for (let ai = 0; ai < 5; ai++) {
    if (hasAlt[ai] && variantList) alt[ai] = clampIdx(alt[ai] ?? variantList.length, variantList.length);
  }

  const specOf = (m: RegExpExecArray | null): Set<number> | null => (m ? parseIdSpec(m[1]) : null);
  const lineVariantOk = (line: string, text: string): boolean => {
    const vl = specOf(/\{variant:([^}]*)\}/.exec(line));
    const vers = specOf(/\{version:([^}]*)\}/.exec(line));
    const grpRaw = /\{group:([^}]*)\}/.exec(line);
    const grp = grpRaw ? parseIdSpec(grpRaw[1], true) : null;
    const base = specOf(/\{base:([^}]*)\}/.exec(line));
    if (usesVersionedOrGrouped) {
      if (vers && (!selectedVersion || !vers.has(selectedVersion))) return false;
      if (base && (!selectedBase || !base.has(selectedBase))) return false;
      if (grp) {
        if (!vl || text === '') return false;
        for (const g of grp) {
          const sel = groupSel.get(g);
          if (sel != null && vl.has(sel)) return true;
        }
        return false;
      }
      if (!hasIndependentVariants) return !vl;
    } else if (baseList && base && !base.has(selectedBase ?? 1)) {
      return false;
    }
    if (!vl) return true;
    if (variant != null && vl.has(variant)) return true;
    for (let ai = 0; ai < 5; ai++) {
      const a = alt[ai];
      if (hasAlt[ai] && a != null && vl.has(a)) return true;
    }
    return false;
  };

  const mods: RawModLine[] = [];
  let unlockIdols = false;
  let ringSlotLine = false;
  for (const rawLine of modSection) {
    let s = rawLine;
    let disabled = false;
    while (s.startsWith('{')) {
      const m = /^\{([a-zA-Z]+)(?::([^}]*))?\}/.exec(s);
      if (!m) break;
      s = s.slice(m[0].length);
      if (m[1] === 'disabled') disabled = true;
    }
    s = s.trim();
    if (disabled || !s) continue;
    if (s === 'Corrupted' || s === 'Twice Corrupted') {
      corrupted = true;
      continue;
    }
    if (s === 'Mirrored' || s === 'Sanctified') continue;
    let bonded = false;
    const bm = /^Bonded:\s*(.*)$/.exec(s);
    if (bm) {
      bonded = true;
      s = bm[1].trim();
    }
    if (!s) continue;
    if (!lineVariantOk(rawLine, s)) continue;
    if (!bonded) {
      if (/^(?:Other Idols socketed in this item gain the benefits of their Bonded modifiers|Idols socketed in this item gain the benefits of their Bonded modifiers)$/i.test(s)) {
        unlockIdols = true;
        continue;
      }
      if (/^\+1 Ring Slot$/i.test(s)) ringSlotLine = true;
    }
    mods.push({ text: s, bonded });
  }

  return {
    rarity,
    label: label || rarity || 'objeto',
    base: base || label || rarity || 'objeto',
    spiritHeader,
    localSpirit: spiritHeader != null,
    runes,
    filledRunes: runes.filter((r) => r !== 'None').length,
    hasIdolRune: runes.some((r) => IDOL_RUNES.has(r)),
    corrupted,
    mods,
    unlockIdols,
    ringSlotLine,
  };
}

// ---------- tree tables (PoE2 1.0 passive tree, ids verified against PoB2) ----------

const TREE_FLAT: Record<number, number> = { 14354: 30, 46213: 30, 55625: 40, 5733: 10, 7753: 10 };
const TREE_INC: Record<number, number> = { 18262: 10, 29162: 8, 42017: -25, 54814: 4 };
const TREE_EFF_ALL: Record<number, number> = { 2745: 5, 41753: 5, 46171: 2, 49107: 2, 54562: 2, 37778: -20 };
const TREE_EFF_COMPANION: Record<number, number> = { 44699: 8 };

const NODE_EASY_GOING = 10315;
const NODE_TRUSTED_KINSHIP = 41861;
const NODE_IDOLATRY = 56489;
const NODE_UTULA = 22908;
const NODE_LORD_OF_THE_WILDS = 61942;
const NODE_EMBRACE_THE_NIGHT = 14793;
const NODE_LEAD_ME_THROUGH_GRACE = 8143;
const NODE_BONDED = 42253;
const NODE_RING_3 = 34785;
const NODE_RUNIC_MERIDIANS = 39552;

const WARN_NODES: Record<number, string> = {
  16204: 'Sacred Flow (+40 Spirit por hueco de charm vacío)',
  46644: "Beidat's Will (+1 Spirit por 25 de vida máxima y reserva 33% de vida)",
  45202: 'Ancestral Bond (tótems reservan 75 Spirit cada uno)',
  52971: 'The Soul Meridian (+10% eficiencia de reserva de skills non-Minion)',
  15044: 'A Solid Plan (buffs persistentes 50% less reservation)',
};
const META_EFF_NODES: Record<number, number> = { 42245: 20, 63236: 50, 51105: 10 };
const HERALD_EFF_NODES: Record<number, number> = { 178: 8, 3921: 20, 8157: 8, 22188: 6, 31898: 6, 35284: 6, 38763: 6, 60480: 8 };
const MINION_EFF_NODES: Record<number, number> = { 33240: 12, 46365: -25, 37778: 40 };

// ---------- importer ----------

type GemInfo = {
  nameSpec: string;
  skillId: string;
  gemId: string;
  variantId: string;
  skillMinion: string;
  enabled: boolean;
};

type GroupInfo = { enabled: boolean; setFlags: [boolean, boolean, boolean]; gems: GemInfo[] };

type FlatBucket = 'armour' | 'amulet' | 'sceptre' | 'other';

const WEAPON_SLOT_SETS: Record<string, { set: number; canonical: string }> = {
  'Weapon 1': { set: 1, canonical: 'Weapon 1' },
  'Weapon 2': { set: 1, canonical: 'Weapon 2' },
  'Weapon 1 Swap': { set: 2, canonical: 'Weapon 1' },
  'Weapon 2 Swap': { set: 2, canonical: 'Weapon 2' },
  'Weapon 1 Set 3': { set: 3, canonical: 'Weapon 1' },
  'Weapon 2 Set 3': { set: 3, canonical: 'Weapon 2' },
};

function flatBucket(canonSlot: string): FlatBucket {
  if (canonSlot === 'Body Armour') return 'armour';
  if (canonSlot === 'Amulet') return 'amulet';
  if (canonSlot === 'Weapon 1' || canonSlot === 'Weapon 2') return 'sceptre';
  return 'other';
}

function loadWeaponSet(node: XmlNode): number {
  const ws = num(node.attrs.weaponSet);
  if (ws != null && ws >= 1) return Math.min(3, Math.round(ws));
  return node.attrs.useSecondWeaponSet === 'true' ? 2 : 1;
}

export async function importPob(raw: string): Promise<PobImportResult> {
  const xml = await decodePobInput(raw);
  const root = parseXml(xml);
  if (root.name === 'PathOfBuilding') {
    throw new PobError('Ese build es de Path of Building 1 (Path of Exile 1). Aquí solo se importan builds de Path of Building 2 (Path of Exile 2).');
  }
  if (root.name !== 'PathOfBuilding2') {
    throw new PobError('El contenido no parece un build de Path of Building 2.');
  }
  const buildNode = child(root, 'Build');
  const skillsNode = child(root, 'Skills');
  const itemsNode = child(root, 'Items');
  if (!buildNode || !skillsNode || !itemsNode) {
    throw new PobError('Al build le faltan secciones (Build, Skills o Items).');
  }

  const warnings: string[] = [];
  const notes: string[] = [];
  const warnSet = new Set<string>();
  const noteSet = new Set<string>();
  const addWarn = (w: string) => {
    if (!warnSet.has(w)) {
      warnSet.add(w);
      warnings.push(w);
    }
  };
  const addNote = (t: string) => {
    if (!noteSet.has(t)) {
      noteSet.add(t);
      notes.push(t);
    }
  };

  const className = nonEmpty(buildNode.attrs.className);
  const ascendClassName = nonEmpty(buildNode.attrs.ascendClassName);
  const levelFloat = num(buildNode.attrs.level);
  const charLevel = Math.max(1, Math.min(100, Math.round(levelFloat ?? 1)));
  const round2 = (x: number) => Math.round(x * 100) / 100;

  // --- skills: active skill set and socket groups ---
  const activeSkillSetId = num(skillsNode.attrs.activeSkillSet) ?? 1;
  const skillSets = kids(skillsNode, 'SkillSet');
  let groupNodes: XmlNode[];
  if (skillSets.length > 0) {
    const chosen = skillSets.find((s) => num(s.attrs.id) === activeSkillSetId) ?? skillSets[0];
    groupNodes = kids(chosen, 'Skill');
  } else {
    groupNodes = kids(skillsNode, 'Skill');
  }
  const groups: GroupInfo[] = [];
  for (const g of groupNodes) {
    if (g.attrs.removed === 'true') continue;
    const enabled = g.attrs.active === 'true' || g.attrs.enabled === 'true';
    const setFlags: [boolean, boolean, boolean] = [g.attrs.set1 !== 'false', g.attrs.set2 !== 'false', g.attrs.set3 !== 'false'];
    const gems: GemInfo[] = kids(g, 'Gem').map((gem) => ({
      nameSpec: (gem.attrs.nameSpec ?? '').trim(),
      skillId: gem.attrs.skillId ?? '',
      gemId: gem.attrs.gemId ?? '',
      variantId: gem.attrs.variantId ?? '',
      skillMinion: gem.attrs.skillMinion ?? '',
      enabled: gem.attrs.enabled === undefined ? true : gem.attrs.enabled === 'true',
    }));
    groups.push({ enabled, setFlags, gems });
  }

  // --- items: active item set ---
  const itemRawById = new Map<string, string>();
  for (const it of kids(itemsNode, 'Item')) {
    const id = it.attrs.id;
    if (id != null) itemRawById.set(id, it.text);
  }
  type SlotEntry = { name: string; itemId: number };
  const itemSets = kids(itemsNode, 'ItemSet').map((node) => ({
    id: num(node.attrs.id) ?? 0,
    weaponSet: loadWeaponSet(node),
    slots: kids(node, 'Slot').map((s) => ({ name: s.attrs.name ?? '', itemId: num(s.attrs.itemId) ?? 0 })),
    runeSlots: kids(node, 'RuneSlot').map((r) => ({ name: r.attrs.slotName ?? '', rune: r.attrs.runeName ?? 'None' })),
  }));
  const activeItemSetId = num(itemsNode.attrs.activeItemSet);
  const activeSet = itemSets.find((s) => s.id === activeItemSetId) ?? itemSets[0];
  const activeSetSlots: SlotEntry[] = activeSet
    ? activeSet.slots
    : kids(itemsNode, 'Slot').map((s) => ({ name: s.attrs.name ?? '', itemId: num(s.attrs.itemId) ?? 0 }));
  const activeSetRuneSlots = activeSet ? activeSet.runeSlots : [];
  const itemSetWeaponSet = activeSet ? activeSet.weaponSet : loadWeaponSet(itemsNode);

  // active weapon set = weapon set of the main socket group (PoB: GetSocketGroupWeaponSet)
  const mainIdxRaw = num(buildNode.attrs.mainSocketGroup) ?? num(buildNode.attrs.mainSkillIndex) ?? 1;
  const mainGroup = groups[Math.min(Math.max(1, Math.round(mainIdxRaw)), Math.max(1, groups.length)) - 1];
  const getGroupWeaponSet = (group: GroupInfo | undefined): number => {
    if (!group || group.setFlags[itemSetWeaponSet - 1]) return itemSetWeaponSet;
    for (let s = 0; s < 3; s++) if (group.setFlags[s]) return s + 1;
    return itemSetWeaponSet;
  };
  const activeWeaponSet = getGroupWeaponSet(mainGroup);

  // --- tree ---
  const treeNode = child(root, 'Tree');
  let specNode: XmlNode | undefined;
  if (treeNode) {
    if (treeNode.attrs.nodes !== undefined) {
      specNode = treeNode; // legacy: <Tree nodes="...">
    } else {
      const specs = kids(treeNode, 'Spec');
      const activeSpec = num(treeNode.attrs.activeSpec) ?? 1;
      specNode = specs[activeSpec - 1] ?? specs[0];
    }
  }
  const activeNodes = new Set<number>();
  if (specNode) {
    const wsMode = new Map<number, number>();
    for (const c of specNode.children) {
      const m = /^WeaponSet(\d)$/.exec(c.name);
      if (m) for (const idm of (c.attrs.nodes ?? '').matchAll(/\d+/g)) wsMode.set(Number(idm[0]), Number(m[1]));
    }
    for (const idm of (specNode.attrs.nodes ?? '').matchAll(/\d+/g)) {
      const id = Number(idm[0]);
      const mode = wsMode.get(id);
      if (mode === undefined || mode === activeWeaponSet) activeNodes.add(id);
    }
  } else {
    addWarn('El build no trae árbol de pasivas: se usan 100 de Spirit de campaña y nada más.');
  }
  const has = (id: number) => activeNodes.has(id);

  // --- equipped items (active item set + active weapon set, Ring 3 gated) ---
  type Equipped = { slot: string; canon: string; item: ItemSpec };
  const equippedRaw: Equipped[] = [];
  for (const s of activeSetSlots) {
    const w = WEAPON_SLOT_SETS[s.name];
    if (w && w.set !== activeWeaponSet) continue;
    if (s.name.startsWith("Prospero's Coin")) continue;
    if (!s.itemId) continue;
    const rawText = itemRawById.get(String(s.itemId));
    if (rawText == null) continue;
    equippedRaw.push({ slot: s.name, canon: w ? w.canonical : s.name, item: parseItem(rawText) });
  }
  const ring3Allowed = has(NODE_RING_3) || equippedRaw.some((e) => e.item.ringSlotLine);
  const equipped = equippedRaw.filter((e) => e.slot !== 'Ring 3' || ring3Allowed);
  const equipment: GearItem[] = equipped.map((e) => ({
    slot: e.canon,
    name: e.item.label,
    base: e.item.base,
    rarity: e.item.rarity,
    spirit: e.item.spiritHeader,
    runes: e.item.runes.filter((r) => r !== 'None'),
    corrupted: e.item.corrupted,
    mods: e.item.mods.map((m) => (m.bonded ? `Bonded: ${m.text}` : m.text)),
  }));

  const idolsInEquipment = equipped.reduce((acc, e) => acc + e.item.runes.filter((r) => IDOL_RUNES.has(r)).length, 0);
  const corruptedItems = equipped.filter((e) => e.item.corrupted).length;
  const body = equipped.find((e) => e.canon === 'Body Armour');
  const bodyNormal = body?.item.rarity === 'NORMAL';

  const sources: SpiritSources = { campaign: 100, armour: 0, amulet: 0, sceptre: 0, other: 0, inc: 0 };
  const eff = { idols: 0, easyGoing: false, trustedKinship: false, companionInc: 0, nonCompanionInc: 0 };
  let yriel = false;
  let sylvan = false;
  let zeroSpirit = false;
  const grantedSkills: { from: string; name: string }[] = [];

  const addFlat = (bucket: FlatBucket, n: number) => {
    if (bucket === 'armour') sources.armour += n;
    else if (bucket === 'amulet') sources.amulet += n;
    else if (bucket === 'sceptre') sources.sceptre += n;
    else sources.other += n;
  };
  const effValue = (m: RegExpExecArray) => (m[2] === 'reduced' ? -Number(m[1]) : Number(m[1]));

  // --- tree aggregates ---
  let flatTree = 0;
  let incTree = 0;
  let effAllTree = 0;
  let effCompTree = 0;
  for (const [k, v] of Object.entries(TREE_FLAT)) if (has(Number(k))) flatTree += v;
  for (const [k, v] of Object.entries(TREE_INC)) if (has(Number(k))) incTree += v;
  for (const [k, v] of Object.entries(TREE_EFF_ALL)) if (has(Number(k))) effAllTree += v;
  for (const [k, v] of Object.entries(TREE_EFF_COMPANION)) if (has(Number(k))) effCompTree += v;
  sources.other += flatTree;
  sources.inc += incTree;
  eff.companionInc += effAllTree + effCompTree;
  eff.nonCompanionInc += effAllTree;
  eff.easyGoing = has(NODE_EASY_GOING);
  eff.trustedKinship = has(NODE_TRUSTED_KINSHIP);

  const unmodeled: string[] = [];
  for (const [k, label] of Object.entries(WARN_NODES)) if (has(Number(k))) unmodeled.push(label);
  if (unmodeled.length > 0) addWarn(`Nodos del árbol sin modelar (revísalos a mano): ${unmodeled.join('; ')}.`);

  const metaSum: string[] = [];
  const heraldSum: string[] = [];
  const minionSum: string[] = [];
  for (const [k, v] of Object.entries(META_EFF_NODES)) if (has(Number(k))) metaSum.push(`${v}% Meta (${k})`);
  for (const [k, v] of Object.entries(HERALD_EFF_NODES)) if (has(Number(k))) heraldSum.push(`${v}% Herald (${k})`);
  for (const [k, v] of Object.entries(MINION_EFF_NODES)) if (has(Number(k))) minionSum.push(`${v}% Minion (${k})`);

  // --- items pass ---
  const grace = has(NODE_LEAD_ME_THROUGH_GRACE);
  const canUseBonded = has(NODE_BONDED);
  for (const e of equipped) {
    const it = e.item;
    const bucket = flatBucket(e.canon);
    const useBonded = canUseBonded || (it.unlockIdols && it.hasIdolRune);
    if (it.spiritHeader != null && !grace) addFlat(bucket, it.spiritHeader);
    for (const m of it.mods) {
      if (m.bonded && !useBonded) continue;
      const text = m.text;
      let mm: RegExpExecArray | null;
      if ((mm = /^\+(\d+) to Spirit$/.exec(text))) {
        if (!it.localSpirit && !grace) addFlat(bucket, Number(mm[1]));
        continue;
      }
      if ((mm = /^\+?(\d+)% increased Spirit$/.exec(text))) {
        if (!it.localSpirit) sources.inc += Number(mm[1]);
        continue;
      }
      if ((mm = /^\+?(\d+)% reduced Spirit$/.exec(text))) {
        if (!it.localSpirit) sources.inc -= Number(mm[1]);
        continue;
      }
      if ((mm = /^([+-]?\d+) to Spirit per (\d+) Levels?$/.exec(text))) {
        const per = Number(mm[2]);
        if (!grace && per > 0) sources.other += Math.floor(charLevel / per) * Number(mm[1]);
        continue;
      }
      if ((mm = /^\+(\d+) to Spirit per Idol socketed in your Equipment$/.exec(text))) {
        if (!grace) sources.other += Number(mm[1]) * idolsInEquipment;
        continue;
      }
      if ((mm = /^\+(\d+) to Spirit per Socket filled$/.exec(text))) {
        if (!grace) sources.other += Number(mm[1]) * it.filledRunes;
        continue;
      }
      if ((mm = /^\+?(\d+(?:\.\d+)?)% increased Spirit for each Corrupted Item Equipped$/.exec(text))) {
        sources.inc += Number(mm[1]) * corruptedItems;
        continue;
      }
      if ((mm = /^\+?(\d+(?:\.\d+)?)% (increased|reduced) (?:Spirit )?Reservation Efficiency of Companion Skills$/.exec(text))) {
        eff.companionInc += effValue(mm);
        continue;
      }
      if ((mm = /^\+?(\d+(?:\.\d+)?)% (increased|reduced) (?:Spirit )?Reservation Efficiency of non-Companion Skills$/.exec(text))) {
        eff.nonCompanionInc += effValue(mm);
        continue;
      }
      if ((mm = /^\+?(\d+(?:\.\d+)?)% (increased|reduced) (?:Spirit )?Reservation Efficiency(?: of Skills)?$/.exec(text))) {
        const v = effValue(mm);
        eff.companionInc += v;
        eff.nonCompanionInc += v;
        continue;
      }
      if (/^You can have two Companions of different types$/i.test(text)) {
        yriel = true;
        continue;
      }
      if (/^You can have any number of Companions of different types$/i.test(text)) {
        sylvan = true;
        continue;
      }
      if (/^You have no Spirit$/i.test(text)) {
        if (!zeroSpirit) addWarn(`«${it.label}»: "You have no Spirit" deja tu Spirit máximo a 0.`);
        zeroSpirit = true;
        continue;
      }
      if (/^Has No Spirit$/i.test(text)) continue;
      if ((mm = /^Grants Skill: (?:Level (?:\(\d+(?:-\d+)?\)|\d+)\s+)?(.+)$/i.exec(text))) {
        grantedSkills.push({ from: it.label, name: mm[1].trim() });
        continue;
      }
      if (/reservation efficiency/i.test(text)) {
        addWarn(`${it.label}: «${text}» (eficiencia no modelada).`);
        continue;
      }
      if (/\bspirit\b/i.test(text) && !/\bper \d+(?:\.\d+)? (?:un)?reserved spirit\b/i.test(text) && !/\bper \d+(?:\.\d+)? spirit\b/i.test(text)) {
        addWarn(`${it.label}: «${text}» (no modelado).`);
      }
    }
  }

  // --- tree effects that touch items / global Spirit ---
  if (has(NODE_UTULA)) {
    if (bodyNormal) sources.inc += 30;
    else addWarn('Tribute to Utula: tu armadura de cuerpo no es de rareza NORMAL, así que no da el 30% increased Spirit.');
  }
  if (has(NODE_IDOLATRY)) {
    eff.idols = Math.min(20, idolsInEquipment);
  } else if (idolsInEquipment > 0) {
    addWarn(`Llevas ${idolsInEquipment} ídolo(s) equipados sin Idolatría asignada: no dan eficiencia de reserva.`);
  }
  if (has(NODE_LORD_OF_THE_WILDS)) {
    sources.inc = (0.5 * (1 + sources.inc / 100) - 1) * 100;
    eff.nonCompanionInc -= 50;
    addWarn('Lord of the Wilds: 50% less Spirit aplicado. El "50% less Reservation Efficiency" de skills non-Minion se aproxima como −50% a las skills no companion (también afecta a skills de Minion no companion).');
  }
  if (has(NODE_EMBRACE_THE_NIGHT) && !zeroSpirit) {
    zeroSpirit = true;
    addWarn('Embrace the Night: "You have no Spirit" deja tu Spirit máximo a 0.');
  }
  if (has(NODE_RUNIC_MERIDIANS)) {
    const bodyRunes = activeSetRuneSlots.filter((r) => r.rune && r.rune !== 'None');
    if (bodyRunes.length > 0) {
      addWarn(`Runas en el cuerpo (Runic Meridians) sin modelar: ${bodyRunes.map((r) => r.rune).join(', ')}.`);
    }
  }

  // --- companion / skill rows ---
  const rows: BudgetRow[] = [];
  const beastRowsBySlug = new Map<string, BeastRow>();
  const skillRowsBySlug = new Map<string, SkillRow>();
  const consumedBeastIds = new Set<string>();
  const beastIds = kids(buildNode, 'BeastCompanion')
    .map((b) => b.attrs.id ?? '')
    .filter((id) => id !== '');

  const consumeSlug = (slug: string, id: string) => {
    consumedBeastIds.add(id);
    for (const other of POB_BEATS[slug] ?? []) consumedBeastIds.add(other);
  };
  const resolveBeast = (gem: GemInfo): Beast | null => {
    const byId = (id: string): Beast | null => {
      const slug = id ? POB_BEASTS[id] : undefined;
      return slug ? (BEAST_BY_SLUG.get(slug) ?? null) : null;
    };
    if (gem.skillMinion) {
      const b = byId(gem.skillMinion);
      if (b) {
        consumeSlug(b.slug, gem.skillMinion);
        return b;
      }
    }
    const nm = norm(gem.nameSpec.replace(/^(?:Tamed Companion|Companion)\s*:?\s*/i, ''));
    if (nm) {
      const b = BEAST_BY_NAME.get(nm) ?? fuzzyBeastByName(nm);
      if (b) {
        consumeSlug(b.slug, '');
        return b;
      }
    }
    for (const id of beastIds) {
      if (consumedBeastIds.has(id)) continue;
      const b = byId(id);
      if (b) {
        consumeSlug(b.slug, id);
        return b;
      }
    }
    return null;
  };
  const pushBeastRow = (beast: Beast, enabled: boolean) => {
    const existing = beastRowsBySlug.get(beast.slug);
    if (existing) {
      if (enabled && !existing.enabled) existing.enabled = true;
      return;
    }
    const row: BeastRow = { uid: uid(), kind: 'beast', slug: beast.slug, name: beast.name, pct: beast.pct, enabled };
    beastRowsBySlug.set(beast.slug, row);
    rows.push(row);
  };
  const pushSkillRow = (sk: SpiritSkill, enabled: boolean) => {
    const existing = skillRowsBySlug.get(sk.slug);
    if (existing) {
      if (enabled && !existing.enabled) existing.enabled = true;
      return;
    }
    const row: SkillRow = {
      uid: uid(),
      kind: 'skill',
      slug: sk.slug,
      name: sk.name,
      cat: sk.cat,
      icon: sk.icon,
      baseCost: sk.cost ?? 0,
      needsCost: sk.cost === null,
      enabled,
    };
    skillRowsBySlug.set(sk.slug, row);
    rows.push(row);
  };

  for (const g of groups) {
    for (const gem of g.gems) {
      const enabled = g.enabled && gem.enabled;
      const ns = gem.nameSpec;
      if (gem.gemId.endsWith('SkillGemTameBeast') || gem.variantId === 'TameBeast' || gem.skillId === 'TameBeastPlayer' || /^Tame Beast$/i.test(ns)) {
        continue;
      }
      if (
        gem.gemId === 'Metadata/Items/Gems/SkillGemSoulCrystal' ||
        gem.variantId === 'SoulCrystal' ||
        gem.skillId === 'SoulCrystalPlayer' ||
        /^Soul Crystal(?:\s*:|\s*$)/i.test(ns)
      ) {
        addWarn(`Soul Crystal${/:/i.test(ns) ? ` (${ns.split(':').slice(1).join(':').trim()})` : ''}: no modelado; añádelo a mano si reserva Spirit.`);
        continue;
      }
      const isBeastGem =
        gem.gemId === 'Metadata/Items/Gems/SkillGemSummonBeast' ||
        gem.variantId === 'SummonBeast' ||
        gem.skillId === 'SummonBeastPlayer' ||
        /^Companion\s*:/i.test(ns) ||
        /^Tamed Companion$/i.test(ns);
      if (isBeastGem) {
        const beast = resolveBeast(gem);
        if (beast) {
          pushBeastRow(beast, enabled);
        } else {
          const fallback = SKILL_BY_SLUG.get('Summon_Companion');
          const rawLabel = ns.replace(/^(?:Tamed Companion|Companion)\s*:?\s*/i, '').trim();
          addWarn(`No se reconoce el companion «${rawLabel || 'sin nombre'}»; se añade como Summon Companion (100 sp) para que lo ajustes.`);
          if (fallback) pushSkillRow(fallback, enabled);
        }
        continue;
      }
      const sk = SKILL_BY_NAME.get(norm(ns));
      if (sk) {
        pushSkillRow(sk, enabled);
        continue;
      }
      const namedBeast = BEAST_BY_NAME.get(norm(ns)) ?? fuzzyBeastByName(ns, true);
      if (namedBeast) pushBeastRow(namedBeast, enabled);
    }
  }

  const presentSlugs = new Set(rows.map((r) => r.slug));
  for (const gs of grantedSkills) {
    const sk = SKILL_BY_NAME.get(norm(gs.name));
    if (sk && !presentSlugs.has(sk.slug)) {
      addWarn(`«${gs.from}» concede ${sk.name}: no se añade sola; añádela a mano si reserva Spirit.`);
    }
  }

  // --- sources / efficiency finalisation ---
  if (zeroSpirit) {
    sources.campaign = 0;
    sources.armour = 0;
    sources.amulet = 0;
    sources.sceptre = 0;
    sources.other = 0;
    sources.inc = 0;
    addNote('Spirit máximo a 0 por "You have no Spirit".');
  } else {
    sources.inc = round2(sources.inc);
    sources.campaign = 100;
  }
  sources.armour = Math.max(0, Math.round(sources.armour));
  sources.amulet = Math.max(0, Math.round(sources.amulet));
  sources.sceptre = Math.max(0, Math.round(sources.sceptre));
  sources.other = Math.max(0, Math.round(sources.other));

  const efficiency: BuildState['efficiency'] = {
    idols: Math.max(0, Math.min(20, Math.round(eff.idols))),
    easyGoing: eff.easyGoing,
    trustedKinship: eff.trustedKinship,
    companionInc: Math.max(-100, Math.min(300, round2(eff.companionInc))),
    nonCompanionInc: Math.max(-100, Math.min(300, round2(eff.nonCompanionInc))),
  };

  // --- reconcile Spirit max with PoB's saved output ---
  const playerStats = kids(buildNode, 'PlayerStat');
  const statNum = (name: string): number | null => num(playerStats.find((n) => n.attrs.stat === name)?.attrs.value);
  const spiritPob = statNum('Spirit');
  const unreservedPob = statNum('SpiritUnreserved');
  const inc = sources.inc;
  const calcFromBase = (b: number) => Math.max(0, Math.floor(b * (1 + inc / 100) + 0.5));
  if (grace) {
    addNote('Lead me through Grace: no se suma el Spirit de objetos; el Spirit derivado de ES/evasión y lo no identificado se cuadra en «Otros».');
  }
  let spiritCalc = maxSpirit(sources);
  if (spiritPob != null && spiritPob !== spiritCalc) {
    const factor = 1 + inc / 100;
    const base = sources.campaign + sources.armour + sources.amulet + sources.sceptre + sources.other;
    const guess = factor > 0 ? Math.round(spiritPob / factor) : base;
    let found: number | null = null;
    for (const d of [0, -1, 1, -2, 2, -3, 3]) {
      const b = guess + d;
      if (b >= 0 && calcFromBase(b) === spiritPob) {
        found = b;
        break;
      }
    }
    if (found != null) {
      const delta = found - base;
      if (sources.other + delta >= 0) {
        sources.other += delta;
        if (delta !== 0) addNote(`${delta > 0 ? '+' : ''}${delta} sp en «Otros» (no identificado) para cuadrar con PoB (${fmtSpirit(spiritPob)} sp).`);
      }
    }
    spiritCalc = maxSpirit(sources);
    if (spiritCalc !== spiritPob) {
      addWarn(`En PoB el Spirit máximo es ${fmtSpirit(spiritPob)} y aquí sale ${fmtSpirit(spiritCalc)}; revisa mods de Spirit no modelados.`);
    }
  }

  const state: BuildState = { sources, efficiency, yriel, sylvan, rows, equipment };
  const reservedCalc = totals(state).reserved;
  const reservedPob = spiritPob != null ? (unreservedPob != null ? spiritPob - unreservedPob : 0) : null;
  if (reservedPob != null) {
    const enabledCount = rows.filter((r) => r.enabled).length;
    const tol = 1 + enabledCount;
    if (Math.abs(reservedPob - reservedCalc) > tol) {
      addWarn(`En PoB reservas ${fmtSpirit(reservedPob)} sp y aquí salen ${fmtSpirit(reservedCalc)} sp; revisa skills, costes «a confirmar» o eficiencias no modeladas.`);
    }
  }

  const summary: PobSummary = {
    className,
    ascendClassName,
    level: levelFloat != null ? Math.round(levelFloat) : null,
    spiritPob,
    spiritCalc,
    reservedPob,
    reservedCalc,
    beasts: rows.filter((r): r is BeastRow => r.kind === 'beast').map((r) => r.name),
    skills: rows
      .filter((r): r is SkillRow => r.kind === 'skill')
      .map((r) => `${r.name} (${r.needsCost ? 'coste a confirmar' : `${r.baseCost} sp`})${r.enabled ? '' : ' · apagada'}`),
    warnings,
    notes,
  };
  return { state, summary };
}
