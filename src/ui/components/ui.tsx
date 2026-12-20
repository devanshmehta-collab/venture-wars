import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame } from '../../store/useGame';
import { sfx } from '../audio';
import { fmtMoney } from '../../engine/finance';

export const Money = ({ v, className = '', sign = false, dp }: { v: number; className?: string; sign?: boolean; dp?: number }) => (
  <span className={`mono ${className}`}>{sign && v > 0 ? '+' : ''}{fmtMoney(v, dp)}</span>
);
export const Delta = ({ v, pct, className = '' }: { v: number; pct?: boolean; className?: string }) => (
  <span className={`mono ${v > 0.0001 ? 'pos' : v < -0.0001 ? 'neg' : 'dim'} ${className}`}>{pct ? `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%` : `${v > 0 ? '+' : ''}${fmtMoney(v)}`}</span>
);

export function Stat({ label, value, sub, tone, big }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'pos' | 'neg' | 'gold'; big?: boolean }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className={`mono ${big ? 'text-3xl' : 'text-xl'} mt-1 ${tone === 'pos' ? 'pos' : tone === 'neg' ? 'neg' : tone === 'gold' ? 'gold' : ''}`}>{value}</div>
      {sub && <div className="text-xs dim mt-0.5">{sub}</div>}
    </div>
  );
}

export function Panel({ title, right, children, className = '', pad = true }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`panel ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <h3 className="eyebrow">{title}</h3>
          {right}
        </header>
      )}
      <div className={pad ? 'px-4 pb-4' : ''}>{children}</div>
    </section>
  );
}

export const Fade = ({ children, delay = 0, y = 10, className = '' }: { children: ReactNode; delay?: number; y?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>
);

export const Bar = ({ v, max = 1, color = '#c6a66b', h = 4 }: { v: number; max?: number; color?: string; h?: number }) => (
  <div className="w-full bg-white/5" style={{ height: h }}><div style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%`, height: h, background: color, transition: 'width .6s cubic-bezier(.22,1,.36,1)' }} /></div>
);

export const Empty = ({ children }: { children: ReactNode }) => <div className="text-sm dim py-8 text-center">{children}</div>;

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; badge?: ReactNode }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="flex gap-1 border-b hair">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={`px-4 py-2.5 text-[12px] tracking-[.14em] uppercase relative cursor-pointer transition-colors ${value === t.id ? 'text-ivory' : 'text-slate hover:text-ivory'}`}>
          {t.label}{t.badge}
          {value === t.id && <motion.span layoutId={`tab-${tabs.map((x) => x.id).join('')}`} className="absolute left-0 right-0 -bottom-px h-px bg-gold" />}
        </button>
      ))}
    </div>
  );
}

/** Animated number. Counts up (or down) once when mounted or when the target changes. */
export function useCountUp(to: number, from = 0, ms = 1400, delay = 0, tick = false): number {
  const reduce = useGame((s) => s.settings.reduceMotion);
  const [v, setV] = useState(reduce ? to : from);
  const last = useRef(0);
  useEffect(() => {
    if (reduce) { setV(to); return; }
    let raf = 0; let t0 = 0;
    const start = (ts: number) => {
      if (!t0) t0 = ts;
      const k = Math.min(1, Math.max(0, (ts - t0 - delay) / ms));
      const e = 1 - Math.pow(1 - k, 3);
      setV(from + (to - from) * e);
      if (tick && ts - last.current > 90 && k > 0 && k < 1) { last.current = ts; sfx.tick(); }
      if (k < 1) raf = requestAnimationFrame(start);
    };
    raf = requestAnimationFrame(start);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms, delay, reduce, tick]);
  return v;
}
export function Counter({ to, from = 0, ms, delay, fmt, tick, className = '' }: { to: number; from?: number; ms?: number; delay?: number; fmt: (n: number) => string; tick?: boolean; className?: string }) {
  const v = useCountUp(to, from, ms, delay, tick);
  return <span className={`mono ${className}`}>{fmt(v)}</span>;
}

/** Smoothly tweens between successive values (e.g. a cash balance dropping after a deal). */
export function useTween(v: number, ms = 900): number {
  const reduce = useGame((s) => s.settings.reduceMotion);
  const [x, setX] = useState(v);
  const cur = useRef(v);
  useEffect(() => {
    if (reduce || Math.abs(cur.current - v) < 0.005) { cur.current = v; setX(v); return; }
    const from = cur.current; let raf = 0; let t0 = 0;
    const step = (ts: number) => {
      if (!t0) t0 = ts;
      const k = Math.min(1, (ts - t0) / ms);
      const val = from + (v - from) * (1 - Math.pow(1 - k, 3));
      cur.current = val; setX(val);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v, ms, reduce]);
  return x;
}
