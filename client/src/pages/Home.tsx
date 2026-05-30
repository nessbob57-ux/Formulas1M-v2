import { Rocket, ShieldCheck, BrainCircuit } from 'lucide-react';

export default function Home({ onEnter }: { onEnter: () => void }) {
  return <main className="min-h-screen bg-slate-950 text-white relative overflow-hidden">
    <div className="fixed inset-0 bg-[radial-gradient(circle_at_20%_20%,#22d3ee44,transparent_30%),radial-gradient(circle_at_80%_70%,#a855f744,transparent_30%)]" />
    <section className="relative max-w-6xl mx-auto px-6 py-24 grid lg:grid-cols-2 gap-12 items-center">
      <div className="space-y-8">
        <p className="text-cyan-300 uppercase tracking-[.45em] text-xs">Sistema autônomo de IA</p>
        <h1 className="text-5xl md:text-7xl font-black leading-tight bg-gradient-to-r from-cyan-200 via-white to-purple-300 bg-clip-text text-transparent">Fórmula dos 1 Milhão</h1>
        <p className="text-xl text-slate-300 leading-relaxed">Um laboratório contínuo para gerar, testar, refinar e registrar fórmulas polinomiais que produzem sequências de números primos consecutivos começando em n=0.</p>
        <button onClick={onEnter} className="neon text-lg"><Rocket/> Abrir Dashboard</button>
      </div>
      <div className="glass rounded-[2rem] p-8 space-y-5">
        <Feature icon={<ShieldCheck/>} title="Parser seguro" text="Aceita somente n, +, -, *, ^ e parênteses, com validação antes do teste." />
        <Feature icon={<BrainCircuit/>} title="Busca inteligente" text="Distribuição 60/30/10 por complexidade, histórico de padrões e fallback determinístico." />
        <Feature icon={<Rocket/>} title="Refinamento contínuo" text="Fórmulas promissoras são refinadas até parar de melhorar pelo limite configurado." />
      </div>
    </section>
  </main>
}
function Feature({ icon, title, text }: { icon:any; title:string; text:string }) {
  return <div className="inner flex gap-4"><div className="text-cyan-300 mt-1">{icon}</div><div><h3 className="font-bold text-xl">{title}</h3><p className="text-slate-400">{text}</p></div></div>
}
