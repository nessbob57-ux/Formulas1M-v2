export type FormulaFn = (n: number) => number;
export type Tier = 'simple' | 'moderate' | 'complex';
export type TestResult = { maxSequence: number; failedAt: number; failedDivisor: number };

const MAX_LIMIT = 1_000_000_000;
const SMALL_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];
const MR_BASES_40 = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29,
  31, 37, 41, 43, 47, 53, 59, 61, 67, 71,
  73, 79, 83, 89, 97, 101, 103, 107, 109, 113,
  127, 131, 137, 139, 149, 151, 157, 163, 167, 173,
];

function modPow(base: number, exponent: number, modulus: number): number {
  let result = 1n;
  let b = BigInt(base) % BigInt(modulus);
  let e = BigInt(exponent);
  const m = BigInt(modulus);
  while (e > 0n) {
    if ((e & 1n) === 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return Number(result);
}

export function isPrime(num: number): boolean {
  if (!Number.isSafeInteger(num) || num < 2 || num > Number.MAX_SAFE_INTEGER) return false;
  for (const p of SMALL_PRIMES) {
    if (num === p) return true;
    if (num % p === 0) return false;
  }
  let d = num - 1;
  let s = 0;
  while (d % 2 === 0) {
    d /= 2;
    s++;
  }
  for (const a of MR_BASES_40) {
    if (a >= num) continue;
    let x = modPow(a, d, num);
    if (x === 1 || x === num - 1) continue;
    let probablyPrime = false;
    for (let r = 1; r < s; r++) {
      x = Number((BigInt(x) * BigInt(x)) % BigInt(num));
      if (x === num - 1) {
        probablyPrime = true;
        break;
      }
    }
    if (!probablyPrime) return false;
  }
  return true;
}

type TokenType = 'number' | 'n' | '+' | '-' | '*' | '^' | '(' | ')' | 'eof';
type Token = { type: TokenType; value?: number };

type Expr =
  | { kind: 'number'; value: number }
  | { kind: 'var' }
  | { kind: 'unary'; op: '+' | '-'; expr: Expr }
  | { kind: 'binary'; op: '+' | '-' | '*' | '^'; left: Expr; right: Expr };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (/\d/.test(ch)) {
      let start = i;
      while (i < input.length && /\d/.test(input[i]!)) i++;
      const value = Number(input.slice(start, i));
      if (!Number.isSafeInteger(value)) throw new Error('Número fora do intervalo seguro.');
      tokens.push({ type: 'number', value });
      continue;
    }
    if (ch === 'n') { tokens.push({ type: 'n' }); i++; continue; }
    if ('+-*^()'.includes(ch)) { tokens.push({ type: ch as TokenType }); i++; continue; }
    throw new Error(`Caractere não permitido: ${ch}`);
  }
  tokens.push({ type: 'eof' });
  return tokens;
}

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}
  private peek() { return this.tokens[this.pos]!; }
  private take(type?: TokenType) {
    const t = this.peek();
    if (type && t.type !== type) throw new Error(`Esperado ${type}, recebido ${t.type}.`);
    this.pos++;
    return t;
  }
  parse(): Expr {
    const expr = this.parseSum();
    if (this.peek().type !== 'eof') throw new Error('Sintaxe inválida após o fim da expressão.');
    return expr;
  }
  private parseSum(): Expr {
    let left = this.parseProduct();
    while (this.peek().type === '+' || this.peek().type === '-') {
      const op = this.take().type as '+' | '-';
      left = { kind: 'binary', op, left, right: this.parseProduct() };
    }
    return left;
  }
  private parseProduct(): Expr {
    let left = this.parsePower();
    while (this.peek().type === '*') {
      this.take('*');
      left = { kind: 'binary', op: '*', left, right: this.parsePower() };
    }
    return left;
  }
  private parsePower(): Expr {
    let left = this.parseUnary();
    if (this.peek().type === '^') {
      this.take('^');
      left = { kind: 'binary', op: '^', left, right: this.parsePower() };
    }
    return left;
  }
  private parseUnary(): Expr {
    if (this.peek().type === '+' || this.peek().type === '-') {
      const op = this.take().type as '+' | '-';
      return { kind: 'unary', op, expr: this.parseUnary() };
    }
    return this.parsePrimary();
  }
  private parsePrimary(): Expr {
    const t = this.peek();
    if (t.type === 'number') { this.take('number'); return { kind: 'number', value: t.value! }; }
    if (t.type === 'n') { this.take('n'); return { kind: 'var' }; }
    if (t.type === '(') {
      this.take('(');
      const expr = this.parseSum();
      this.take(')');
      return expr;
    }
    throw new Error(`Sintaxe inválida perto de ${t.type}.`);
  }
}

function evalExpr(expr: Expr, n: number): number {
  switch (expr.kind) {
    case 'number': return expr.value;
    case 'var': return n;
    case 'unary': return expr.op === '-' ? -evalExpr(expr.expr, n) : evalExpr(expr.expr, n);
    case 'binary': {
      const a = evalExpr(expr.left, n);
      const b = evalExpr(expr.right, n);
      let value: number;
      if (expr.op === '+') value = a + b;
      else if (expr.op === '-') value = a - b;
      else if (expr.op === '*') value = a * b;
      else {
        if (!Number.isInteger(b) || b < 0 || b > 12) throw new Error('Expoente inválido; use expoentes inteiros de 0 a 12.');
        value = Math.pow(a, b);
      }
      if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) throw new Error('Resultado fora do intervalo seguro.');
      return value;
    }
  }
}

function containsN(expr: Expr): boolean {
  if (expr.kind === 'var') return true;
  if (expr.kind === 'number') return false;
  if (expr.kind === 'unary') return containsN(expr.expr);
  return containsN(expr.left) || containsN(expr.right);
}

function degree(expr: Expr): number {
  if (expr.kind === 'number') return 0;
  if (expr.kind === 'var') return 1;
  if (expr.kind === 'unary') return degree(expr.expr);
  if (expr.op === '+' || expr.op === '-') return Math.max(degree(expr.left), degree(expr.right));
  if (expr.op === '*') return degree(expr.left) + degree(expr.right);
  if (expr.op === '^') {
    if (expr.right.kind !== 'number') return 99;
    return degree(expr.left) * expr.right.value;
  }
  return 0;
}

function insertImplicitMultiplication(src: string): string {
  return src
    .replace(/(\d)\s*n/g, '$1*n')
    .replace(/n\s*(\d)/g, 'n*$1')
    .replace(/\)\s*n/g, ')*n')
    .replace(/n\s*\(/g, 'n*(')
    .replace(/(\d)\s*\(/g, '$1*(')
    .replace(/\)\s*\(/g, ')*(');
}

export function normalizeFormula(formula: string): string {
  let compact = insertImplicitMultiplication(formula)
    .replace(/\s+/g, '')
    .replace(/\*\*/g, '^')
    .replace(/\+\-/g, '-')
    .replace(/--/g, '+')
    .replace(/\+0(?=$|[+-])/g, '')
    .replace(/-0(?=$|[+-])/g, '')
    .replace(/\+0\*n(?=$|[+-])/g, '')
    .replace(/-0\*n(?=$|[+-])/g, '')
    .replace(/^\+/, '');
  if (!compact) compact = '0';
  new Parser(tokenize(compact)).parse();
  return compact;
}

export function parseFormula(formula: string): FormulaFn {
  const normalized = normalizeFormula(formula);
  const expr = new Parser(tokenize(normalized)).parse();
  if (!containsN(expr)) throw new Error('A fórmula deve conter a variável obrigatória n.');
  const fn: FormulaFn = (n: number) => {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error('n inválido.');
    const value = evalExpr(expr, n);
    if (!Number.isInteger(value)) throw new Error('A fórmula gerou valor não inteiro.');
    return value;
  };
  fn(0); fn(1);
  return fn;
}

export function findSmallDivisor(num: number): number {
  const abs = Math.abs(Math.trunc(num));
  if (abs < 2) return abs;
  if (abs % 2 === 0) return 2;
  for (let d = 3; d * d <= abs; d += 2) if (abs % d === 0) return d;
  return 0;
}

export function testFormulaSequence(formula: string, limit = 1_000_000): TestResult {
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), MAX_LIMIT);
  const fn = parseFormula(formula);
  for (let n = 0; n < safeLimit; n++) {
    const value = fn(n);
    if (value < 2 || value > MAX_LIMIT || !isPrime(value)) {
      return { maxSequence: n, failedAt: n, failedDivisor: findSmallDivisor(value) };
    }
  }
  return { maxSequence: safeLimit, failedAt: -1, failedDivisor: 0 };
}

export function validateTier(formula: string, tier: Tier): boolean {
  try {
    const expr = new Parser(tokenize(normalizeFormula(formula))).parse();
    const d = degree(expr);
    if (tier === 'simple') return d === 2;
    if (tier === 'moderate') return d === 3 || d === 4;
    return d >= 5;
  } catch {
    return false;
  }
}
