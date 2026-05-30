import { generateFormulaCandidate, getComplexityTier, refineFormula, testedFormulas } from './formulaGenerator.js';
import { normalizeFormula, testFormulaSequence, Tier } from './primalityTester.js';
import * as db from './db.js';

const activeLoops = new Map<number, boolean>();
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function startSearch(userId:number, limit=1_000_000) {
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 1_000_000_000);
  const { insertId } = await db.createAutonomousSearch(userId, safeLimit);
  activeLoops.set(insertId, true);
  setImmediate(() => loop(insertId, safeLimit).catch(async e => db.addLog(insertId, 'ERROR', e?.message ?? String(e))));
  return insertId;
}

export async function stopSearch(searchId:number) {
  activeLoops.set(searchId, false);
  await db.updateSearchState(searchId, { status:'paused' });
  await db.addLog(searchId, 'WARNING', 'Busca pausada pelo usuário.');
}

export async function resumeSearch(searchId:number) {
  const search = await db.getSearch(searchId);
  if (!search) throw new Error('Busca não encontrada.');
  await db.updateSearchState(searchId, { status:'running' });
  activeLoops.set(searchId, true);
  setImmediate(() => loop(searchId, search.limitValue).catch(async e => db.addLog(searchId, 'ERROR', e?.message ?? String(e))));
}

export async function getSearchState(searchId:number) { return db.getSearch(searchId); }
export async function trackFormulaResult(searchId:number, formula:string, sequence:number, failedAt:number, failedDivisor:number, tier:Tier) {
  return db.saveFormulaResult(searchId, formula, sequence, failedAt, failedDivisor, tier);
}
export async function loadTestedFormulas(searchId:number) {
  const all = await db.getTestedFormulas(searchId);
  all.forEach(f => testedFormulas.add(normalizeFormula(f)));
  return testedFormulas;
}

async function loop(searchId:number, limit:number) {
  await loadTestedFormulas(searchId);
  await db.addLog(searchId, 'INFO', 'Loop autônomo ativado. Geração contínua iniciada.');
  while (activeLoops.get(searchId)) {
    const search = await db.getSearch(searchId);
    if (!search || search.status !== 'running') break;

    const useRefinement = Boolean(search.focusFormula && search.focusSequence > 5 && search.focusFailures < search.failureThreshold);
    const tier = getComplexityTier();
    let formula: string;
    try {
      formula = useRefinement
        ? await refineFormula(search.focusFormula!, search.focusSequence)
        : await generateFormulaCandidate(search.bestFormula ? [search.bestFormula] : [], tier);
    } catch (e:any) {
      await db.addLog(searchId, 'ERROR', `Falha ao gerar fórmula: ${e.message}`);
      await sleep(250);
      continue;
    }

    let result;
    try {
      result = testFormulaSequence(formula, limit);
    } catch (e:any) {
      await db.addLog(searchId, 'ERROR', `${formula}: ${e.message}`);
      await sleep(50);
      continue;
    }

    const saved = await trackFormulaResult(searchId, formula, result.maxSequence, result.failedAt, result.failedDivisor, tier);
    const prefix = useRefinement ? 'Refino' : `Exploração ${tier}`;
    const message = `${prefix}: ${formula} → ${saved.maxSequence} primos consecutivos; falhou em n=${saved.failedAt}; divisor=${saved.failedDivisor}.`;

    if (saved.maxSequence > 500) await db.addLog(searchId, 'SUCCESS', `🏆 DESCOBERTA REVOLUCIONÁRIA! ${message}`);
    else if (saved.maxSequence > 100) await db.addLog(searchId, 'SUCCESS', `Notificação ao owner: ${message}`);
    else if (saved.maxSequence > 5) await db.addLog(searchId, 'INFO', message);
    else await db.addLog(searchId, 'DEBUG', message);

    if (saved.maxSequence > 5) {
      if (!search.focusFormula || saved.maxSequence > search.focusSequence) {
        await db.updateSearchState(searchId, { focusFormula: formula, focusSequence: saved.maxSequence, focusFailures: 0 });
        await db.addLog(searchId, 'INFO', `Novo foco de refinamento: ${formula} (${saved.maxSequence}).`);
      } else {
        const failures = search.focusFailures + 1;
        await db.updateSearchState(searchId, { focusFailures: failures });
        if (failures >= search.failureThreshold) {
          await db.addLog(searchId, 'WARNING', `Refinamento abandonado após ${failures} tentativas sem melhoria.`);
          await db.updateSearchState(searchId, { focusFormula: null, focusSequence: 0, focusFailures: 0 });
        }
      }
    }
    await sleep(25);
  }
  await db.addLog(searchId, 'INFO', 'Loop autônomo encerrado.');
}
