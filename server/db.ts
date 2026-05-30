import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { normalizeFormula } from './primalityTester.js';

export type SearchStatus = 'running' | 'paused' | 'completed';
export type LogLevel = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR' | 'DEBUG';
export type Search = {
  id: number;
  userId: number;
  status: SearchStatus;
  limitValue: number;
  totalFormulasGenerated: number;
  bestFormula: string | null;
  bestSequence: number;
  bestScore: number;
  failureThreshold: number;
  focusFormula: string | null;
  focusSequence: number;
  focusFailures: number;
  createdAt: string;
  updatedAt: string;
};
export type Result = { id:number; searchId:number; formula:string; normalizedFormula:string; maxSequence:number; failedAt:number; failedDivisor:number; score:number; tier:string; createdAt:string };
export type Log = { id:number; searchId:number; level:LogLevel; message:string; createdAt:string };

const DATA_PATH = path.resolve(process.cwd(), 'data/formula-db.json');
const now = () => new Date().toISOString();
let pool: mysql.Pool | null = null;

type JsonState = { searchId:number; resultId:number; logId:number; searches:Search[]; results:Result[]; logs:Log[] };
let state: JsonState = { searchId:1, resultId:1, logId:1, searches:[], results:[], logs:[] };
let loaded = false;

async function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  if (process.env.DATABASE_URL) {
    pool = mysql.createPool(process.env.DATABASE_URL);
    await initMysql();
    return;
  }
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    state = JSON.parse(raw) as JsonState;
  } catch {
    await persist();
  }
}

async function persist() {
  if (pool) return;
  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(state, null, 2));
}

async function initMysql() {
  if (!pool) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS autonomousSearches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL,
    status ENUM('running','paused','completed') DEFAULT 'running',
    limitValue INT DEFAULT 1000000,
    totalFormulasGenerated INT DEFAULT 0,
    bestFormula VARCHAR(255),
    bestSequence INT DEFAULT 0,
    bestScore INT DEFAULT 0,
    failureThreshold INT DEFAULT 3,
    focusFormula VARCHAR(255),
    focusSequence INT DEFAULT 0,
    focusFailures INT DEFAULT 0,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_updated (userId, updatedAt)
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS autonomousResults (
    id INT AUTO_INCREMENT PRIMARY KEY,
    searchId INT NOT NULL,
    formula VARCHAR(255) NOT NULL,
    normalizedFormula VARCHAR(255) NOT NULL,
    maxSequence INT NOT NULL,
    failedAt INT,
    failedDivisor INT,
    score INT,
    tier VARCHAR(20),
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_formula_per_search (searchId, normalizedFormula),
    INDEX idx_best (searchId, maxSequence DESC),
    FOREIGN KEY (searchId) REFERENCES autonomousSearches(id) ON DELETE CASCADE
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    searchId INT NOT NULL,
    level ENUM('INFO','SUCCESS','WARNING','ERROR','DEBUG') DEFAULT 'INFO',
    message TEXT NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_logs (searchId, createdAt),
    FOREIGN KEY (searchId) REFERENCES autonomousSearches(id) ON DELETE CASCADE
  )`);
}

function mapSearch(row: any): Search {
  return {
    id: Number(row.id), userId: Number(row.userId), status: row.status,
    limitValue: Number(row.limitValue ?? 1_000_000), totalFormulasGenerated: Number(row.totalFormulasGenerated ?? 0),
    bestFormula: row.bestFormula ?? null, bestSequence: Number(row.bestSequence ?? 0), bestScore: Number(row.bestScore ?? 0),
    failureThreshold: Number(row.failureThreshold ?? 3), focusFormula: row.focusFormula ?? null,
    focusSequence: Number(row.focusSequence ?? 0), focusFailures: Number(row.focusFailures ?? 0),
    createdAt: new Date(row.createdAt).toISOString(), updatedAt: new Date(row.updatedAt).toISOString(),
  };
}
function mapResult(row: any): Result {
  return { id:Number(row.id), searchId:Number(row.searchId), formula:row.formula, normalizedFormula:row.normalizedFormula, maxSequence:Number(row.maxSequence), failedAt:Number(row.failedAt ?? -1), failedDivisor:Number(row.failedDivisor ?? 0), score:Number(row.score ?? 0), tier:row.tier ?? '', createdAt:new Date(row.createdAt).toISOString() };
}
function mapLog(row: any): Log {
  return { id:Number(row.id), searchId:Number(row.searchId), level:row.level, message:row.message, createdAt:new Date(row.createdAt).toISOString() };
}

export async function createAutonomousSearch(userId:number, limit:number) {
  await ensureLoaded();
  if (pool) {
    const [res] = await pool.execute<mysql.ResultSetHeader>('INSERT INTO autonomousSearches (userId, status, limitValue) VALUES (?, ?, ?)', [userId, 'running', limit]);
    await addLog(res.insertId, 'INFO', `Busca iniciada com limite ${limit.toLocaleString('pt-BR')}.`);
    return { insertId: res.insertId };
  }
  const s: Search = { id: state.searchId++, userId, status:'running', limitValue:limit, totalFormulasGenerated:0, bestFormula:null, bestSequence:0, bestScore:0, failureThreshold:3, focusFormula:null, focusSequence:0, focusFailures:0, createdAt: now(), updatedAt: now() };
  state.searches.push(s);
  await persist();
  await addLog(s.id, 'INFO', `Busca iniciada com limite ${limit.toLocaleString('pt-BR')}.`);
  return { insertId: s.id };
}

export async function updateSearchState(id:number, patch:Partial<Search>) {
  await ensureLoaded();
  if (pool) {
    const keys = Object.keys(patch).filter(k => !['id','createdAt','updatedAt'].includes(k));
    if (!keys.length) return;
    await pool.execute(`UPDATE autonomousSearches SET ${keys.map(k=>`${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map(k => (patch as any)[k]), id]);
    return;
  }
  const s = state.searches.find(x => x.id === id);
  if (s) Object.assign(s, patch, { updatedAt: now() });
  await persist();
}

export async function getSearch(id:number) {
  await ensureLoaded();
  if (pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>('SELECT * FROM autonomousSearches WHERE id = ?', [id]);
    return rows[0] ? mapSearch(rows[0]) : null;
  }
  return state.searches.find(s => s.id === id) ?? null;
}

export async function getLatestSearch(userId:number) {
  await ensureLoaded();
  if (pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>('SELECT * FROM autonomousSearches WHERE userId = ? ORDER BY updatedAt DESC, id DESC LIMIT 1', [userId]);
    return rows[0] ? mapSearch(rows[0]) : null;
  }
  return [...state.searches].filter(s => s.userId === userId).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)[0] ?? null;
}

export async function saveFormulaResult(searchId:number, formula:string, maxSequence:number, failedAt:number, failedDivisor:number, tier:string) {
  await ensureLoaded();
  const normalizedFormula = normalizeFormula(formula);
  const score = maxSequence * maxSequence;
  if (pool) {
    await pool.execute('INSERT IGNORE INTO autonomousResults (searchId, formula, normalizedFormula, maxSequence, failedAt, failedDivisor, score, tier) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [searchId, formula, normalizedFormula, maxSequence, failedAt, failedDivisor, score, tier]);
    const s = await getSearch(searchId);
    if (s) {
      const patch: Partial<Search> = { totalFormulasGenerated: s.totalFormulasGenerated + 1 };
      if (maxSequence > s.bestSequence) Object.assign(patch, { bestFormula: formula, bestSequence: maxSequence, bestScore: score });
      await updateSearchState(searchId, patch);
    }
    const [rows] = await pool.execute<mysql.RowDataPacket[]>('SELECT * FROM autonomousResults WHERE searchId = ? AND normalizedFormula = ?', [searchId, normalizedFormula]);
    return mapResult(rows[0]);
  }
  let r = state.results.find(x => x.searchId === searchId && x.normalizedFormula === normalizedFormula);
  if (!r) {
    r = { id: state.resultId++, searchId, formula, normalizedFormula, maxSequence, failedAt, failedDivisor, score, tier, createdAt: now() };
    state.results.push(r);
    const s = state.searches.find(x => x.id === searchId);
    if (s) {
      s.totalFormulasGenerated++;
      if (maxSequence > s.bestSequence) Object.assign(s, { bestFormula: formula, bestSequence: maxSequence, bestScore: score });
      s.updatedAt = now();
    }
    await persist();
  }
  return r;
}

function uniqueBestResults(results: Result[], limit=5) {
  const byFormula = new Map<string, Result>();
  for (const result of results) {
    const key = normalizeFormula(result.formula);
    const current = byFormula.get(key);
    if (!current || result.maxSequence > current.maxSequence || (result.maxSequence === current.maxSequence && result.id < current.id)) {
      byFormula.set(key, { ...result, normalizedFormula: key });
    }
  }
  return [...byFormula.values()]
    .sort((a,b)=>b.maxSequence-a.maxSequence || b.score-a.score || a.id-b.id)
    .slice(0, limit);
}

export async function getBestResults(searchId:number, limit=5) {
  await ensureLoaded();
  if (pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>('SELECT * FROM autonomousResults WHERE searchId = ? ORDER BY maxSequence DESC, score DESC, id ASC LIMIT 1000', [searchId]);
    return uniqueBestResults(rows.map(mapResult), limit);
  }
  return uniqueBestResults(state.results.filter(r => r.searchId === searchId), limit);
}

export async function getTestedFormulas(searchId:number) {
  await ensureLoaded();
  if (pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>('SELECT normalizedFormula FROM autonomousResults WHERE searchId = ?', [searchId]);
    return rows.map(r => String(r.normalizedFormula));
  }
  return state.results.filter(r => r.searchId === searchId).map(r => r.normalizedFormula);
}

export async function addLog(searchId:number, level:LogLevel, message:string) {
  await ensureLoaded();
  if (pool) { await pool.execute('INSERT INTO logs (searchId, level, message) VALUES (?, ?, ?)', [searchId, level, message]); return; }
  state.logs.unshift({ id: state.logId++, searchId, level, message, createdAt: now() });
  state.logs = state.logs.slice(0, 5000);
  await persist();
}

export async function getLogs(searchId:number, level?:LogLevel, limit=100) {
  await ensureLoaded();
  if (pool) {
    const params:any[] = [searchId];
    let sql = 'SELECT * FROM logs WHERE searchId = ?';
    if (level) { sql += ' AND level = ?'; params.push(level); }
    sql += ' ORDER BY createdAt DESC, id DESC LIMIT ?'; params.push(limit);
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(sql, params);
    return rows.map(mapLog);
  }
  return state.logs.filter(l => l.searchId === searchId && (!level || l.level === level)).slice(0, limit);
}
