import type { ReactNode } from 'react';
import { hashStr } from '../../engine/rng';
import type { Expr, Industry } from '../../engine/types';
import { INDUSTRIES } from '../../engine/data/industries';

const SKIN = ['#e8c4a0', '#d9a77c', '#c08b63', '#a26b45', '#7d4e30', '#efd2b4'];
const HAIR = ['#14110f', '#2a1d14', '#4a3425', '#1a1a1f', '#6b5a48', '#8d8d93', '#2b1a1a'];
const SUIT = ['#1c2536', '#232d40', '#2c2a35', '#1b2b2c', '#2f2724', '#26303f'];
const BG = [['#1a2740', '#0b1019'], ['#2a2236', '#0b1019'], ['#17302f', '#0b1019'], ['#34281c', '#0b1019'], ['#2a1c24', '#0b1019'], ['#1c2c3a', '#0b1019']];

export interface Look { skin: string; hair: string; suit: string; style: number; glasses?: boolean; beard?: boolean; g: 'f' | 'm'; bg: [string, string] }
/** The four sharks have fixed, recognisable faces. */
export const LOOKS: Record<string, Look> = {
  arjun: { skin: '#c08b63', hair: '#14110f', suit: '#1c2536', style: 0, glasses: true, g: 'm', bg: ['#173347', '#0b1019'] },
  meera: { skin: '#d9a77c', hair: '#2a1d14', suit: '#2c2a35', style: 1, g: 'f', bg: ['#3a2231', '#0b1019'] },
  vikram: { skin: '#a26b45', hair: '#8d8d93', suit: '#26303f', style: 2, glasses: true, beard: true, g: 'm', bg: ['#34281c', '#0b1019'] },
  rhea: { skin: '#e8c4a0', hair: '#2b1a1a', suit: '#2f2724', style: 4, g: 'f', bg: ['#2a2238', '#0b1019'] },
};

function Face({ expr, hair, accent }: { expr: Expr; hair: string; accent: string }) {
  const brow = { stroke: hair, strokeWidth: 2.2, fill: 'none', strokeLinecap: 'round' as const };
  const mouth = { stroke: '#6b2f2a', strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const };
  const closed = expr === 'out';
  const half = expr === 'smug' || expr === 'skeptical';
  return (
    <g>
      {/* eyes */}
      {closed ? (<g stroke="#161212" strokeWidth="2" strokeLinecap="round"><path d="M48 53 Q51 55 54 53" fill="none" /><path d="M66 53 Q69 55 72 53" fill="none" /></g>) : (
        <g>
          <ellipse cx="51" cy="52" rx="2.2" ry={half ? 1.4 : expr === 'excited' || expr === 'nervous' ? 3.1 : 2.6} fill="#161212" />
          <ellipse cx="69" cy="52" rx="2.2" ry={half ? 1.4 : expr === 'excited' || expr === 'nervous' ? 3.1 : 2.6} fill="#161212" />
        </g>
      )}
      {/* brows */}
      {expr === 'angry' && (<g><path d="M44 49 L57 45" {...brow} /><path d="M63 45 L76 49" {...brow} /></g>)}
      {expr === 'sad' && (<g><path d="M44 46 L57 48" {...brow} /><path d="M63 48 L76 46" {...brow} /></g>)}
      {expr === 'nervous' && (<g><path d="M44 47 Q50 41 57 46" {...brow} /><path d="M63 46 Q70 41 76 47" {...brow} /></g>)}
      {expr === 'skeptical' && (<g><path d="M44 47 Q51 45 57 47" {...brow} /><path d="M63 43 Q70 41 76 45" {...brow} /></g>)}
      {expr === 'excited' && (<g><path d="M44 44 Q51 40 57 44" {...brow} /><path d="M63 44 Q70 40 76 44" {...brow} /></g>)}
      {(expr === 'neutral' || expr === 'happy' || expr === 'smug' || expr === 'out') && (<g><path d="M44 46 Q51 43 57 46" {...brow} /><path d="M63 46 Q69 43 76 46" {...brow} /></g>)}
      {/* nose */}
      <path d="M60 54 L58 63 Q60 65 63 63" stroke="#000" strokeOpacity=".22" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* mouth */}
      {expr === 'neutral' && <path d="M53 71 Q60 74 67 71" {...mouth} />}
      {expr === 'happy' && <path d="M51 69 Q60 79 69 69" {...mouth} />}
      {expr === 'excited' && <g><path d="M51 69 Q60 82 69 69 Z" fill="#6b2f2a" stroke="#6b2f2a" strokeWidth="1.5" /><path d="M54 70 Q60 72 66 70" stroke="#f1efe7" strokeWidth="1.8" fill="none" /></g>}
      {expr === 'skeptical' && <path d="M53 73 L68 71" {...mouth} />}
      {expr === 'angry' && <path d="M52 74 Q60 68 68 74" {...mouth} />}
      {expr === 'nervous' && <g><path d="M52 72 Q55 70 58 72 Q61 74 64 72 Q66 71 68 72" {...mouth} /><path d="M82 40 q3 5 0 8 q-3 -3 0 -8z" fill="#9ed0e6" opacity=".9" /></g>}
      {expr === 'smug' && <path d="M52 72 Q61 73 70 67" {...mouth} />}
      {expr === 'sad' && <path d="M52 75 Q60 69 68 75" {...mouth} />}
      {expr === 'out' && <path d="M54 72 L66 72" {...mouth} />}
      {expr === 'excited' && <g stroke={accent} strokeWidth="1.4" opacity=".7"><path d="M92 40 l4 -3" /><path d="M94 47 l5 0" /></g>}
    </g>
  );
}

/** Original illustrated portrait, generated from a seed (or a fixed look). Expressions react to the conversation. */
export function Portrait({ seed, gender, size = 120, accent = '#c6a66b', className = '', ring = false, expr = 'neutral', look, dim = false }: { seed: string | number; gender?: 'f' | 'm'; size?: number; accent?: string; className?: string; ring?: boolean; expr?: Expr; look?: Look; dim?: boolean }) {
  const h = hashStr(String(seed));
  const L = look ?? LOOKS[String(seed)];
  const g = L?.g ?? gender ?? (h % 2 ? 'f' : 'm');
  const skin = L?.skin ?? SKIN[h % SKIN.length];
  const hair = L?.hair ?? HAIR[(h >>> 3) % HAIR.length];
  const suit = L?.suit ?? SUIT[(h >>> 5) % SUIT.length];
  const [b1, b2] = L?.bg ?? BG[(h >>> 7) % BG.length];
  const k = (h >>> 9) % 5;
  const style = L?.style ?? (g === 'm' ? [0, 2, 0, 2, 2][k] : [1, 4, 3, 1, 4][k]);
  const glasses = L ? !!L.glasses : (h >>> 12) % 3 === 0;
  const beard = L ? !!L.beard : g === 'm' && (h >>> 14) % 3 === 0;
  const id = `p${h}${expr}`;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label="portrait" style={dim ? { filter: 'grayscale(.8) brightness(.7)' } : undefined}>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={b1} /><stop offset="1" stopColor={b2} /></linearGradient>
        <radialGradient id={`${id}l`} cx=".5" cy=".25" r=".6"><stop offset="0" stopColor="#ffffff" stopOpacity=".16" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
        <clipPath id={`${id}c`}><rect width="120" height="120" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="120" height="120" fill={`url(#${id}b)`} />
        <path d="M-10 124 C-6 92 22 84 44 82 L76 82 C98 84 126 92 130 124 Z" fill={suit} />
        <path d="M44 82 L60 104 L76 82 Z" fill="#f1efe7" opacity=".92" />
        <path d="M60 104 L52 118 L60 124 L68 118 Z" fill={accent} opacity=".9" />
        <rect x="52" y="68" width="16" height="18" rx="6" fill={skin} />
        <rect x="52" y="76" width="16" height="6" fill="#000" opacity=".16" />
        {style === 1 && <path d="M30 60 C26 30 44 18 60 18 C78 18 94 30 90 60 L92 92 L80 80 L40 80 L28 92 Z" fill={hair} />}
        {style === 3 && <circle cx="60" cy="18" r="11" fill={hair} />}
        <ellipse cx="60" cy="52" rx="23" ry="27" fill={skin} />
        <ellipse cx="60" cy="52" rx="23" ry="27" fill={`url(#${id}l)`} />
        <ellipse cx="37" cy="54" rx="3.4" ry="5.4" fill={skin} /><ellipse cx="83" cy="54" rx="3.4" ry="5.4" fill={skin} />
        {style === 0 && <path d="M36 46 C34 26 48 20 60 20 C74 20 86 28 84 46 C78 36 70 32 60 32 C50 32 42 36 36 46 Z" fill={hair} />}
        {style === 1 && <path d="M36 50 C34 26 48 20 60 20 C74 20 86 26 84 50 C80 36 68 30 58 30 C50 32 42 38 36 50 Z" fill={hair} />}
        {style === 2 && <path d="M36 44 C38 24 82 22 84 44 C76 34 44 34 36 44 Z" fill={hair} />}
        {style === 3 && <path d="M37 46 C37 28 50 22 60 22 C72 22 83 28 83 46 C78 36 70 32 60 32 C50 32 42 36 37 46 Z" fill={hair} />}
        {style === 4 && <path d="M36 52 C28 36 40 18 60 18 C80 18 92 36 84 52 C84 38 72 28 60 28 C48 28 36 38 36 52 Z" fill={hair} />}
        <Face expr={expr} hair={hair} accent={accent} />
        {beard && <path d="M39 60 C42 82 78 82 81 60 C76 72 44 72 39 60 Z" fill={hair} opacity=".9" />}
        {glasses && <g stroke={accent} strokeWidth="1.6" fill="none"><rect x="42" y="46" width="15" height="12" rx="4" /><rect x="63" y="46" width="15" height="12" rx="4" /><path d="M57 51 L63 51" /></g>}
        {g === 'f' && <circle cx="37" cy="61" r="1.8" fill={accent} />}
      </g>
      {ring && <rect x=".75" y=".75" width="118.5" height="118.5" fill="none" stroke={accent} strokeWidth="1.5" />}
    </svg>
  );
}

/* ------------------------------------------------------------------ brand: palette, logo, product illustration */
export function palette(id: string, industry: Industry): { a: string; b: string; ink: string } {
  const h = hashStr(id);
  const base = INDUSTRIES[industry].color;
  const shift = ['#0b1019', '#101722', '#151e2c'][h % 3];
  const alt = ['#c6a66b', '#36c98f', '#6bc9d9', '#9b8ce0', '#e08ca8', '#d9b36b', '#d98f6b'][(h >>> 4) % 7];
  return { a: base, b: alt === base ? '#f1efe7' : alt, ink: shift };
}

const SHAPES = ['sq', 'circ', 'diamond', 'hex', 'tri', 'bar'] as const;
export function Logo({ name, seed, size = 44, color, industry }: { name: string; seed?: string; size?: number; color?: string; industry?: Industry }) {
  const h = hashStr(seed ?? name);
  const col = color ?? (industry ? palette(seed ?? name, industry).a : ['#c6a66b', '#36c98f', '#6bc9d9', '#9b8ce0', '#e08ca8', '#d9b36b'][h % 6]);
  const shape = SHAPES[(h >>> 3) % SHAPES.length];
  const letters = name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-label={name}>
      <rect x="2" y="2" width="44" height="44" fill={col} opacity=".1" />
      {shape === 'sq' && <rect x="3" y="3" width="42" height="42" fill="none" stroke={col} strokeWidth="1.6" />}
      {shape === 'circ' && <circle cx="24" cy="24" r="21" fill="none" stroke={col} strokeWidth="1.6" />}
      {shape === 'diamond' && <path d="M24 2 L46 24 L24 46 L2 24 Z" fill="none" stroke={col} strokeWidth="1.6" />}
      {shape === 'hex' && <path d="M24 3 L43 14 L43 34 L24 45 L5 34 L5 14 Z" fill="none" stroke={col} strokeWidth="1.6" />}
      {shape === 'tri' && <path d="M24 4 L45 42 L3 42 Z" fill="none" stroke={col} strokeWidth="1.6" />}
      {shape === 'bar' && <g fill="none" stroke={col} strokeWidth="1.6"><rect x="3" y="3" width="42" height="42" /><path d="M3 34 H45" /></g>}
      <text x="24" y={shape === 'tri' ? 36 : shape === 'bar' ? 27 : 29.5} textAnchor="middle" fontFamily="Space Grotesk Variable, sans-serif" fontWeight="700" fontSize="16" fill={col}>{letters}</text>
    </svg>
  );
}

type G = (a: string, b: string) => ReactNode;
const sw = { fill: 'none', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const GLYPH: Record<Industry, G> = {
  luxury: (a, b) => (<g {...sw} stroke={a}><path d="M50 36 L62 24 H98 L110 36 L80 78 Z" /><path d="M50 36 H110 M62 24 L72 36 L80 24 L88 36 L98 24 M72 36 L80 78 L88 36" stroke={b} /></g>),
  d2c: (a, b) => (<g {...sw} stroke={a}><path d="M52 40 L80 26 L108 40 V70 L80 84 L52 70 Z" /><path d="M52 40 L80 54 L108 40 M80 54 V84" stroke={b} /><path d="M66 33 L94 47" stroke={b} /></g>),
  electronics: (a, b) => (<g {...sw} stroke={a}><rect x="62" y="22" width="36" height="58" /><path d="M72 30 H88" stroke={b} /><circle cx="80" cy="68" r="5" stroke={b} /><path d="M108 40 q8 10 0 20 M114 34 q14 16 0 32" stroke={b} /></g>),
  food: (a, b) => (<g {...sw} stroke={a}><path d="M56 40 H100 L94 78 H62 Z" /><path d="M100 46 h8 q8 0 8 10 t-8 10 h-10" stroke={b} /><path d="M68 32 q-4 -6 0 -12 M80 32 q-4 -6 0 -12 M92 32 q-4 -6 0 -12" stroke={b} /></g>),
  ai: (a, b) => (<g {...sw} stroke={a}><circle cx="56" cy="30" r="7" /><circle cx="56" cy="70" r="7" /><circle cx="104" cy="30" r="7" /><circle cx="104" cy="70" r="7" /><circle cx="80" cy="50" r="10" stroke={b} /><path d="M62 33 L72 44 M62 67 L72 56 M98 33 L88 44 M98 67 L88 56 M63 30 H97 M63 70 H97" stroke={b} /></g>),
  saas: (a, b) => (<g {...sw} stroke={a}><rect x="44" y="22" width="72" height="56" /><path d="M44 34 H116" /><circle cx="52" cy="28" r="1.5" /><circle cx="58" cy="28" r="1.5" /><path d="M56 70 V56 M70 70 V48 M84 70 V60 M98 70 V42" stroke={b} /></g>),
  health: (a, b) => (<g {...sw} stroke={a}><path d="M80 78 C44 54 48 28 66 28 C74 28 80 34 80 38 C80 34 86 28 94 28 C112 28 116 54 80 78 Z" /><path d="M52 52 H70 L76 40 L84 64 L90 52 H108" stroke={b} /></g>),
  fintech: (a, b) => (<g {...sw} stroke={a}><rect x="44" y="30" width="62" height="40" /><path d="M44 42 H106" /><rect x="52" y="52" width="12" height="9" stroke={b} /><circle cx="108" cy="64" r="14" fill="#0b1019" stroke={b} /><path d="M108 58 V70 M104 62 q4 -4 8 0" stroke={b} /></g>),
  realestate: (a, b) => (<g {...sw} stroke={a}><path d="M48 80 V40 H72 V80 M72 80 V26 H98 V80 M98 80 V50 H114 V80 M40 80 H122" /><path d="M78 36 H92 M78 46 H92 M78 56 H92 M78 66 H92" stroke={b} /></g>),
  ev: (a, b) => (<g {...sw} stroke={a}><path d="M42 62 L50 46 Q56 38 66 38 H92 Q104 38 110 50 L118 60 V68 H42 Z" /><circle cx="62" cy="70" r="7" fill="#0b1019" /><circle cx="100" cy="70" r="7" fill="#0b1019" /><path d="M84 42 L76 56 H86 L80 66" stroke={b} /></g>),
  logistics: (a, b) => (<g {...sw} stroke={a}><path d="M40 36 H88 V68 H40 Z M88 46 H108 L120 58 V68 H88" /><circle cx="58" cy="72" r="6" fill="#0b1019" /><circle cx="104" cy="72" r="6" fill="#0b1019" /><path d="M48 44 H78 M48 52 H70" stroke={b} /></g>),
  edu: (a, b) => (<g {...sw} stroke={a}><path d="M80 34 C68 28 54 28 44 32 V74 C54 70 68 70 80 76 C92 70 106 70 116 74 V32 C106 28 92 28 80 34 Z M80 34 V76" /><path d="M54 42 H72 M54 52 H72 M88 42 H106 M88 52 H106" stroke={b} /></g>),
  gaming: (a, b) => (<g {...sw} stroke={a}><path d="M52 34 H108 Q124 34 122 60 Q120 76 108 70 L98 62 H62 L52 70 Q40 76 38 60 Q36 34 52 34 Z" /><path d="M62 42 V56 M55 49 H69" stroke={b} /><circle cx="94" cy="46" r="3" stroke={b} /><circle cx="104" cy="52" r="3" stroke={b} /></g>),
  pet: (a, b) => (<g {...sw} stroke={a}><ellipse cx="80" cy="64" rx="16" ry="12" /><ellipse cx="56" cy="46" rx="6" ry="8" stroke={b} /><ellipse cx="72" cy="34" rx="6" ry="8" stroke={b} /><ellipse cx="88" cy="34" rx="6" ry="8" stroke={b} /><ellipse cx="104" cy="46" rx="6" ry="8" stroke={b} /></g>),
  mfg: (a, b) => (<g {...sw} stroke={a}><circle cx="80" cy="50" r="12" stroke={b} /><path d="M72 20 H88 L90 30 L100 34 L108 28 L118 38 L112 46 L116 56 L126 58 V72 L116 74 L112 84 L120 90 M72 20 L70 30 L60 34 L52 28 L42 38 L48 46 L44 56 L34 58 V72 L44 74" opacity="0" /><path d="M80 22 V30 M80 70 V78 M52 50 H60 M100 50 H108 M60 30 L66 36 M94 64 L100 70 M100 30 L94 36 M66 64 L60 70" /><circle cx="80" cy="50" r="22" /></g>),
  sustain: (a, b) => (<g {...sw} stroke={a}><path d="M58 76 C44 52 56 28 100 26 C102 60 86 80 58 76 Z" /><path d="M58 76 C70 62 82 50 96 38" stroke={b} /><circle cx="108" cy="30" r="8" stroke={b} /></g>),
  travel: (a, b) => (<g {...sw} stroke={a}><path d="M40 62 L116 36 L120 42 L82 58 L84 74 L76 76 L68 62 L50 68 Z" /><path d="M44 80 Q80 60 118 80" stroke={b} strokeDasharray="3 5" /></g>),
  qcom: (a, b) => (<g {...sw} stroke={a}><path d="M56 40 H104 L110 78 H50 Z" /><path d="M66 40 V34 Q66 26 80 26 Q94 26 94 34 V40" /><path d="M84 46 L74 62 H84 L78 74" stroke={b} /></g>),
  beauty: (a, b) => (<g {...sw} stroke={a}><rect x="52" y="48" width="18" height="30" /><path d="M54 48 V36 H68 V48 M56 36 L61 22 L66 36" /><path d="M86 78 V44 Q86 38 98 38 Q110 38 110 44 V78 Z" stroke={b} /><path d="M92 38 V30 H104 V38" stroke={b} /></g>),
  robotics: (a, b) => (<g {...sw} stroke={a}><path d="M44 80 H84 M64 80 V58 L88 36 L106 44" /><circle cx="64" cy="58" r="5" stroke={b} /><circle cx="88" cy="36" r="5" stroke={b} /><path d="M106 44 L116 36 M106 44 L116 52" stroke={b} /></g>),
};

/** An original, abstract product illustration for each business. */
export function ProductArt({ id, industry, className = '', height = 150 }: { id: string; industry: Industry; className?: string; height?: number }) {
  const p = palette(id, industry);
  const h = hashStr(id);
  const gid = `pa${h}`;
  return (
    <svg viewBox="0 0 160 100" className={className} width="100%" height={height} preserveAspectRatio="xMidYMid slice" role="img" aria-label="product illustration">
      <defs>
        <linearGradient id={`${gid}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={p.a} stopOpacity=".28" /><stop offset="1" stopColor={p.b} stopOpacity=".1" /></linearGradient>
        <radialGradient id={`${gid}r`} cx=".5" cy=".45" r=".6"><stop offset="0" stopColor={p.a} stopOpacity=".35" /><stop offset="1" stopColor={p.a} stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="160" height="100" fill="#0e1520" />
      <rect width="160" height="100" fill={`url(#${gid}g)`} />
      <g stroke={p.a} strokeOpacity=".12" strokeWidth=".6">{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 20} 0 V100`} />)}{Array.from({ length: 6 }, (_, i) => <path key={i} d={`M0 ${i * 20} H160`} />)}</g>
      <rect width="160" height="100" fill={`url(#${gid}r)`} />
      {GLYPH[industry](p.a, p.b)}
      <path d={`M0 ${92 - (h % 6)} H160`} stroke={p.b} strokeOpacity=".35" strokeWidth="1" />
    </svg>
  );
}
