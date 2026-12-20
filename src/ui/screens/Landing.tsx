import { useState } from 'react';
import { motion } from 'motion/react';
import { useGame, loadPrefs } from '../../store/useGame';
import { Portrait } from '../components/art';
import { ARCHETYPES, RIVALS, AVATARS } from '../../engine/data/investors';
import { latestSave, listLegacy, importLegacy, type Slot } from '../../engine/save';
import { fmtMoney } from '../../engine/finance';
import type { ArchetypeId, Difficulty } from '../../engine/types';
import { ChevronDown, GraduationCap, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { sfx } from '../audio';

const DIFFS: { id: Difficulty; label: string; blurb: string }[] = [
  { id: 'beginner', label: 'Beginner', blurb: 'Hints, kinder founders, softer sharks.' },
  { id: 'professional', label: 'Professional', blurb: 'The real thing.' },
  { id: 'ruthless', label: 'Ruthless', blurb: 'Hungry sharks, shaky markets, a ticking clock.' },
];

export function Landing() {
  const { newGame, loadSlot, settings, setSettings } = useGame();
  const prefs0 = loadPrefs();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(prefs0.name);
  const [avatar, setAvatar] = useState(prefs0.avatar);
  const [arch, setArch] = useState<ArchetypeId>(prefs0.archetype);
  const [diff, setDiff] = useState<Difficulty>(prefs0.difficulty);
  const [mode, setMode] = useState<'season' | 'career'>(prefs0.mode);
  const [seed, setSeed] = useState('');
  const save = latestSave();
  const resumable = save && save.phase !== 'ended';
  const legacy = listLegacy();
  const play = () => newGame({ name: name.trim() || 'You', avatar, archetype: arch, difficulty: diff, mode, seed: seed.trim() ? parseInt(seed, 10) >>> 0 : undefined });
  const playDemo = () => newGame({ name: name.trim() || 'You', avatar, mode: 'demo' });
  return (
    <div className="relative min-h-screen overflow-hidden grain">
      <div className="absolute inset-0 spot" />
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 50% 60% at 50% 100%, #c6a66b18 0%, transparent 70%)' }} />
      <div className="absolute inset-0 vignette pointer-events-none" />
      <div className="absolute right-5 top-5 z-20 flex gap-2">
        <button className="btn btn-ghost btn-sm" aria-label="Toggle sound" onClick={() => { setSettings({ sound: !settings.sound }); }}>{settings.sound ? <Volume2 size={15} /> : <VolumeX size={15} />}</button>
      </div>
      <div className="relative z-10 max-w-[1100px] mx-auto px-6 pt-16 pb-10 flex flex-col items-center text-center min-h-screen">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="flex items-center gap-3">
          <svg width="28" height="28" viewBox="0 0 32 32"><path d="M6 8l10 17L26 8" stroke="#C6A66B" strokeWidth="2.6" fill="none" /></svg>
          <span className="font-semibold tracking-[.42em] text-[13px]">VENTURE<span className="gold"> WARS</span></span>
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.15 }} className="serif text-[clamp(2.4rem,6.2vw,5.4rem)] leading-[1.03] mt-10 max-w-[18ch]">
          You have <span className="gold">₹10 crore.</span>
          <span className="block text-ivory/90">Twelve founders.</span>
          <span className="block text-ivory/90">Four rival investors.</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.8 }} className="text-slate text-lg mt-6 tracking-wide">Who will build the biggest fortune?</motion.p>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95 }} className="mt-10 flex flex-col items-center gap-4">
          <div className="flex flex-col sm:flex-row items-stretch gap-4 w-full sm:w-auto">
            <button onClick={() => { sfx.click(); play(); }} className="btn btn-gold !text-lg !px-12 !py-4 tracking-[.18em] pulse-ring flex-col !gap-1" autoFocus>
              <span className="flex items-center gap-2"><Play size={18} fill="currentColor" /> PLAY</span>
              <span className="text-[11px] tracking-[.08em] font-normal opacity-80 normal-case">Full season · 12 pitches · 15-20 min</span>
            </button>
            <button onClick={() => { sfx.click(); playDemo(); }} className="btn !text-lg !px-10 !py-4 tracking-[.14em] flex-col !gap-1" aria-label="Start the guided demo">
              <span className="flex items-center gap-2"><GraduationCap size={18} /> GUIDED DEMO</span>
              <span className="text-[11px] tracking-[.08em] font-normal opacity-70 normal-case">Short and simple · 4 pitches · about 6 min</span>
            </button>
          </div>
          <div className="flex items-center gap-5 text-[13px] text-slate">
            {resumable && <button className="hover:text-ivory cursor-pointer flex items-center gap-1.5" onClick={() => loadSlot('auto')}><RotateCcw size={13} /> Resume · {save.phase === 'room' || save.phase === 'deal' ? `pitch ${Math.min(save.pitch + 1, save.total)}` : `after pitch ${save.pitch}`}/{save.total} · {fmtMoney(save.netWorth)}</button>}
            <button className="hover:text-ivory cursor-pointer flex items-center gap-1" onClick={() => setOpen(!open)}>Customise <ChevronDown size={13} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} /></button>
          </div>
        </motion.div>

        {open && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="panel mt-8 p-6 w-full max-w-[860px] text-left grid md:grid-cols-2 gap-8">
            <div className="space-y-5">
              <div>
                <label className="eyebrow">Your name</label>
                <input className="input mt-1.5" placeholder="You" value={name} maxLength={22} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <div className="eyebrow mb-1.5">Avatar</div>
                <div className="flex gap-2 flex-wrap">{AVATARS.map((a) => <button key={a} aria-label={`Avatar ${a + 1}`} onClick={() => setAvatar(a)} className={`cursor-pointer p-0.5 ${avatar === a ? 'outline outline-2 outline-gold' : 'opacity-60 hover:opacity-100'}`}><Portrait seed={`avatar-${a}`} size={44} /></button>)}</div>
              </div>
              <div>
                <div className="eyebrow mb-1.5">Difficulty</div>
                <div className="grid gap-1.5">{DIFFS.map((d) => <button key={d.id} onClick={() => setDiff(d.id)} className={`text-left px-3 py-2 cursor-pointer text-[13px] flex justify-between gap-3 ${diff === d.id ? 'bg-gold/15 text-ivory' : 'bg-white/[.03] text-slate hover:bg-white/[.06]'}`}><span className="font-medium">{d.label}</span><span className="text-[11px] opacity-80">{d.blurb}</span></button>)}</div>
              </div>
            </div>
            <div className="space-y-5">
              <div>
                <div className="eyebrow mb-1.5">Investor style</div>
                <div className="grid gap-1.5">{Object.values(ARCHETYPES).map((a) => <button key={a.id} onClick={() => setArch(a.id)} className={`text-left px-3 py-2 cursor-pointer text-[13px] ${arch === a.id ? 'bg-gold/15' : 'bg-white/[.03] hover:bg-white/[.06]'}`}><div className="flex justify-between"><span className="font-medium">{a.label.replace('The ', '')}</span><span className="text-[11px] dim">{a.tagline}</span></div>{arch === a.id && <div className="text-[11px] text-slate mt-1.5 leading-snug"><span className="pos">+</span> {a.pros[0]}<br /><span className="neg">−</span> {a.cons[0]}</div>}</button>)}</div>
              </div>
              <div>
                <div className="eyebrow mb-1.5">Length</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button onClick={() => setMode('season')} className={`text-left px-3 py-2 cursor-pointer text-[13px] ${mode === 'season' ? 'bg-gold/15' : 'bg-white/[.03] hover:bg-white/[.06]'}`}><div className="font-medium">Season</div><div className="text-[11px] dim">12 pitches · 15-20 minutes</div></button>
                  <button onClick={() => setMode('career')} className={`text-left px-3 py-2 cursor-pointer text-[13px] ${mode === 'career' ? 'bg-gold/15' : 'bg-white/[.03] hover:bg-white/[.06]'}`}><div className="font-medium">Extended career</div><div className="text-[11px] dim">30 pitches · 10 years</div></button>
                </div>
              </div>
              <div><label className="eyebrow">Seed (optional)</label><input className="input mt-1.5" inputMode="numeric" placeholder="random" value={seed} onChange={(e) => setSeed(e.target.value.replace(/\D/g, ''))} /></div>
            </div>
            {legacy.length > 0 && (
              <div className="md:col-span-2 border-t hair pt-4 text-[12px] text-slate">
                <div className="eyebrow mb-2">Saved games from the original 10-year version</div>
                <div className="flex gap-2 flex-wrap">{legacy.map((l) => <button key={l.slot} className="btn btn-sm" onClick={() => { const g = importLegacy(l.slot, l.slot as Slot); if (g) loadSlot(l.slot as Slot); }}>{l.slot === 'auto' ? 'Autosave' : `Slot ${l.slot}`} · {l.name} · Year {l.year} · import as extended career</button>)}</div>
                <div className="mt-1.5 dim">Importing makes a copy. The original save is never changed.</div>
              </div>
            )}
          </motion.div>
        )}

        <div className="mt-auto pt-14 w-full">
          <div className="flex justify-center gap-5 md:gap-10">
            {RIVALS.map((r, i) => (
              <motion.div key={r.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 + i * 0.12, duration: 0.7 }} className="text-center">
                <div className="relative"><Portrait seed={r.id} size={92} accent={r.color} expr={i % 2 ? 'smug' : 'skeptical'} className="mx-auto" /><div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-navy to-transparent" /></div>
                <div className="text-[12px] mt-2">{r.name.split(' ')[0]}</div>
                <div className="eyebrow !text-[9px]">{r.title.replace('The ', '')}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
