import { create } from 'zustand';
import type { GameState, Settings } from '../engine/types';
import { createGame, type NewGameOptions, type Res } from '../engine/game';
import { loadGame, saveGame, type Slot } from '../engine/save';
import { ACHIEVEMENTS } from '../engine/data/investors';
import { configureAudio, sfx } from '../ui/audio';

export type Screen = 'landing' | 'game';
export type Drawer = null | 'portfolio' | 'standings' | 'market' | 'menu';
export interface Toast { id: number; text: string; kind: 'info' | 'good' | 'bad' | 'gold' }

const SETTINGS_KEY = 'venturewars:settings';
const PREFS_KEY = 'venturewars:prefs';
const defaults: Settings = { sound: true, volume: 0.5, reduceMotion: false, hints: true, timer: true, fastDialogue: false };
const loadSettings = (): Settings => {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }; } catch { return defaults; }
};
export interface Prefs { name: string; avatar: number; archetype: NewGameOptions['archetype']; difficulty: NewGameOptions['difficulty']; mode: 'season' | 'career' }
export const defaultPrefs: Prefs = { name: '', avatar: 0, archetype: 'growth', difficulty: 'professional', mode: 'season' };
export const loadPrefs = (): Prefs => {
  try { return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') }; } catch { return defaultPrefs; }
};

interface Store {
  game: GameState | null; resolution: { title: string; text: string; tone: 'good' | 'bad' | 'neutral' } | null; setResolution: (r: Store['resolution']) => void; screen: Screen; drawer: Drawer; companyId: string | null; financials: boolean; settings: Settings; toasts: Toast[]; slotTick: number;
  setDrawer: (d: Drawer) => void; openCompany: (id: string | null) => void; setFinancials: (v: boolean) => void; toast: (text: string, kind?: Toast['kind']) => void;
  newGame: (o: Partial<NewGameOptions> & { seed?: number }) => void; act: (fn: (g: GameState) => Res | void, opts?: { save?: boolean }) => Res;
  loadSlot: (slot: Slot) => boolean; saveSlot: (slot: Slot) => boolean; setSettings: (p: Partial<Settings>) => void; quit: () => void;
}
let tid = 1;
export const useGame = create<Store>((set, get) => ({
  game: null, resolution: null, setResolution: (resolution) => set({ resolution }), screen: 'landing', drawer: null, companyId: null, financials: false, settings: loadSettings(), toasts: [], slotTick: 0,
  setDrawer: (drawer) => { sfx.click(); set({ drawer, companyId: drawer === 'portfolio' ? get().companyId : null }); },
  openCompany: (id) => set({ companyId: id, drawer: id ? 'portfolio' : get().drawer }),
  setFinancials: (financials) => set({ financials }),
  toast: (text, kind = 'info') => {
    const id = tid++;
    set((st) => ({ toasts: [...st.toasts.slice(-2), { id, text, kind }] }));
    setTimeout(() => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })), 3600);
  },
  newGame: (o) => {
    const p = loadPrefs();
    const opts: NewGameOptions = { name: o.name ?? p.name, avatar: o.avatar ?? p.avatar, archetype: o.archetype ?? p.archetype, difficulty: o.difficulty ?? p.difficulty, mode: o.mode ?? p.mode, seed: o.seed };
    // the demo is a fixed, repeatable walkthrough: same style and difficulty every time
    if (opts.mode === 'demo') { opts.archetype = 'growth'; opts.difficulty = 'professional'; }
    // the demo never overwrites what the player chose for a real game
    if (opts.mode !== 'demo') { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ name: opts.name, avatar: opts.avatar, archetype: opts.archetype, difficulty: opts.difficulty, mode: opts.mode })); } catch { /* ignore */ } }
    const g = createGame(opts);
    saveGame('auto', g);
    set({ game: g, screen: 'game', drawer: null, companyId: null, financials: false, slotTick: get().slotTick + 1 });
    sfx.arrive();
  },
  act: (fn, opts) => {
    const cur = get().game;
    if (!cur) return { ok: false, reason: 'No game.' };
    const g = structuredClone(cur) as GameState;
    const before = { phase: g.phase, ach: g.achievements.length };
    let res: Res = { ok: true };
    try { const r = fn(g); if (r) res = r; } catch (e) { console.error(e); res = { ok: false, reason: 'Unexpected error: ' + (e as Error).message }; }
    if (!res.ok) { get().toast(res.reason, 'bad'); return res; }
    set({ game: g });
    if (g.phase !== before.phase) {
      if (g.phase === 'deal') (g.room?.result?.winner === 'player' ? sfx.deal : sfx.fail)();
      else if (g.phase === 'reveal') sfx.report();
      else if (g.phase === 'crisis') sfx.notify();
      else if (g.phase === 'ended') sfx.finish();
    }
    if (g.achievements.length > before.ach) {
      for (const id of g.achievements.slice(before.ach)) get().toast(`Achievement: ${ACHIEVEMENTS.find((a) => a.id === id)?.name}`, 'gold');
      sfx.achievement();
    }
    if (opts?.save !== false) saveGame('auto', g);
    set({ slotTick: get().slotTick + 1 });
    return res;
  },
  loadSlot: (slot) => {
    const g = loadGame(slot);
    if (!g) { get().toast('That save could not be loaded.', 'bad'); return false; }
    set({ game: g, screen: 'game', drawer: null, companyId: null });
    return true;
  },
  saveSlot: (slot) => {
    const g = get().game;
    if (!g) return false;
    const ok = saveGame(slot, g);
    set({ slotTick: get().slotTick + 1 });
    get().toast(ok ? `Saved to slot ${slot}.` : 'Save failed (storage unavailable).', ok ? 'good' : 'bad');
    return ok;
  },
  setSettings: (p) => {
    const next = { ...get().settings, ...p };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    configureAudio(next.sound, next.volume);
    set({ settings: next });
  },
  quit: () => set({ game: null, screen: 'landing', drawer: null }),
}));
configureAudio(useGame.getState().settings.sound, useGame.getState().settings.volume);

if (import.meta.env.DEV) (window as unknown as { __vw: typeof useGame }).__vw = useGame;
