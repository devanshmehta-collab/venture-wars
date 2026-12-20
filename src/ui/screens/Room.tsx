import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../store/useGame';
import { Portrait, Logo, ProductArt } from '../components/art';
import { Counter } from '../components/ui';
import { QBY, FACT_LABELS, factValue } from '../../engine/diligence';
import {
  acceptCounter, acceptFoundersAsk, askQuestion, beginDecision, continueAfterDeal, currentSegment, ddCost, dismissBanner, expireDecision, makeOffer, orderDueDiligence,
  proposeJoint, roundOf, startNegotiation, startPitch, strategicPitch, totalPitches, walkAway, withdrawOffer,
} from '../../engine/game';
import { INDUSTRIES } from '../../engine/data/industries';
import { STARTUP_BY_ID } from '../../engine/data/startups';
import { RIVALS, RIVAL_BY_ID } from '../../engine/data/investors';
import { VOICES, callName } from '../../engine/data/voices';
import { PERSONALITIES } from '../../engine/personalities';
import { analystView } from '../../engine/negotiation';
import { recommend, type Rec } from '../../engine/recommend';
import { industryMetrics } from '../../engine/company';
import { PLAYER } from '../../engine/ledger';
import { fmtMoney, validateInvestment, r2 } from '../../engine/finance';
import type { ChatMsg, Expr, FactKey, Offer, Perk, Room } from '../../engine/types';
import { ArrowRight, Check, ChevronsRight, Eye, FileSearch, Handshake, LogOut, Lock, Scale, ShieldAlert, Sparkles, Star, Swords, Timer, Users } from 'lucide-react';
import { sfx } from '../audio';

const pct = (e: number) => `${(e * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
const first = (id: string) => RIVAL_BY_ID[id]?.name.split(' ')[0] ?? id;
const PERKS: { id: Perk; label: string; desc: string }[] = [
  { id: 'distribution', label: 'Distribution', desc: 'Retail and channel access' },
  { id: 'mentorship', label: 'Mentorship', desc: 'Operating guidance' },
  { id: 'network', label: 'Network', desc: 'Partner and hiring intros' },
  { id: 'board', label: 'Board seat', desc: 'Some founders resist' },
];

/* ------------------------------------------------------------------ dialogue pacing */
/** Messages appear one beat at a time so the room feels live. Click anywhere (or press Space) to skip. */
function useDialogue(room: Room) {
  const instant = useGame((s) => s.settings.fastDialogue || s.settings.reduceMotion);
  const key = `${room.startupId}`;
  const [st, setSt] = useState<{ key: string; n: number }>({ key, n: room.step === 'intro' ? 1 : room.chat.length });
  const n = st.key === key ? st.n : room.step === 'intro' ? 1 : room.chat.length;
  const total = room.chat.length;
  useEffect(() => {
    if (st.key !== key) { setSt({ key, n: instant || room.step !== 'intro' ? total : 1 }); return; }
    if (st.n >= total) return;
    if (instant) { setSt({ key, n: total }); return; }
    const m = room.chat[st.n];
    const delay = m.suspense ? 1500 : m.kind === 'banter' ? 1150 : m.who === 'sys' ? 450 : m.who === 'player' ? 300 : m.who === 'founder' ? 900 : 1050;
    const t = setTimeout(() => setSt({ key, n: st.n + 1 }), delay);
    return () => clearTimeout(t);
  }, [st, total, key, instant, room.step, room.chat]);
  // sound per message as it appears
  const lastN = useRef(n);
  useEffect(() => {
    if (n > lastN.current) {
      const m = room.chat[n - 1];
      if (m) {
        if (m.kind === 'offer' && RIVAL_BY_ID[m.who]) sfx.bid();
        else if (m.suspense) sfx.tension();
        else if (m.kind === 'insight') (m.tone === 'bad' ? sfx.tension : sfx.insight)();
        else if (m.kind === 'banter') sfx.click();
      }
    }
    lastN.current = n;
  }, [n, room.chat]);
  return { shown: room.chat.slice(0, n), busy: n < total, skip: () => setSt({ key, n: total }) };
}

function useWords(text: string, run: boolean): string {
  const instant = useGame((s) => s.settings.reduceMotion || s.settings.fastDialogue);
  const words = useMemo(() => text.split(' '), [text]);
  const [k, setK] = useState(run && !instant ? 0 : words.length);
  useEffect(() => { setK(run && !instant ? 0 : words.length); }, [text, run, instant, words.length]);
  useEffect(() => {
    if (k >= words.length) return;
    const t = setTimeout(() => setK(k + 1), 38);
    return () => clearTimeout(t);
  }, [k, words.length]);
  return words.slice(0, k).join(' ');
}

const exprFor = (shown: ChatMsg[], who: string, fallback: Expr): Expr => {
  for (let i = shown.length - 1; i >= 0; i--) if (shown[i].who === who && shown[i].expr) return shown[i].expr!;
  return fallback;
};

/* ------------------------------------------------------------------ the screen */
export function RoomScreen() {
  const { game: g, act, settings } = useGame();
  const room = g?.room;
  const dlg = useDialogue(room ?? ({ startupId: '', step: 'intro', chat: [] } as unknown as Room));
  const [hintDone, setHintDone] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => { const id = setTimeout(() => { const el = panelRef.current; if (el && el.getBoundingClientRect().bottom > window.innerHeight) el.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, 350); return () => clearTimeout(id); }, [room?.step, room?.startupId]);
  useEffect(() => { if (room) sfx.arrive(); }, [room?.startupId]);
  // when the sharks have finished speaking, the floor passes to the player
  useEffect(() => {
    if (room?.step === 'compete' && !dlg.busy) { const t = setTimeout(() => act((s) => beginDecision(s), { save: false }), 450); return () => clearTimeout(t); }
  }, [room?.step, dlg.busy, room?.startupId]);
  // skip with space
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.code === 'Space' && dlg.busy && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); dlg.skip(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [dlg.busy]);
  if (!g || !room) return null;
  const t = STARTUP_BY_ID[room.startupId];
  const c = g.companies[room.startupId];
  const voice = VOICES[t.personality];
  const shown = dlg.shown;
  const founderMsgs = shown.filter((m) => m.who === 'founder');
  const founderLine = founderMsgs[founderMsgs.length - 1];
  const lastPlayer = [...shown].reverse().find((m) => m.who === 'player');
  const lastIdx = shown.length - 1;
  const showQuestion = lastPlayer && shown.findIndex((m) => m === lastPlayer) >= lastIdx - 1 && lastPlayer.id < (founderLine?.id ?? 0) + 2;
  const done = room.stage === 'done';
  const speaker = shown[lastIdx]?.who;
  const insights = shown.filter((m) => m.kind === 'insight');
  const fExpr = exprFor(shown, 'founder', room.step === 'intro' ? voice.entry : 'neutral');
  const hint = settings.hints && room.no === 1 && g.mode !== 'demo' && !hintDone[room.step];
  const compact = room.step === 'decide' || room.step === 'compete';

  return (
    <div className="relative min-h-[calc(100vh-56px-var(--demo-h,0px))] grain" onClick={() => dlg.busy && dlg.skip()}>
      <div className="absolute inset-0 spot opacity-90 pointer-events-none" />
      <div className="absolute inset-0 vignette pointer-events-none" />
      <div className="relative max-w-[1380px] mx-auto px-4 md:px-6 py-3 flex flex-col gap-3 min-h-[calc(100vh-56px-var(--demo-h,0px))]">
        <Sharks shown={shown} room={room} speaker={speaker} />
        <section className={`grid ${compact ? 'lg:grid-cols-[190px_1fr]' : 'lg:grid-cols-[270px_1fr]'} gap-4 flex-1 transition-[grid-template-columns] duration-500`}>
          {/* ------------------------------------------------ founder */}
          <AnimatePresence mode="wait">
            <motion.div key={room.startupId} initial={{ opacity: 0, x: -70 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 60, damping: 15 }} className="relative">
              <div className={`relative mx-auto ${compact ? 'max-w-[190px]' : 'max-w-[270px]'}`}>
                <div className="absolute -inset-x-6 -top-8 bottom-0 pointer-events-none" style={{ background: 'conic-gradient(from 180deg at 50% -10%, transparent 40%, #c6a66b1c 50%, transparent 60%)' }} />
                <motion.div animate={speaker === 'founder' ? { y: [0, -3, 0] } : {}} transition={{ duration: 0.5 }} className="relative">
                  <Portrait seed={t.founder.name} gender={t.founder.gender} size={270} className="w-full h-auto" accent={INDUSTRIES[t.industry].color} expr={fExpr} />
                  <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-navy via-navy/85 to-transparent">
                    <div className="eyebrow gold">{PERSONALITIES[t.personality].label}</div>
                    <div className={`${compact ? 'text-lg' : 'text-2xl'} font-medium leading-tight`}>{t.founder.name}</div>
                    {!compact && <div className="text-xs text-slate mt-0.5">{t.founder.background}</div>}
                  </div>
                </motion.div>
                <div className={`mt-2 px-1 text-[12.5px] text-slate serif italic gap-2 ${compact ? 'hidden' : 'flex'}`}><Eye size={14} className="text-gold shrink-0 mt-0.5" />{room.suspicion >= 3 ? 'They have dodged more than once. The air is tense.' : room.suspicion >= 1.5 ? 'A flicker of hesitation. They choose their words carefully.' : room.mood < 35 ? 'The founder looks irritated.' : room.step === 'intro' ? room.tell : fExpr === 'happy' || fExpr === 'excited' ? 'Visibly pleased.' : room.tell}</div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* ------------------------------------------------ company + dialogue */}
          <div className="flex flex-col gap-4 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div key={room.startupId} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className={`grid ${compact ? 'md:grid-cols-[150px_1fr]' : 'md:grid-cols-[200px_1fr]'} gap-3`}>
                <div className="panel overflow-hidden">
                  {!compact && <ProductArt id={t.id} industry={t.industry} height={96} />}
                  <div className="p-3 flex gap-3 items-center">
                    <Logo name={t.name} seed={t.id} size={40} industry={t.industry} />
                    <div className="min-w-0"><div className="text-lg font-medium leading-tight truncate">{t.name}</div><div className="eyebrow truncate">{INDUSTRIES[t.industry].label}</div></div>
                  </div>
                </div>
                <AskCard />
              </motion.div>
            </AnimatePresence>

            {/* the founder speaks */}
            <div className={`panel relative ${compact ? 'p-4 min-h-[70px]' : 'p-5 min-h-[104px]'} flex-1 flex flex-col justify-center`} aria-live="polite">
              <div className="absolute left-5 -top-2.5 chip chip-gold">{founderLine ? callName(t.founder.name) : ''}</div>
              {showQuestion && lastPlayer && room.step !== 'intro' && <div className="text-[13px] dim mb-2 flex items-center gap-2"><span className="eyebrow">You</span>{lastPlayer.text}</div>}
              <FounderLine key={founderLine?.id} msg={founderLine} typed={room.step === 'intro' && founderLine?.id === 1} />
              {insights.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  <AnimatePresence initial={false}>
                    {insights.map((m) => (
                      <motion.span key={m.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className={`chip ${m.tone === 'bad' ? 'chip-loss' : 'chip-gold'} !normal-case !tracking-normal !text-[11.5px] !py-1 max-w-full`}>
                        {m.tone === 'bad' ? <ShieldAlert size={12} className="shrink-0" /> : <Star size={12} className="shrink-0" />}<span className="truncate">{m.text}</span>
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              )}
              {dlg.busy && <button className="absolute right-3 bottom-3 btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); dlg.skip(); }}><ChevronsRight size={14} /> Skip</button>}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------- the player's panel */}
        <section ref={panelRef} className="panel p-4 relative">
          {hint && <Coach step={room.step} onDone={() => setHintDone({ ...hintDone, [room.step]: true })} />}
          {room.step === 'intro' && !done && <IntroPanel busy={dlg.busy} skip={dlg.skip} />}
          {room.step === 'probe' && !done && <ProbePanel />}
          {room.step === 'compete' && !done && <CompetePanel busy={dlg.busy} skip={dlg.skip} />}
          {room.step === 'decide' && !done && <DecidePanel busy={dlg.busy} />}
          {done && <div className="text-center text-sm text-slate py-3">The pitch is over.</div>}
        </section>
      </div>

      <FinancialsDrawer />
      <AnimatePresence>{done && dlg.busy === false && <Outcome key="outcome" />}</AnimatePresence>
      <Banner />
      <span className="sr-only">{c.id}</span>
    </div>
  );
}

function FounderLine({ msg, typed }: { msg?: ChatMsg; typed: boolean }) {
  const text = useWords(msg?.text ?? '', typed);
  if (!msg) return null;
  const tone = msg.tone === 'bad' ? 'text-[#e8a39d]' : '';
  return (
    <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`serif text-[clamp(1.1rem,1.9vw,1.55rem)] leading-snug ${tone}`}>
      “{text}{text.length < msg.text.length ? <span className="opacity-40">▍</span> : ''}”
    </motion.p>
  );
}

function AskCard() {
  const g = useGame((s) => s.game!);
  const settings = useGame((s) => s.settings);
  const room = g.room!;
  const c = g.companies[room.startupId];
  const t = STARTUP_BY_ID[room.startupId];
  const f = c.fin;
  const post = c.ask.amount / c.ask.equity;
  const ms = industryMetrics(t, c);
  const head = ms.find((m) => !/^(ARR|GMV|Sector multiple)/.test(m.label)) ?? ms[0];
  const a = analystView(c, t);
  return (
    <div className="panel p-4 flex flex-col gap-3">
      <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
        <div className="eyebrow gold">The ask</div>
        <div className="flex items-baseline gap-2"><span className="mono text-[clamp(1.6rem,3vw,2.4rem)] leading-none">{fmtMoney(c.ask.amount)}</span><span className="text-slate">for</span><span className="mono text-[clamp(1.6rem,3vw,2.4rem)] leading-none gold">{pct(c.ask.equity)}</span></div>
        <div className="text-[12px] dim">values the company at <span className="mono text-ivory">{fmtMoney(post)}</span></div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Metric label="Revenue" value={fmtMoney(f.revenue)} />
        <Metric label="Growth" value={`+${(f.growth * 100).toFixed(0)}%`} tone="pos" />
        <Metric label={head.label} value={head.value} />
      </div>
      {settings.hints && g.difficulty === 'beginner' && (
        <div className="text-[12px] text-slate flex gap-2 items-start"><Scale size={13} className="gold shrink-0 mt-0.5" /><span>Asking <b className="mono text-ivory">{a.mult.toFixed(1)}×</b> revenue; <b className="mono text-ivory">~{a.sector.toFixed(1)}×</b> is typical for this sector and growth. <span className={a.tone === 'bad' ? 'neg' : a.tone === 'good' ? 'pos' : ''}>{a.label}.</span></span></div>
      )}
      <Discovered />
    </div>
  );
}
const Metric = ({ label, value, tone }: { label: string; value: string; tone?: 'pos' }) => (
  <div className="min-w-0"><div className="eyebrow !text-[9.5px] truncate">{label}</div><div className={`mono text-[clamp(1rem,1.7vw,1.35rem)] truncate ${tone === 'pos' ? 'pos' : ''}`}>{value}</div></div>
);

const KEYFACTS: FactKey[] = ['profit', 'cash', 'retention', 'debt', 'moat', 'topCust'];
function Discovered() {
  const g = useGame((s) => s.game!);
  const room = g.room!;
  const c = g.companies[room.startupId];
  const t = STARTUP_BY_ID[room.startupId];
  const items = KEYFACTS.filter((k) => room.revealed[k]);
  if (!items.length) return <div className="text-[12px] dim flex gap-2"><Lock size={12} className="mt-0.5" /> Ask questions to uncover profit, cash, retention and hidden risks.</div>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((k) => <span key={k} className="chip !normal-case !tracking-normal !text-[11.5px]" title={room.revealed[k] === 'verified' ? 'Verified by due diligence' : 'Claimed by the founder'}>{FACT_LABELS[k]}: <b className="mono">{factValue(k, t, c).split(' (')[0]}</b>{room.revealed[k] === 'verified' && <Check size={11} className="pos" />}</span>)}
    </div>
  );
}

/* ------------------------------------------------------------------ the sharks */
const INTEREST = (v: number) => (v >= 0.72 ? 'Hungry' : v >= 0.55 ? 'Keen' : v >= 0.4 ? 'Curious' : 'Cold');
function Sharks({ shown, room, speaker }: { shown: ChatMsg[]; room: Room; speaker?: string }) {
  const g = useGame((s) => s.game!);
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {RIVALS.map((r, i) => {
        const plan = room.plans[r.id];
        const offer = room.offers[r.id];
        const out = room.exclusive || shown.some((m) => m.who === r.id && m.kind === 'out');
        const last = [...shown].reverse().find((m) => m.who === r.id);
        const interest = room.interest[r.id] ?? 0;
        const showOffer = !!offer && shown.some((m) => m.who === r.id && m.kind === 'offer');
        const fallback: Expr = out ? 'sad' : interest > 0.7 ? 'happy' : interest < 0.32 ? 'skeptical' : 'neutral';
        const expr = last?.expr ?? fallback;
        const active = speaker === r.id;
        return (
          <motion.div key={r.id} initial={{ opacity: 0, y: -16 }} animate={{ opacity: out ? 0.55 : 1, y: 0 }} transition={{ delay: 0.15 * i }} className={`panel p-3 relative ${active ? 'ring-1 ring-gold' : ''}`} style={active ? { boxShadow: `inset 0 0 0 1px ${r.color}, 0 0 28px -8px ${r.color}88` } : undefined}>
            <div className="flex gap-3 items-center">
              <motion.div animate={active ? { scale: [1, 1.05, 1] } : {}} transition={{ duration: 0.45 }} className="shrink-0"><Portrait seed={r.id} size={58} accent={r.color} expr={expr} dim={!!out} /></motion.div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] leading-tight truncate font-medium">{first(r.id)}</div>
                <div className="mono text-[10.5px] dim">{fmtMoney(g.investors[r.id].cash, 1)} left</div>
                {room.exclusive ? <div className="eyebrow !text-[9.5px] mt-1.5">Not here</div> : out ? <div className="eyebrow !text-[9.5px] mt-1.5 neg">{plan?.withdrawn ? 'Withdrawn' : 'Out'}</div> : (
                  <div className="mt-1.5" title="How interested this shark looks">
                    <div className="h-[3px] bg-white/10"><motion.div className="h-full" style={{ background: interest > 0.55 ? '#36c98f' : interest > 0.4 ? '#c6a66b' : '#d0605a' }} animate={{ width: `${Math.round(interest * 100)}%` }} transition={{ duration: 0.6 }} /></div>
                    <div className="eyebrow !text-[9px] mt-1">{INTEREST(interest)}</div>
                  </div>
                )}
              </div>
            </div>
            {showOffer && offer && <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} key={`${offer.amount}-${offer.equity}`} className="chip chip-gold mt-2 !normal-case !tracking-normal mono">{fmtMoney(offer.amount, 1)} · {pct(offer.equity)}{offer.partners ? ' · joint' : ''}</motion.div>}
            <div className="mt-2 min-h-[36px]">
              <AnimatePresence mode="wait" initial={false}>
                {last && <motion.div key={last.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[12px] leading-snug text-ivory/85 serif italic line-clamp-3">“{last.text}”</motion.div>}
              </AnimatePresence>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ coach marks (first pitch only) */
const COACH: Record<string, string> = {
  intro: 'Founders ask for money in exchange for equity. ₹50 L for 5% means the whole company is being valued at ₹10 crore.',
  probe: 'You have a few questions. Pick the ones that matter: answers can be spun, and the sharks react to every one.',
  compete: 'Watch the sharks. Their interest meters show who wants it, and each one will make an offer or walk.',
  decide: 'Accept, bid lower, beat a shark, or partner with one. Paying less per percent is how you win.',
};
function Coach({ step, onDone }: { step: string; onDone: () => void }) {
  if (!COACH[step]) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-4 flex items-start gap-3 text-[13px] px-3 py-2.5 bg-gold/10" style={{ boxShadow: 'inset 2px 0 0 #c6a66b' }}>
      <Sparkles size={14} className="gold shrink-0 mt-0.5" /><span className="flex-1">{COACH[step]}</span><button className="text-slate hover:text-ivory text-[11px] uppercase tracking-widest cursor-pointer" onClick={(e) => { e.stopPropagation(); onDone(); }}>Got it</button>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ A: introduction */
function IntroPanel({ busy, skip }: { busy: boolean; skip: () => void }) {
  const { act } = useGame();
  const { game: g } = useGame();
  const room = g!.room!;
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <div className="text-sm text-slate max-w-xl">{room.budgetMax} questions. Choose what to ask, then hear the sharks.</div>
      <div className="flex gap-3">
        <button className="btn btn-danger" onClick={(e) => { e.stopPropagation(); act((s) => walkAway(s)); }}><LogOut size={14} /> I'm out</button>
        <button className="btn btn-gold !px-8" onClick={(e) => { e.stopPropagation(); if (busy) skip(); sfx.click(); act((s) => startPitch(s), { save: false }); }}>Ask your questions <ArrowRight size={15} /></button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ B: investigation */
function ProbePanel() {
  const { game: g, act, setFinancials } = useGame();
  const room = g!.room!;
  const cost = ddCost(g!);
  const left = room.budget;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3"><span className="eyebrow">Your questions</span><div className="flex gap-1.5" aria-label={`${left} left`}>{Array.from({ length: room.budgetMax }, (_, i) => <span key={i} className={`w-3 h-3 ${i < left ? 'bg-gold' : 'bg-white/10'}`} />)}</div><span className="text-[12px] dim">{left} left</span></div>
        <div className="flex gap-2">
          <button className="btn btn-sm" onClick={() => setFinancials(true)}><Eye size={13} /> Full financials</button>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {room.qs.map((id, i) => {
          const q = QBY[id];
          const n = room.asked[id] ?? 0;
          return (
            <button key={id} disabled={left < 1 || n >= 1} onClick={() => act((s) => askQuestion(s, id))}
              className="text-left px-3.5 py-3 bg-white/[.04] hover:bg-white/[.09] disabled:opacity-45 disabled:hover:bg-white/[.04] cursor-pointer disabled:cursor-not-allowed transition-colors flex items-start gap-3 min-h-[56px]" aria-label={q.short}>
              <span className="mono text-[11px] dim mt-0.5 w-3">{i + 1}</span>
              <span className="flex-1 text-[14px] leading-snug">{q.short}</span>
              {n >= 1 && <Check size={15} className="pos shrink-0 mt-0.5" />}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
        <button className="btn btn-sm" disabled={room.ddDone || left < cost} onClick={() => act((s) => orderDueDiligence(s))} title="Uncovers deeper risks and verifies the numbers">
          <FileSearch size={13} /> {room.ddDone ? 'Report received' : `Order full due-diligence report (costs ${cost} ${cost === 1 ? 'question' : 'questions'})`}
        </button>
        <div className="flex gap-3">
          <button className="btn btn-danger" onClick={() => act((s) => walkAway(s))}><LogOut size={14} /> I'm out</button>
          <button className={`btn btn-gold !px-8 ${left === 0 ? 'pulse-ring' : ''}`} onClick={() => act((s) => startNegotiation(s))}>Hear the sharks <ArrowRight size={15} /></button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ C: competition */
function CompetePanel({ busy, skip }: { busy: boolean; skip: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-3 text-slate"><motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.4 }} className="w-2 h-2 bg-gold inline-block" /><span className="text-sm">The sharks are making their moves…</span></div>
      <button className="btn btn-sm" onClick={(e) => { e.stopPropagation(); skip(); }}>{busy ? 'Skip' : 'Continue'} <ChevronsRight size={14} /></button>
    </div>
  );
}

/* ------------------------------------------------------------------ D: decision */
const GUT = { strong: { t: 'Promising', c: 'chip-em' }, even: { t: 'Contested', c: 'chip-gold' }, long: { t: 'Long shot', c: 'chip-loss' } } as const;

function DecidePanel({ busy }: { busy: boolean }) {
  const { game: g, act, settings } = useGame();
  const room = g!.room!;
  const c = g!.companies[room.startupId];
  const t = STARTUP_BY_ID[room.startupId];
  const recs = recommend(g!);
  const [custom, setCustom] = useState(false);
  const over = room.round >= room.maxRounds;
  const offers = (Object.entries(room.offers).filter(([, o]) => o) as [string, Offer][]).sort((a, b) => b[1].amount / b[1].equity - a[1].amount / a[1].equity);
  const run = (r: Rec) => {
    if (r.kind === 'ask') act((s) => acceptFoundersAsk(s));
    else if (r.kind === 'partner') act((s) => proposeJoint(s, r.rival!, r.offer));
    else act((s) => makeOffer(s, r.offer));
  };
  // time pressure (Ruthless): the founder decides when the clock runs out
  const timed = g!.difficulty === 'ruthless' && settings.timer && !over;
  const [left, setLeft] = useState(30);
  const resetKey = `${room.startupId}:${room.round}`;
  useEffect(() => { setLeft(30); }, [resetKey]);
  useEffect(() => {
    if (!timed || busy) return;
    const id = setInterval(() => setLeft((x) => x - 0.25), 250);
    return () => clearInterval(id);
  }, [timed, busy, resetKey]);
  useEffect(() => { if (timed && left <= 0) act((s) => expireDecision(s)); }, [left, timed]);
  return (
    <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2"><span className="eyebrow">Rounds left</span><div className="flex gap-1.5">{Array.from({ length: room.maxRounds }, (_, i) => <span key={i} className={`w-3 h-3 ${i < room.maxRounds - room.round ? 'bg-emerald' : 'bg-white/10'}`} />)}</div></div>
          {timed && <div className="flex items-center gap-2 min-w-[140px]"><Timer size={13} className={left < 8 ? 'neg' : 'dim'} /><div className="h-[4px] flex-1 bg-white/10"><div className="h-full transition-[width] duration-200" style={{ width: `${Math.max(0, (left / 30) * 100)}%`, background: left < 8 ? '#d0605a' : '#c6a66b' }} /></div></div>}
        </div>
        <div className="text-[12px] dim">Cash <span className="mono text-ivory">{fmtMoney(g!.investors[PLAYER].cash)}</span></div>
      </div>

      {/* offers on the table */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        <div className="px-3 py-2.5 bg-white/[.04]"><div className="eyebrow !text-[9.5px] flex items-center gap-1.5"><Logo name={t.name} seed={t.id} size={14} industry={t.industry} /> Founder's ask</div><div className="mono text-[13px] mt-1">{fmtMoney(c.ask.amount, 1)} · {pct(c.ask.equity)}</div><div className="mono text-[10.5px] dim">{fmtMoney(c.ask.amount / c.ask.equity)}</div></div>
        <AnimatePresence>
          {offers.map(([id, o]) => (
            <motion.div key={`${id}-${o.amount}-${o.equity}`} layout initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} className={`px-3 py-2.5 ${id === PLAYER ? 'bg-gold/12' : 'bg-white/[.04]'}`} style={id === PLAYER ? { boxShadow: 'inset 0 0 0 1px #c6a66b88' } : undefined}>
              <div className="eyebrow !text-[9.5px] flex items-center gap-1.5">{id === PLAYER ? 'Your offer' : <><Portrait seed={id} size={14} />{first(id)}</>}{o.partners && <span className="chip chip-em !py-0 !px-1.5">joint</span>}</div>
              <div className="mono text-[13px] mt-1">{fmtMoney(o.amount, 1)} · {pct(o.equity)}</div><div className="mono text-[10.5px] dim">{fmtMoney(o.amount / o.equity)}{o.perks.length ? ` · +${o.perks.length} perk${o.perks.length > 1 ? 's' : ''}` : ''}</div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {room.counter && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="p-3.5 bg-emerald/10 flex items-center justify-between gap-4 flex-wrap" style={{ boxShadow: 'inset 0 0 0 1px #36c98f66' }}>
          <div><div className="eyebrow pos">Founder's counter-offer</div><div className="mono text-lg mt-0.5">{fmtMoney(room.counter.amount)} for {pct(room.counter.equity)} <span className="dim text-xs">· values at {fmtMoney(room.counter.amount / room.counter.equity)}</span></div></div>
          <button className="btn btn-emerald" onClick={() => act((s) => acceptCounter(s))}><Handshake size={15} /> Accept counter</button>
        </motion.div>
      )}

      {over ? <div className="text-sm gold py-2">No rounds left. The founder is deciding…</div> : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {recs.map((r) => (
              <button key={r.id} disabled={!r.enabled} onClick={() => run(r)} title={r.why}
                className={`text-left p-3.5 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 transition-all hover:-translate-y-px ${r.kind === 'ask' ? 'bg-emerald/10 hover:bg-emerald/20' : r.kind === 'beat' || r.kind === 'partner' ? 'bg-gold/10 hover:bg-gold/20' : 'bg-white/[.05] hover:bg-white/[.1]'}`}>
                <div className="flex items-center justify-between gap-2"><span className="font-medium text-[15px] flex items-center gap-2">{r.kind === 'partner' ? <Users size={14} /> : r.kind === 'beat' || r.kind === 'aggressive' ? <Swords size={14} /> : r.kind === 'ask' ? <Check size={14} /> : <Handshake size={14} />}{r.label}</span>
                  {r.enabled && <span className={`chip ${GUT[r.gut].c} !text-[9px]`}>{GUT[r.gut].t}</span>}</div>
                <div className="mono text-[12px] text-slate mt-1.5 leading-relaxed">{r.sub}</div>
                {!r.enabled && r.why && <div className="text-[11px] neg mt-1">{r.why}</div>}
              </button>
            ))}
            <button onClick={() => setCustom(!custom)} className={`text-left p-3.5 cursor-pointer transition-colors ${custom ? 'bg-gold/15' : 'bg-white/[.05] hover:bg-white/[.1]'}`}>
              <span className="font-medium text-[15px] flex items-center gap-2"><Scale size={14} /> Custom offer</span>
              <div className="text-[12px] text-slate mt-1.5">Set your own amount, equity and perks.</div>
            </button>
          </div>
          {custom && <Custom />}
        </>
      )}
      <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
        <div className="flex gap-2">
          <button className="btn btn-sm" disabled={over || room.strategicPitched} onClick={() => act((s) => strategicPitch(s))} title="Tell the founder what you bring beyond money (uses a round)"><Sparkles size={13} /> Pitch my value</button>
          <button className="btn btn-sm" disabled={!room.offers.player} onClick={() => act((s) => withdrawOffer(s))}>Withdraw my offer</button>
        </div>
        <button className="btn btn-danger" onClick={() => act((s) => walkAway(s))}><LogOut size={14} /> I'm out</button>
      </div>
    </div>
  );
}

function Custom() {
  const { game: g, act } = useGame();
  const room = g!.room!;
  const c = g!.companies[room.startupId];
  const cash = g!.investors[PLAYER].cash;
  const [amount, setAmount] = useState(String(Math.min(c.ask.amount, Math.floor(cash))));
  const [eq, setEq] = useState(String(+(c.ask.equity * 100).toFixed(2)));
  const [perks, setPerks] = useState<Perk[]>([]);
  const a = parseFloat(amount);
  const e = parseFloat(eq) / 100;
  const post = a / e;
  const val = validateInvestment(cash, a, e, 0.49);
  const ask = c.ask.amount / c.ask.equity;
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="p-4 bg-white/[.04] grid md:grid-cols-[1fr_1fr_1.2fr] gap-5 items-start">
      <div>
        <label className="eyebrow">Investment (₹ lakh)</label>
        <input className="input mt-1.5" inputMode="decimal" value={amount} onChange={(x) => setAmount(x.target.value)} />
        <input type="range" className="mt-3" min={5} max={Math.max(10, Math.floor(Math.min(cash, c.ask.amount * 2)))} step={5} value={Math.min(parseFloat(amount) || 5, Math.max(10, Math.floor(Math.min(cash, c.ask.amount * 2))))} onChange={(x) => setAmount(x.target.value)} aria-label="amount" />
      </div>
      <div>
        <label className="eyebrow">Equity (%)</label>
        <input className="input mt-1.5" inputMode="decimal" value={eq} onChange={(x) => setEq(x.target.value)} />
        <input type="range" className="mt-3" min={0.5} max={40} step={0.25} value={Math.min(40, Math.max(0.5, parseFloat(eq) || 0.5))} onChange={(x) => setEq(x.target.value)} aria-label="equity" />
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-[12px]">
          <div><div className="eyebrow !text-[9px]">Post-money</div><div className="mono">{Number.isFinite(post) ? fmtMoney(post) : '—'}</div></div>
          <div><div className="eyebrow !text-[9px]">Pre-money</div><div className="mono">{Number.isFinite(post) ? fmtMoney(post - a) : '—'}</div></div>
          <div><div className="eyebrow !text-[9px]">vs. ask</div><div className={`mono ${post >= ask ? 'neg' : 'pos'}`}>{Number.isFinite(post) ? `${(post / ask * 100).toFixed(0)}%` : '—'}</div></div>
        </div>
        <div className="flex flex-wrap gap-1.5">{PERKS.map((p) => <button key={p.id} title={p.desc} onClick={() => setPerks(perks.includes(p.id) ? perks.filter((x) => x !== p.id) : [...perks, p.id])} className={`chip cursor-pointer ${perks.includes(p.id) ? 'chip-gold' : ''}`}>{perks.includes(p.id) && <Check size={10} />}{p.label}</button>)}</div>
        {!val.ok && Number.isFinite(a) && <div className="text-xs neg">{val.reason}</div>}
        <button className="btn btn-gold w-full" disabled={!val.ok} onClick={() => act((s) => makeOffer(s, { by: PLAYER, amount: r2(a), equity: e, perks }))}><Handshake size={14} /> Make this offer</button>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ full financials drawer */
function FinancialsDrawer() {
  const { game: g, financials, setFinancials, act } = useGame();
  const room = g?.room;
  if (!g || !room) return null;
  const c = g.companies[room.startupId];
  const t = STARTUP_BY_ID[room.startupId];
  const rows: FactKey[] = ['gm', 'profit', 'opex', 'cash', 'burn', 'debt', 'breakeven', 'cac', 'retention', 'topCust', 'market', 'competitors', 'moat', 'fullTime', 'personal', 'mfg', 'challenge', 'scale', 'use', 's1', 's2', 'w1', 'w2'];
  const rev = room.revealed;
  const cost = ddCost(g);
  const metrics = industryMetrics(t, c);
  const locked = (label: string) => (/churn|repeat|renewal|active|reorder/i.test(label) && !rev.retention) || (/inventory/i.test(label) && !rev.gm) || (/debt/i.test(label) && !rev.debt);
  return (
    <AnimatePresence>
      {financials && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 z-40" onClick={() => setFinancials(false)} />
          <motion.aside initial={{ x: 480 }} animate={{ x: 0 }} exit={{ x: 480 }} transition={{ type: 'spring', stiffness: 220, damping: 28 }} className="fixed right-0 top-0 bottom-0 w-[min(460px,100vw)] z-50 bg-obs overflow-y-auto p-5" style={{ boxShadow: '-20px 0 60px #000a' }}>
            <div className="flex items-center justify-between"><div><div className="eyebrow gold">Full financials</div><div className="text-xl font-medium">{t.name}</div></div><button className="btn btn-sm" onClick={() => setFinancials(false)}>Close</button></div>
            <div className="text-[12px] dim mt-2">Only what you have uncovered is shown. Claimed figures come from the founder; verified ones from due diligence.</div>
            <button className="btn btn-sm mt-3 w-full" disabled={room.ddDone || room.budget < cost || room.stage !== 'pitch'} onClick={() => act((s) => orderDueDiligence(s))}><FileSearch size={13} /> {room.ddDone ? 'Due-diligence report received' : `Order report (costs ${cost} ${cost === 1 ? 'question' : 'questions'})`}</button>
            <div className="mt-4 divide-y divide-white/5 text-[13px]">
              {rows.map((k) => {
                const trust = rev[k];
                const risk = k.startsWith('w');
                return (
                  <div key={k} className={`py-2 flex justify-between gap-3 ${trust ? '' : 'locked px-2'}`}>
                    <span className={risk && trust ? 'neg flex items-center gap-1' : 'text-slate'}>{risk && trust && <ShieldAlert size={12} />}{FACT_LABELS[k]}</span>
                    {trust ? <span className="mono text-right text-[12px]">{factValue(k, t, c)} <span className={`ml-1 text-[9px] uppercase tracking-wider ${trust === 'verified' ? 'pos' : 'text-gold'}`}>{trust === 'verified' ? 'verified' : 'claimed'}</span></span> : <Lock size={11} />}
                  </div>
                );
              })}
            </div>
            <div className="eyebrow mt-5 mb-2">Unit economics · {t.kind}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
              {metrics.map((m) => <div key={m.label} className="flex justify-between gap-2"><span className="text-slate">{m.label}</span>{locked(m.label) ? <Lock size={11} className="mt-1 text-slate" /> : <span className="mono">{m.value}</span>}</div>)}
            </div>
            <div className="text-[11px] dim mt-4 leading-relaxed"><span className="eyebrow">Funding history</span><br />{t.funding}<br /><span className="eyebrow">Cap table</span><br />Founders {(c.cap.founder * 100).toFixed(0)}% · ESOP {(c.cap.esop * 100).toFixed(0)}% · Earlier investors {(c.cap.legacy * 100).toFixed(0)}%</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ result of the pitch */
function Outcome() {
  const { act } = useGame();
  // Freeze everything on first render: while this overlay animates out, the game has already
  // moved on to the next pitch (room.result is gone), so reading live state would crash.
  const [snap] = useState(() => {
    const g = useGame.getState().game!;
    const room = g.room!;
    const seg = currentSegment(g);
    return {
      room,
      res: room.result!,
      lastInRound: seg?.kind === 'pitches' && g.season.inSeg + 1 >= seg.n,
      cashNow: g.investors[PLAYER].cash,
      ask: g.companies[room.startupId].ask,
    };
  });
  const { room, res, lastInRound, cashNow, ask } = snap;
  const t = STARTUP_BY_ID[room.startupId];
  const deal = res.deal;
  const mine = deal?.investors.find((i) => i.id === PLAYER);
  const rivalWin = deal?.investors.find((i) => i.id !== PLAYER && i.id !== 'outside');
  const line = [...room.chat].reverse().find((m) => (m.kind === 'result') && (res.winner === 'player' ? m.who !== 'founder' : true));
  const won = res.winner === 'player';
  useEffect(() => { if (won) { const id = setTimeout(() => sfx.cash(), 700); return () => clearTimeout(id); } }, [won]);
  const post = deal?.post ?? 0;
  const delta = mine && deal ? 1 - post / (ask.amount / ask.equity) : 0;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 18 }} className="panel w-full max-w-[560px] p-7 text-center relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px" style={{ background: won ? 'linear-gradient(90deg,transparent,#36c98f,transparent)' : 'linear-gradient(90deg,transparent,#d0605a,transparent)' }} />
        {won && mine ? (
          <>
            <motion.div initial={{ scale: 2.2, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: -3 }} transition={{ type: 'spring', stiffness: 180, damping: 14, delay: 0.1 }} className="inline-block border-2 border-emerald text-emerald px-6 py-1 tracking-[.4em] text-xl font-semibold">DEAL</motion.div>
            <div className="mt-5 flex justify-center"><Logo name={t.name} seed={t.id} size={54} industry={t.industry} /></div>
            <div className="serif text-3xl mt-2">{t.name}</div>
            <div className="mono text-lg mt-3">You put in <span className="gold">{fmtMoney(mine.amount)}</span> for <span className="gold">{pct(mine.equity)}</span></div>
            <div className="text-[13px] text-slate mt-1">Valuation <span className="mono text-ivory">{fmtMoney(post)}</span>{Math.abs(delta) > 0.01 && <> · <span className={delta > 0 ? 'pos' : 'neg'}>{delta > 0 ? `${(delta * 100).toFixed(0)}% under` : `${(-delta * 100).toFixed(0)}% over`} the ask</span></>}</div>
            {deal && deal.investors.length > 1 && <div className="text-[12px] text-slate mt-1">Joint with {deal.investors.filter((i) => i.id !== PLAYER).map((i) => first(i.id)).join(' & ')}</div>}
            <div className="mt-5 flex items-baseline justify-center gap-3"><span className="eyebrow">Capital</span><Counter from={cashNow + mine.amount} to={cashNow} fmt={(n) => fmtMoney(n)} className="text-2xl" tick /><span className="neg mono text-sm">−{fmtMoney(mine.amount)}</span></div>
            {res.reason && <div className="text-[12px] neg mt-3">{res.reason}</div>}
            {line && <div className="serif italic text-slate text-[14px] mt-4">{RIVAL_BY_ID[line.who] ? `${first(line.who)}: ` : ''}“{line.text}”</div>}
          </>
        ) : res.winner === 'rival' && rivalWin ? (
          <>
            <div className="flex justify-center"><Portrait seed={rivalWin.id} size={96} accent={RIVAL_BY_ID[rivalWin.id].color} expr="smug" ring /></div>
            <div className="serif text-3xl mt-4">{first(rivalWin.id)} takes {t.name}</div>
            <div className="mono text-[15px] text-slate mt-2">{fmtMoney(rivalWin.amount)} for {pct(rivalWin.equity)}</div>
            {line && <div className="serif italic text-[15px] mt-4">“{line.text}”</div>}
            <div className="text-[12px] dim mt-3">The founder chose a different partner. This one may come back to haunt you.</div>
          </>
        ) : (
          <>
            <div className="serif text-3xl">No deal</div>
            <div className="text-[14px] text-slate mt-3">{res.reason || 'You passed on this opportunity.'}</div>
            <div className="text-[12px] dim mt-3">Cash untouched: <span className="mono text-ivory">{fmtMoney(cashNow)}</span>. Whether you were right will be revealed later.</div>
          </>
        )}
        <button autoFocus className="btn btn-gold mt-7 !px-10" onClick={() => { sfx.click(); act((s) => continueAfterDeal(s)); }}>{lastInRound ? 'See what happens next' : 'Next founder'} <ArrowRight size={15} /></button>
      </motion.div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ round banner */
function Banner() {
  const { game: g, act } = useGame();
  const banner = g?.season.banner;
  const round = g ? roundOf(g) : null;
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => act((s) => dismissBanner(s)), 2600);
    return () => clearTimeout(t);
  }, [banner]);
  return (
    <AnimatePresence>
      {banner && g && (
        <motion.div key="banner" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} onClick={() => act((s) => dismissBanner(s))} className="fixed inset-0 z-50 flex items-center justify-center bg-navy/90 cursor-pointer text-center p-6">
          <div>
            <motion.div initial={{ opacity: 0, letterSpacing: '0.1em' }} animate={{ opacity: 1, letterSpacing: '0.45em' }} transition={{ duration: 1.2 }} className="eyebrow gold">{g.season.mode !== 'career' ? `${Math.min(g.pitchNo + 1, totalPitches(g))} of ${totalPitches(g)}` : `Pitch ${g.pitchNo + 1} of ${totalPitches(g)}`}</motion.div>
            <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.8 }} className="serif text-[clamp(2rem,5vw,4rem)] mt-4">{banner}</motion.h2>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} className="text-slate mt-4 text-lg">{round?.blurb}</motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
