import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../store/useGame';
import { Logo, Portrait } from '../components/art';
import { Bar as MiniBar } from '../components/ui';
import { advisoryCap, investFollowOn, SUPPORT_ACTIONS, sellPosition, secondaryDiscount, supportCompany, totalPitches } from '../../engine/game';
import { ACHIEVEMENTS, RIVAL_BY_ID } from '../../engine/data/investors';
import { INDUSTRIES } from '../../engine/data/industries';
import { STARTUP_BY_ID } from '../../engine/data/startups';
import { PHASE_PARAMS } from '../../engine/valuation';
import { PLAYER, investorStats } from '../../engine/ledger';
import { leaderboard } from '../../engine/scoring';
import { SLOTS, deleteSave, listSaves, listLegacy, importLegacy, type Slot } from '../../engine/save';
import { fmtMoney } from '../../engine/finance';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, Download, Save, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { sfx } from '../audio';

const tip = { contentStyle: { background: '#0b1019', border: '1px solid #2a3547', borderRadius: 0, fontSize: 12, fontFamily: 'JetBrains Mono Variable' }, labelStyle: { color: '#8290a4' } };
const TITLES = { portfolio: 'Your portfolio', standings: 'The table', market: 'The Market Brief', menu: 'Menu' } as const;

export function Drawers() {
  const { drawer, setDrawer, game: g } = useGame();
  return (
    <AnimatePresence>
      {drawer && g && (
        <>
          <motion.div key="bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/55 z-40" onClick={() => setDrawer(null)} />
          <motion.aside key="panel" initial={{ x: 600 }} animate={{ x: 0 }} exit={{ x: 600 }} transition={{ type: 'spring', stiffness: 230, damping: 30 }} className="fixed right-0 top-0 bottom-0 w-[min(580px,100vw)] z-50 bg-obs overflow-y-auto" style={{ boxShadow: '-20px 0 60px #000a' }} role="dialog" aria-label={TITLES[drawer]}>
            <div className="sticky top-0 z-10 bg-obs/95 backdrop-blur px-5 h-14 flex items-center justify-between border-b hair"><div className="serif text-xl">{TITLES[drawer]}</div><button className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setDrawer(null)}><X size={16} /></button></div>
            <div className="p-5">
              {drawer === 'portfolio' && <PortfolioPane />}
              {drawer === 'standings' && <StandingsPane />}
              {drawer === 'market' && <MarketPane />}
              {drawer === 'menu' && <MenuPane />}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

const Stat = ({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'pos' | 'neg' | 'gold' }) => (
  <div><div className="eyebrow !text-[9.5px]">{label}</div><div className={`mono text-[15px] mt-1 ${tone ?? ''}`}>{value}</div></div>
);

/* ------------------------------------------------------------------ portfolio */
function PortfolioPane() {
  const { game: g, companyId, openCompany } = useGame();
  if (!g) return null;
  if (companyId && g.companies[companyId]) return <CompanyPane id={companyId} back={() => openCompany(null)} />;
  const st = investorStats(g, PLAYER);
  const rows = Object.values(g.investors[PLAYER].positions).map((p) => {
    const c = g.companies[p.companyId];
    const t = STARTUP_BY_ID[p.companyId];
    const live = c.status === 'active' && !p.closed ? (c.cap[PLAYER] ?? 0) * c.valuation : 0;
    return { p, c, t, live, moic: p.investedTotal ? (live + p.proceedsTotal) / p.investedTotal : 0 };
  }).sort((a, b) => Number(a.p.closed) - Number(b.p.closed) || b.live - a.live);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4">
        <Stat label="Net worth" value={fmtMoney(st.netWorth)} tone="gold" />
        <Stat label="Available cash" value={fmtMoney(st.cash)} />
        <Stat label="Portfolio value (paper)" value={fmtMoney(st.portfolio)} />
        <Stat label="Capital invested" value={fmtMoney(st.invested)} />
        <Stat label="Realised" value={`${st.realized >= 0 ? '+' : ''}${fmtMoney(st.realized)}`} tone={st.realized >= 0 ? 'pos' : 'neg'} />
        <Stat label="Unrealised" value={`${st.unrealized >= 0 ? '+' : ''}${fmtMoney(st.unrealized)}`} tone={st.unrealized >= 0 ? 'pos' : 'neg'} />
        <Stat label="MOIC" value={st.invested ? `${st.moic.toFixed(2)}×` : '—'} tone={st.moic >= 1 ? 'pos' : 'neg'} />
        <Stat label="Active · exits · failed" value={`${st.active} · ${st.exits} · ${st.failures}`} />
      </div>
      {rows.length === 0 ? <div className="text-sm dim py-8 text-center">You have not invested yet. Your first deal will appear here.</div> : (
        <div className="space-y-1.5">
          {rows.map(({ p, c, t, live, moic }) => (
            <button key={p.companyId} onClick={() => openCompany(p.companyId)} className="w-full text-left flex items-center gap-3 px-3 py-2.5 bg-white/[.04] hover:bg-white/[.08] cursor-pointer">
              <Logo name={t.name} seed={t.id} size={34} industry={t.industry} />
              <div className="flex-1 min-w-0"><div className="text-[14px] truncate">{t.name}</div><div className="text-[11px] dim">{(c.cap[PLAYER] ? (c.cap[PLAYER] * 100).toFixed(1) + '% · ' : '')}{INDUSTRIES[t.industry].label}</div></div>
              <span className={`chip ${c.status === 'active' ? (p.closed ? '' : 'chip-em') : c.status === 'bankrupt' ? 'chip-loss' : 'chip-gold'}`}>{p.closed && c.status === 'active' ? 'sold' : c.status}</span>
              <div className="text-right"><div className="mono text-[13px]">{fmtMoney(live + p.proceedsTotal)}</div><div className={`mono text-[11px] ${moic >= 1 ? 'pos' : 'neg'}`}>{moic.toFixed(2)}×</div></div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CompanyPane({ id, back }: { id: string; back: () => void }) {
  const { game: g, act } = useGame();
  const [amt, setAmt] = useState(25);
  if (!g) return null;
  const c = g.companies[id];
  const t = STARTUP_BY_ID[id];
  const pos = g.investors[PLAYER].positions[id];
  const pct = c.cap[PLAYER] ?? 0;
  const held = !!pos && !pos.closed && c.status === 'active' && pct > 0;
  const live = c.status === 'active' ? pct * c.valuation : 0;
  const total = pos ? live + pos.proceedsTotal : 0;
  const cash = g.investors[PLAYER].cash;
  const canAct = g.phase === 'room' || g.phase === 'deal' || g.phase === 'reveal';
  const hist = c.hist.filter((h) => h.year >= c.year0).map((h) => ({ year: `Y${h.year}`, revenue: h.revenue, valuation: h.valuation > 0 ? h.valuation : undefined }));
  return (
    <div className="space-y-5">
      <button className="btn btn-ghost btn-sm" onClick={back}><ArrowLeft size={13} /> Portfolio</button>
      <div className="flex items-center gap-4"><Logo name={t.name} seed={t.id} size={52} industry={t.industry} /><div><div className="serif text-2xl leading-tight">{t.name}</div><div className="text-[12px] text-slate">{INDUSTRIES[t.industry].label} · {t.founder.name}</div></div><span className={`chip ml-auto ${c.status === 'active' ? 'chip-em' : c.status === 'bankrupt' ? 'chip-loss' : 'chip-gold'}`}>{c.status}</span></div>
      <div className="grid grid-cols-3 gap-x-5 gap-y-4">
        <Stat label="Invested" value={pos ? fmtMoney(pos.investedTotal) : '—'} />
        <Stat label="Ownership" value={`${(pct * 100).toFixed(2)}%`} tone="gold" />
        <Stat label="Return" value={pos && pos.investedTotal ? `${(total / pos.investedTotal).toFixed(2)}×` : '—'} tone={pos && total >= pos.investedTotal ? 'pos' : 'neg'} />
        <Stat label="Entry valuation" value={fmtMoney(pos?.entryPost ?? c.entryPost)} />
        <Stat label="Valuation now" value={fmtMoney(c.status === 'active' ? c.valuation : c.exit?.equityValue ?? 0)} />
        <Stat label="Revenue" value={fmtMoney(c.fin.revenue)} />
      </div>
      <div className="h-44"><ResponsiveContainer><ComposedChart data={hist} margin={{ left: -14, right: 6, top: 6 }}><CartesianGrid stroke="#19222f" vertical={false} /><XAxis dataKey="year" stroke="#4b586b" tick={{ fontSize: 10 }} tickLine={false} /><YAxis stroke="#4b586b" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><Tooltip {...tip} formatter={(v) => fmtMoney(Number(v))} /><Bar dataKey="revenue" fill="#2a3a54" name="Revenue" /><Line dataKey="valuation" stroke="#c6a66b" strokeWidth={2} dot={false} name="Valuation" /></ComposedChart></ResponsiveContainer></div>
      <div>
        <div className="eyebrow mb-2">Founder updates</div>
        {c.updates.length === 0 ? <div className="text-sm dim">Nothing yet.</div> : <div className="space-y-2">{[...c.updates].reverse().slice(0, 6).map((u, i) => <div key={i} className="flex gap-3 text-[13px]"><span className="mono dim w-8 shrink-0">Y{u.year}</span><span>{u.text}</span></div>)}</div>}
      </div>
      {held && (
        <div className="space-y-3">
          <div className="flex justify-between items-baseline"><div className="eyebrow">Help this company</div><div className="mono text-[11px] dim">{g.advisoryUsed}/{advisoryCap(g)} used this round</div></div>
          <div className="grid grid-cols-2 gap-2">
            {SUPPORT_ACTIONS.map((a) => {
              const done = g.supportLog.includes(`${id}:${a.id}`);
              return <button key={a.id} title={a.desc} disabled={!canAct || done || g.advisoryUsed + a.adv > advisoryCap(g)} onClick={() => act((s) => supportCompany(s, id, a.id))} className="btn btn-sm !justify-between"><span>{a.label}</span><span className="mono text-[10px]">{done ? 'done' : '1'}</span></button>;
            })}
          </div>
          <div className="eyebrow pt-2">Invest more (at today's valuation)</div>
          <div className="flex gap-2 items-center">{[25, 50, 100].map((x) => <button key={x} onClick={() => setAmt(x)} className={`chip cursor-pointer ${amt === x ? 'chip-gold' : ''}`}>{fmtMoney(x)}</button>)}<button className="btn btn-gold btn-sm ml-auto" disabled={!canAct || amt > cash} onClick={() => act((s) => investFollowOn(s, id, amt))}>Invest {fmtMoney(amt)}</button></div>
          <div className="eyebrow pt-2">Sell part of your stake ({Math.round((1 - secondaryDiscount(g)) * 100)}% discount)</div>
          <div className="flex gap-2">{[0.25, 0.5, 1].map((f) => <button key={f} disabled={!canAct} className="btn btn-sm flex-1" onClick={() => { if (f < 1 || window.confirm(`Sell your entire stake in ${t.name} for about ${fmtMoney(live * secondaryDiscount(g))}?`)) act((s) => sellPosition(s, id, f)); }}>{f * 100}%<span className="mono text-[10px] dim ml-1.5">{fmtMoney(live * f * secondaryDiscount(g))}</span></button>)}</div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ the table */
function StandingsPane() {
  const { game: g } = useGame();
  const [tab, setTab] = useState<'table' | 'trophies'>('table');
  if (!g) return null;
  const rows = leaderboard(g);
  return (
    <div>
      <div className="flex gap-1 border-b hair mb-5">{(['table', 'trophies'] as const).map((k) => <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 text-[12px] tracking-[.14em] uppercase cursor-pointer ${tab === k ? 'text-ivory border-b border-gold' : 'text-slate'}`}>{k === 'table' ? 'Leaderboard' : `Trophies ${g.achievements.length}/${ACHIEVEMENTS.length}`}</button>)}</div>
      {tab === 'table' ? (
        <div className="space-y-2">
          {rows.map((r, i) => {
            const me = r.id === PLAYER;
            const rv = RIVAL_BY_ID[r.id];
            return (
              <div key={r.id} className={`px-3 py-3 ${me ? 'bg-gold/12' : 'bg-white/[.04]'}`} style={me ? { boxShadow: 'inset 0 0 0 1px #c6a66b66' } : undefined}>
                <div className="flex items-center gap-3"><span className="mono text-lg w-5">{i + 1}</span>{rv ? <Portrait seed={r.id} size={38} accent={rv.color} /> : <Portrait seed={`avatar-${g.player.avatar}`} size={38} />}<div className="flex-1 min-w-0"><div className="truncate">{me ? g.player.name : rv.name}</div><div className="text-[11px] dim">{rv ? rv.title : 'You'}</div></div><div className="mono text-[16px] gold">{fmtMoney(r.netWorth)}</div></div>
                <div className="grid grid-cols-4 gap-2 mt-2.5 text-[11px] text-slate"><span>Cash <b className="mono text-ivory">{fmtMoney(r.cash, 1)}</b></span><span>Portfolio <b className="mono text-ivory">{fmtMoney(r.portfolio, 1)}</b></span><span>Deals <b className="mono text-ivory">{r.deals}</b></span><span>Exits / failed <b className="mono text-ivory">{r.exits}/{r.failures}</b></span></div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {ACHIEVEMENTS.map((a) => {
            const got = g.achievements.includes(a.id);
            return <div key={a.id} className={`px-3 py-3 flex gap-3 ${got ? 'bg-gold/12' : 'bg-white/[.03] opacity-60'}`}><span className={`w-8 h-8 flex items-center justify-center mono ${got ? 'gold' : 'dim'}`}>{got ? '★' : '·'}</span><div><div className="text-[14px]">{a.name}</div><div className="text-[12px] text-slate">{a.desc}</div></div></div>;
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ market brief */
function MarketPane() {
  const { game: g } = useGame();
  if (!g) return null;
  const m = g.market;
  const ph = PHASE_PARAMS[m.phase];
  const trends = Object.entries(m.trend).sort((a, b) => b[1] - a[1]);
  const hot = trends.slice(0, 3), cold = trends.slice(-3).reverse();
  const news = [...g.news].filter((n) => n.kind !== 'deal').slice(-14).reverse();
  return (
    <div className="space-y-6">
      <div>
        <div className="eyebrow gold">Year {m.year} · {ph.label}</div>
        <div className="grid grid-cols-3 gap-4 mt-3">
          <div><div className="eyebrow !text-[9.5px]">Interest rate</div><div className="mono text-lg">{m.rate.toFixed(1)}%</div></div>
          <div><div className="eyebrow !text-[9.5px]">Consumer demand</div><div className={`mono text-lg ${m.demand >= 1 ? 'pos' : 'neg'}`}>{(m.demand * 100).toFixed(0)}</div></div>
          <div><div className="eyebrow !text-[9.5px]">Funding available</div><MiniBar v={m.funding} color={m.funding > 0.55 ? '#36c98f' : '#d0605a'} h={5} /></div>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-5 text-[12px]">
          <div><div className="eyebrow pos mb-1.5">Hot sectors</div>{hot.map(([k, v]) => <div key={k} className="flex justify-between"><span>{INDUSTRIES[k as keyof typeof INDUSTRIES].label}</span><span className="mono pos">+{(v * 100).toFixed(0)}</span></div>)}</div>
          <div><div className="eyebrow neg mb-1.5">Cold sectors</div>{cold.map(([k, v]) => <div key={k} className="flex justify-between"><span>{INDUSTRIES[k as keyof typeof INDUSTRIES].label}</span><span className="mono neg">{(v * 100).toFixed(0)}</span></div>)}</div>
        </div>
      </div>
      <div>
        <div className="eyebrow mb-3">Headlines</div>
        <div className="space-y-3">{news.map((n, i) => <div key={i} className="flex gap-3 text-[13.5px] leading-snug"><span className={`mt-1.5 w-1.5 h-1.5 shrink-0 ${n.tone === 'up' ? 'bg-emerald' : n.tone === 'down' ? 'bg-loss' : 'bg-slate'}`} /><div><div>{n.headline}</div><div className="text-[10.5px] dim mt-0.5">Year {n.year}</div></div></div>)}{news.length === 0 && <div className="text-sm dim">No headlines yet.</div>}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ menu */
function MenuPane() {
  const { game: g, settings, setSettings, saveSlot, loadSlot, quit, newGame, slotTick, setDrawer } = useGame();
  const [confirm, setConfirm] = useState(false);
  void slotTick;
  const saves = listSaves();
  const legacy = listLegacy();
  const Toggle = ({ on, set, label, hint }: { on: boolean; set: () => void; label: string; hint?: string }) => (
    <div className="flex items-center justify-between gap-4"><div><div className="text-[14px]">{label}</div>{hint && <div className="text-[11px] dim">{hint}</div>}</div><button role="switch" aria-checked={on} className={`btn btn-sm min-w-[64px] ${on ? 'btn-gold' : ''}`} onClick={set}>{on ? 'On' : 'Off'}</button></div>
  );
  return (
    <div className="space-y-7">
      <section className="space-y-4">
        <div className="eyebrow">Sound and display</div>
        <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-[14px]">{settings.sound ? <Volume2 size={16} /> : <VolumeX size={16} />} Sound effects</span><button role="switch" aria-checked={settings.sound} className={`btn btn-sm min-w-[64px] ${settings.sound ? 'btn-gold' : ''}`} onClick={() => { setSettings({ sound: !settings.sound }); setTimeout(() => sfx.notify(), 60); }}>{settings.sound ? 'On' : 'Muted'}</button></div>
        <div><div className="eyebrow mb-1.5">Volume {Math.round(settings.volume * 100)}%</div><input type="range" min={0} max={1} step={0.05} value={settings.volume} aria-label="Volume" onChange={(e) => setSettings({ volume: parseFloat(e.target.value) })} onMouseUp={() => sfx.deal()} /></div>
        <Toggle on={settings.reduceMotion} set={() => setSettings({ reduceMotion: !settings.reduceMotion })} label="Reduce motion" hint="Removes animation, counters and typing effects" />
        <Toggle on={settings.fastDialogue} set={() => setSettings({ fastDialogue: !settings.fastDialogue })} label="Fast dialogue" hint="Show every line at once" />
        <Toggle on={settings.hints} set={() => setSettings({ hints: !settings.hints })} label="Coaching hints" hint="Tips during your first pitch" />
        <Toggle on={settings.timer} set={() => setSettings({ timer: !settings.timer })} label="Ruthless time pressure" hint="30-second clock on decisions (Ruthless only)" />
      </section>
      <section>
        <div className="eyebrow mb-3">Saved games</div>
        <div className="text-[11px] dim mb-3">Progress is saved automatically after every decision (autosave).</div>
        <div className="space-y-2">
          {SLOTS.map((slot) => {
            const m = saves.find((x) => x.slot === slot);
            return (
              <div key={slot} className="flex items-center gap-3 p-3 bg-white/[.03]">
                <div className="w-16 eyebrow">{slot === 'auto' ? 'Auto' : `Slot ${slot}`}</div>
                <div className="flex-1 text-[12px] min-w-0">{m ? <><div className="truncate">{m.name} · {m.phase === 'room' || m.phase === 'deal' ? `pitch ${Math.min(m.pitch + 1, m.total)}` : m.phase === 'ended' ? 'finished' : `after pitch ${m.pitch}`}/{m.total}{m.mode === 'career' ? ' · career' : ''} · <span className="mono gold">{fmtMoney(m.netWorth)}</span></div><div className="dim text-[10.5px]">{new Date(m.savedAt).toLocaleString()}</div></> : <span className="dim">Empty</span>}</div>
                {slot !== 'auto' && <button className="btn btn-sm" disabled={!g} aria-label="Save" onClick={() => saveSlot(slot)}><Save size={13} /></button>}
                <button className="btn btn-sm" disabled={!m} aria-label="Load" onClick={() => { if (loadSlot(slot)) setDrawer(null); }}><Download size={13} /></button>
                {slot !== 'auto' && <button className="btn btn-sm btn-ghost btn-danger" disabled={!m} aria-label="Delete" onClick={() => { deleteSave(slot); useGame.setState((s) => ({ slotTick: s.slotTick + 1 })); }}><Trash2 size={13} /></button>}
              </div>
            );
          })}
        </div>
        {legacy.length > 0 && (
          <div className="mt-4 p-3 bg-white/[.03] text-[12px]">
            <div className="eyebrow mb-2">Original 10-year saves</div>
            {legacy.map((l) => <div key={l.slot} className="flex items-center justify-between gap-3 py-1"><span>{l.slot === 'auto' ? 'Auto' : `Slot ${l.slot}`} · {l.name} · Year {l.year}</span><button className="btn btn-sm" onClick={() => { const dst = (['1', '2', '3'] as Slot[]).find((x) => !saves.find((s) => s.slot === x)) ?? '3'; const gm = importLegacy(l.slot, dst); if (gm) { useGame.getState().toast(`Imported into slot ${dst}. The original is untouched.`, 'good'); useGame.setState((s) => ({ slotTick: s.slotTick + 1 })); } }}>Import copy</button></div>)}
          </div>
        )}
      </section>
      {g && (
        <section className="space-y-3">
          <div className="eyebrow">This game</div>
          <div className="text-[12px] text-slate">{g.player.name} · {g.mode === 'season' ? 'Season' : g.mode === 'demo' ? 'Guided demo' : 'Extended career'} · {g.difficulty} · pitch {Math.min(g.pitchNo + 1, totalPitches(g))}/{totalPitches(g)} · seed <span className="mono">{g.seed}</span></div>
          {!confirm ? <button className="btn btn-danger w-full" onClick={() => setConfirm(true)}>Restart…</button> : (
            <div className="p-3 bg-loss/10 space-y-2"><div className="text-sm">Abandon this game and start a new one? Your last autosave will be replaced.</div><div className="flex gap-2"><button className="btn btn-sm btn-danger" onClick={() => { setConfirm(false); setDrawer(null); newGame({ name: g.player.name, avatar: g.player.avatar, archetype: g.archetype, difficulty: g.difficulty, mode: g.mode }); }}>Yes, restart</button><button className="btn btn-sm" onClick={() => setConfirm(false)}>Cancel</button></div></div>
          )}
          <button className="btn w-full" onClick={() => { setDrawer(null); quit(); }}>Quit to title</button>
        </section>
      )}
    </div>
  );
}
