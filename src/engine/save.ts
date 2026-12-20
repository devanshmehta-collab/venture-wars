import type { GameState } from './types';
import { SAVE_VERSION, migrateLegacy, totalPitches } from './game';
import { netWorth, PLAYER } from './ledger';

const PREFIX = 'venturewars:v2:';
/** Saves from the original 10-year game. They are never modified or deleted; importing copies them into the new format. */
const LEGACY = 'venturewars:v1:';
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type Slot = (typeof SLOTS)[number];
export interface SaveMeta { slot: Slot; name: string; year: number; pitch: number; total: number; netWorth: number; difficulty: string; archetype: string; phase: string; mode: string; savedAt: number }

const store = (): Storage | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};
export const serialize = (s: GameState) => JSON.stringify(s);
export function deserialize(txt: string): GameState | null {
  try {
    const s = JSON.parse(txt);
    if (!s || !s.investors || !s.companies) return null;
    if (s.version === SAVE_VERSION) return s as GameState;
    if (s.version === 1) return migrateLegacy(s);
    return null;
  } catch { return null; }
}
export function saveGame(slot: Slot, s: GameState): boolean {
  const st = store();
  if (!st) return false;
  try {
    const meta: SaveMeta = { slot, name: s.player.name, year: s.year, pitch: s.pitchNo, total: totalPitches(s), netWorth: netWorth(s, PLAYER), difficulty: s.difficulty, archetype: s.archetype, phase: s.phase, mode: s.mode, savedAt: Date.now() };
    st.setItem(PREFIX + slot, serialize(s));
    st.setItem(PREFIX + slot + ':meta', JSON.stringify(meta));
    return true;
  } catch { return false; }
}
export function loadGame(slot: Slot): GameState | null {
  const st = store();
  const txt = st?.getItem(PREFIX + slot);
  return txt ? deserialize(txt) : null;
}
export function listSaves(): SaveMeta[] {
  const st = store();
  if (!st) return [];
  const out: SaveMeta[] = [];
  for (const slot of SLOTS) {
    const m = st.getItem(PREFIX + slot + ':meta');
    if (m) { try { out.push(JSON.parse(m)); } catch { /* ignore */ } }
  }
  return out;
}
export function deleteSave(slot: Slot) {
  const st = store();
  st?.removeItem(PREFIX + slot);
  st?.removeItem(PREFIX + slot + ':meta');
}
export const latestSave = () => listSaves().sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;

/** Version-1 career saves still sitting in the browser. */
export function listLegacy(): { slot: Slot; name: string; year: number; netWorth: number; savedAt: number }[] {
  const st = store();
  if (!st) return [];
  const out: { slot: Slot; name: string; year: number; netWorth: number; savedAt: number }[] = [];
  for (const slot of SLOTS) {
    const m = st.getItem(LEGACY + slot + ':meta');
    if (m) { try { const j = JSON.parse(m); out.push({ slot, name: j.name, year: j.year, netWorth: j.netWorth, savedAt: j.savedAt }); } catch { /* ignore */ } }
  }
  return out;
}
/** Copy a legacy save into the new format (as an extended-career game) in the given new slot. The original stays untouched. */
export function importLegacy(from: Slot, to: Slot): GameState | null {
  const st = store();
  const txt = st?.getItem(LEGACY + from);
  if (!txt) return null;
  const g = deserialize(txt);
  if (g) saveGame(to, g);
  return g;
}
