import { normalizeFormula, Tier, validateTier } from './primalityTester.js';

export const testedFormulas = new Set<string>();
const primes = [3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59,61,67,71,79,83,89,97,101,127,151,181,211,251,401,601,1009,1601];
let counter = 0;

export function getComplexityTier(): Tier {
  const r = Math.random();
  if (r < 0.6) return 'simple';
  if (r < 0.9) return 'moderate';
  return 'complex';
}

function markUnique(formula: string): string | null {
  const key = normalizeFormula(formula);
  if (testedFormulas.has(key)) return null;
  testedFormulas.add(key);
  return formula;
}

async function callConfiguredLlm(patterns: string[], tier: Tier): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const degreeHint = tier === 'simple' ? 'grau exatamente 2' : tier === 'moderate' ? 'grau exatamente 3 ou 4' : 'grau 5 ou maior';
  const prompt = `Gere exatamente uma fórmula polinomial em n para gerar primos consecutivos começando em n=0. Use ${degreeHint}. Operadores permitidos: +, -, *, ^. Não explique. Histórico útil: ${patterns.slice(0, 8).join('; ') || 'nenhum'}.`;
  try {
    if (process.env.OPENAI_API_KEY) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }], temperature: 0.9, max_tokens: 80 })
      });
      const json:any = await res.json();
      return json.choices?.[0]?.message?.content?.trim()?.split('\n')[0] ?? null;
    }
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-3-haiku-20240307', max_tokens: 80, messages: [{ role: 'user', content: prompt }] })
    });
    const json:any = await res.json();
    return json.content?.[0]?.text?.trim()?.split('\n')[0] ?? null;
  } catch { return null; }
}

function fallbackFormula(tier: Tier, i: number, patterns: string[]) {
  const a = primes[(counter + i + patterns.length * 3) % primes.length]!;
  const b = primes[(counter * 3 + i * 5 + 7) % primes.length]!;
  const c = primes[(counter * 5 + i * 7 + 11) % primes.length]!;
  const sign = i % 2 === 0 ? '-' : '+';
  if (tier === 'simple') {
    const constant = c === 2 ? 41 : c;
    return `n^2 ${sign} ${a}*n + ${constant}`;
  }
  if (tier === 'moderate') {
    return i % 2 === 0
      ? `n^3 - ${a}*n^2 + ${a + b}*n + ${c}`
      : `n^4 - ${a}*n^3 + ${a*b}*n^2 - ${b}*n + ${c}`;
  }
  return `n^5 - ${a}*n^4 + ${a + b}*n^3 - ${a*b}*n^2 + ${b}*n + ${c}`;
}

export async function generateFormulaCandidate(successfulPatterns: string[], tier: Tier): Promise<string> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const llm = await callConfiguredLlm(successfulPatterns, tier);
    if (!llm) break;
    const formula = llm.replace(/[`;]/g, '').replace(/^f\(n\)\s*=\s*/i, '').trim();
    if (validateTier(formula, tier)) {
      const unique = markUnique(formula);
      if (unique) return unique;
    }
  }
  for (let attempt = 0; attempt < 100; attempt++) {
    const formula = fallbackFormula(tier, attempt, successfulPatterns);
    counter++;
    if (validateTier(formula, tier)) {
      const unique = markUnique(formula);
      if (unique) return unique;
    }
  }
  throw new Error('Não foi possível gerar fórmula única após 150 tentativas.');
}

export async function refineFormula(formula: string, currentSequence: number): Promise<string> {
  const step = Math.max(1, Math.min(97, Math.floor(currentSequence / 2) + 1));
  const variants = [
    formula.replace(/([+-])\s*(\d+)\s*$/, (_, s, v) => `${s} ${Number(v) + step}`),
    formula.replace(/([+-])\s*(\d+)\*n\s*([+-])/, (_, s, v, next) => `${s} ${Number(v) + step}*n ${next}`),
    `${formula} + ${step}*n - ${step}`,
  ];
  for (const candidate of variants) {
    try {
      const unique = markUnique(candidate);
      if (unique) return unique;
    } catch { /* ignore invalid variants */ }
  }
  return markUnique(`${formula} + ${Date.now() % 97}`) ?? formula;
}
