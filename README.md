# Fórmula dos 1 Milhão

Site full-stack para busca autônoma de fórmulas polinomiais que geram sequências de primos consecutivos a partir de `n=0`.

## Recursos implementados

- Miller-Rabin com 40 bases para teste de primalidade até 1 bilhão.
- Parser matemático seguro, sem `eval`/`Function`, aceitando somente `n`, `+`, `-`, `*`, `^` e parênteses.
- Normalização e deduplicação de fórmulas.
- Validação rígida de tier: simples `n^2`, moderadas `n^3/n^4`, complexas `n^5+`.
- Gerador inteligente com LLM opcional (`OPENAI_API_KEY` ou `ANTHROPIC_API_KEY`) e fallback determinístico com números primos.
- Refinamento automático de fórmulas com mais de 5 primos consecutivos.
- Logs em tempo real com níveis INFO, SUCCESS, WARNING, ERROR e DEBUG.
- Notificações apenas acima de 100 primos; acima de 500 registra `🏆 DESCOBERTA REVOLUCIONÁRIA!`.
- Top 5 fórmulas ordenadas por quantidade de primos consecutivos.
- Persistência em MySQL quando `DATABASE_URL` existe; fallback local em `data/formula-db.json` para teste sem banco.
- Dashboard futurista com dark mode, gradiente cyan/purple, glassmorphism, botões neon e respeito a `prefers-reduced-motion`.

## Rodar localmente

```bash
npm install
npm run dev
```

Frontend: http://localhost:5173  
Backend: http://localhost:3001/trpc  
Healthcheck: http://localhost:3001/health

## Usar MySQL

Crie um banco e configure:

```bash
cp .env.example .env
# edite DATABASE_URL=mysql://user:password@localhost:3306/formula_1_milhao
```

O backend cria as tabelas automaticamente. O SQL também está em `server/schema.sql`.

## Usar LLM

Opcional:

```bash
OPENAI_API_KEY=...
# ou
ANTHROPIC_API_KEY=...
```

Sem chave, o sistema usa fallback criativo determinístico.

## Correção sobre contagem de primos consecutivos

A contagem exibida no Top 5 é `maxSequence`, ou seja, a quantidade de valores de `n` começando em `n=0` que geraram primos antes da primeira falha.

Exemplos clássicos:
- `n^2 - n + 41`: 40 primos consecutivos, de `n=0` até `n=39`; falha em `n=40`.
- `n^2 + n + 41`: 40 primos consecutivos, de `n=0` até `n=39`; falha em `n=40`.
- `n^2 - 79*n + 1601`: 80 primos consecutivos, de `n=0` até `n=79`; falha em `n=80`.

No dashboard, o `n` mostrado em “falhou em n=...” não entra na contagem.
