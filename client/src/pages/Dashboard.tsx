import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, BrainCircuit, LogOut, Play, Settings, Square, Trophy, Zap } from 'lucide-react';
import { trpc } from '../lib/trpc';

const levels = ['INFO','SUCCESS','WARNING','ERROR','DEBUG'] as const;

export default function Dashboard({ onLogout }: { onLogout?: () => void }) {
  const [level, setLevel] = useState<string>('');
  const [limit, setLimit] = useState(1_000_000);
  const [thresholdValue, setThresholdValue] = useState(3);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const utils = trpc.useUtils();

  const history = trpc.getSearchHistory.useQuery(undefined, { refetchInterval: 1000, retry: false });
  const state = trpc.getSearchState.useQuery(undefined, { enabled: Boolean(history.data), refetchInterval: 1000, retry: false });
  const best = trpc.getBestFormulas.useQuery(undefined, { enabled: Boolean(history.data), refetchInterval: 1000, retry: false });
  const logs = trpc.getLogs.useQuery({ level: level as any || undefined, limit: 150 }, { enabled: Boolean(history.data), refetchInterval: 1000, retry: false });

  const start = trpc.startSearch.useMutation({ onSuccess: () => utils.invalidate() });
  const stop = trpc.stopSearch.useMutation({ onSuccess: () => utils.invalidate() });
  const resume = trpc.resumeSearch.useMutation({ onSuccess: () => utils.invalidate() });
  const threshold = trpc.setFailureThreshold.useMutation({ onSuccess: () => utils.invalidate() });
  const s = state.data ?? history.data ?? null;

  useEffect(() => { if (s?.failureThreshold) setThresholdValue(s.failureThreshold); }, [s?.failureThreshold]);
  useEffect(() => { logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [logs.data?.length]);

  const discovery = useMemo(() => {
    if (!s?.bestSequence) return 'Aguardando primeira descoberta';
    if (s.bestSequence > 500) return '🏆 DESCOBERTA REVOLUCIONÁRIA!';
    if (s.bestSequence > 100) return 'Sucesso acima de 100 primos';
    if (s.bestSequence > 5) return 'Candidato em refinamento';
    return 'Explorando espaço de fórmulas';
  }, [s?.bestSequence]);

  return <main className="min-h-screen bg-slate-950 text-white overflow-hidden">
    <div className="fixed inset-0 bg-[radial-gradient(circle_at_top_left,#00f5ff33,transparent_35%),radial-gradient(circle_at_bottom_right,#a855f733,transparent_35%)]" />
    <section className="relative max-w-7xl mx-auto p-6 space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4">
        <div>
          <p className="text-cyan-300 uppercase tracking-[.35em] text-xs">Sistema autônomo de IA</p>
          <h1 className="text-4xl md:text-6xl font-black bg-gradient-to-r from-cyan-300 to-purple-400 bg-clip-text text-transparent">Fórmula dos 1 Milhão</h1>
          <p className="text-slate-300 mt-2">{discovery}</p>
        </div>
        <button onClick={onLogout} className="glass px-4 py-3 rounded-2xl flex gap-2 items-center self-start md:self-auto"><LogOut size={18}/> Logout</button>
      </header>

      <div className="grid md:grid-cols-4 gap-4">
        <Card title="Fórmulas geradas" value={s?.totalFormulasGenerated ?? 0} icon={<Activity/>}/>
        <Card title="Melhor sequência" value={s?.bestSequence ?? 0} icon={<Trophy/>}/>
        <Card title="Pontuação" value={s?.bestScore ?? 0} icon={<Zap/>}/>
        <Card title="Status" value={s?.status ?? 'parado'} icon={<BrainCircuit/>}/>
      </div>

      <div className="glass rounded-3xl p-6 grid lg:grid-cols-[1fr_auto] gap-5 items-center">
        <div>
          <p className="text-slate-400">Melhor fórmula</p>
          <code className="text-xl text-cyan-200 break-all">{s?.bestFormula ?? 'Nenhuma busca iniciada'}</code>
          <p className="text-slate-400 text-sm mt-2">Foco atual: <span className="text-purple-200">{s?.focusFormula ?? 'exploração livre'}</span></p>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm text-slate-300">Limite de teste
            <input className="input w-44" type="number" min="1" max="1000000000" value={limit} onChange={e => setLimit(Number(e.currentTarget.value))}/>
          </label>
          {!s || s.status !== 'paused'
            ? <button onClick={() => start.mutate({ limit })} disabled={start.isPending} className="neon"><Play/> Iniciar nova</button>
            : <button onClick={() => resume.mutate()} disabled={resume.isPending} className="neon"><Play/> Retomar</button>}
          <button onClick={() => stop.mutate()} disabled={!s || s.status !== 'running' || stop.isPending} className="danger"><Square/> Parar</button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="glass rounded-3xl p-6">
          <h2 className="text-2xl font-bold mb-4">Top 5 descobertas</h2>
          <div className="space-y-3">{best.data?.length ? best.data.map((r,i) => <div key={`${r.normalizedFormula}-${r.id}`} className="inner">
            <b>#{i+1} — {r.maxSequence} primos consecutivos</b><br/>
            <code className="text-cyan-200 break-all">{r.normalizedFormula || r.formula}</code>
            <p className="text-slate-400 text-sm">Contagem verificada de n=0 até n={Math.max(0, r.failedAt - 1)}; falhou em n={r.failedAt}; divisor {r.failedDivisor || 'não encontrado'}.</p>
            <p className="text-slate-500 text-xs">Tier: {r.tier}. A contagem NÃO inclui o n de falha. Ex.: se falha em n=80, são 80 valores válidos: n=0 até n=79.</p>
          </div>) : <p className="text-slate-400">Sem resultados ainda.</p>}</div>
        </section>

        <section className="glass rounded-3xl p-6">
          <h2 className="text-2xl font-bold mb-4 flex gap-2"><Settings/> Configurações</h2>
          <label className="text-slate-300">Tentativas sem melhoria</label>
          <div className="flex gap-2">
            <input className="input" type="number" min="1" max="10" value={thresholdValue} onChange={e=>setThresholdValue(Number(e.currentTarget.value))}/>
            <button className="neon" onClick={() => threshold.mutate({ threshold: thresholdValue })}>Salvar</button>
          </div>
          <div className="inner mt-5 text-sm text-slate-300 space-y-2">
            <p><b>Distribuição:</b> 60% simples, 30% moderadas, 10% complexas.</p>
            <p><b>Notificações:</b> apenas acima de 100 primos. Acima de 500 dispara o alerta revolucionário.</p>
            <p><b>Persistência:</b> MySQL via DATABASE_URL ou arquivo local em <code>data/formula-db.json</code>.</p>
          </div>
        </section>

        <section className="glass rounded-3xl p-6">
          <h2 className="text-2xl font-bold mb-4">Logs em tempo real</h2>
          <select className="input" value={level} onChange={e=>setLevel(e.target.value)}>
            <option value="">Todos</option>{levels.map(x => <option key={x}>{x}</option>)}
          </select>
          <div className="mt-4 h-96 overflow-auto space-y-2 pr-1">{logs.data?.map(l => <div key={l.id} className={'log '+l.level}>
            <div className="flex justify-between gap-2"><b>{l.level}</b><small>{new Date(l.createdAt).toLocaleTimeString()}</small></div>
            <p>{l.message}</p>
          </div>)}<div ref={logEndRef}/></div>
        </section>
      </div>
    </section>
  </main>
}
function Card({title,value,icon}:{title:string;value:any;icon:any}){return <div className="glass rounded-3xl p-5"><div className="text-cyan-300">{icon}</div><p className="text-slate-400 text-sm mt-3">{title}</p><p className="text-3xl md:text-4xl font-black break-all">{value}</p></div>}
