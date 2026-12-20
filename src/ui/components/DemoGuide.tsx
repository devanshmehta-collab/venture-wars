import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronUp, GraduationCap, X } from 'lucide-react';
import { useGame } from '../../store/useGame';
import { CONCEPTS, demoScene } from '../../engine/demo';

export function DemoGuide() {
  const g = useGame((s) => s.game);
  const quit = useGame((s) => s.quit);
  const [seen, setSeen] = useState<Record<string, true>>({});
  const [open, setOpen] = useState(true);
  const scene = g ? demoScene(g) : null;
  const sceneKey = scene?.key;
  useEffect(() => { if (scene) setSeen((m) => (m[scene.concept] ? m : { ...m, [scene.concept]: true })); }, [sceneKey]);
  // a scene change re-opens a collapsed guide once so a new tip is never missed
  useEffect(() => { setOpen(true); }, [sceneKey]);
  const bar = useRef<HTMLDivElement>(null);
  const active = !!g && g.mode === 'demo' && g.phase !== 'ended';
  // tell the screens how tall the guide is so the room still fits the window
  useEffect(() => {
    const el = bar.current; const root = document.documentElement;
    if (!active || !el) { root.style.removeProperty('--demo-h'); return; }
    const set = () => root.style.setProperty('--demo-h', el.offsetHeight + 'px');
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty('--demo-h'); };
  }, [active, sceneKey, open]);
  if (!active) return null;
  return (
    <div ref={bar} className="sticky top-14 z-20 bg-[#0e1522]/95 backdrop-blur border-b hair" role="region" aria-label="Demo guide">
      <div className="max-w-[1380px] mx-auto px-4 md:px-6 py-2 flex items-start gap-3">
        <GraduationCap size={16} className="gold shrink-0 mt-1" />
        <div className="flex-1 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            {open && scene ? (
              <motion.div key={scene.key} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <div className="text-[13px] leading-snug"><span className="eyebrow gold mr-2">Demo · {scene.head}</span><span className="text-ivory/90">{scene.text}</span></div>
              </motion.div>
            ) : (
              <div className="text-[12px] text-slate">{scene ? `Demo guide hidden. Tip: ${scene.head}` : 'Demo guide'}</div>
            )}
          </AnimatePresence>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5" aria-label="Ideas covered">
            {CONCEPTS.map((c) => <span key={c.id} className={`text-[10px] uppercase tracking-wider flex items-center gap-1 ${seen[c.id] ? 'text-emerald' : 'dim'}`}><span className={`w-1.5 h-1.5 rounded-full ${seen[c.id] ? 'bg-emerald' : 'bg-white/20'}`} />{c.label}</span>)}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)} aria-label={open ? 'Hide tip' : 'Show tip'}><ChevronUp size={14} className={open ? '' : 'rotate-180'} /></button>
          <button className="btn btn-ghost btn-sm" onClick={() => { if (window.confirm('Leave the demo and return to the title screen?')) quit(); }} aria-label="Leave demo"><X size={14} /></button>
        </div>
      </div>
    </div>
  );
}
