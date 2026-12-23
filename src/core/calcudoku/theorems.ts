import type { Cage, CageConstraint, Operator, TheoryRule } from './types';

const OPERATOR_SYMBOLS: Readonly<Record<Operator, string>> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

/** Crisp Unicode display symbol for an arithmetic operator. */
export function getOperatorSymbol(op: Operator): string {
  return OPERATOR_SYMBOLS[op];
}

/** Return true if integer `n` is prime (`>= 2`). */
export function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2 || n === 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  const limit = Math.floor(Math.sqrt(n));
  for (let i = 5; i <= limit; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

/** Return true if integer `n` is a non-negative perfect square. */
export function isPerfectSquare(n: number): boolean {
  if (!Number.isInteger(n) || n < 0) return false;
  const root = Math.floor(Math.sqrt(n));
  return root * root === n;
}

/** Return true if integer `n` belongs to the Fibonacci sequence. */
export function isFibonacci(n: number): boolean {
  if (!Number.isInteger(n) || n < 0) return false;
  const fiveNSq = 5 * n * n;
  return isPerfectSquare(fiveNSq + 4) || isPerfectSquare(fiveNSq - 4);
}

/** Return true if positive integer `n` satisfies `rule`. */
export function matchesTheoryRule(n: number, rule: TheoryRule): boolean {
  if (!Number.isInteger(n) || n <= 0) return false;
  switch (rule.kind) {
    case 'multiples':
      return rule.base > 0 && n % rule.base === 0;
    case 'fibonacci':
      return n >= rule.minVal && isFibonacci(n);
    case 'squares':
      return n >= rule.minVal && isPerfectSquare(n);
    case 'primes':
      return n >= rule.minVal && isPrime(n);
  }
}

/** Short label printed inside a Theory Cage badge, e.g. `PRIME`, `FIB`, `n²`, `×5`. */
export function getTheoryShortLabel(rule: TheoryRule): string {
  switch (rule.kind) {
    case 'multiples':
      return `×${rule.base}`;
    case 'fibonacci':
      return 'FIB';
    case 'squares':
      return 'n²';
    case 'primes':
      return 'PRIME';
  }
}

/** Crisp human-readable label for a cage constraint badge. */
export function formatCageLabel(constraint: CageConstraint): string {
  if (constraint.kind === 'single') {
    return String(constraint.target);
  }
  const sym = getOperatorSymbol(constraint.operator);
  if (constraint.kind === 'exact') {
    return `${constraint.target}${sym}`;
  }
  return `${getTheoryShortLabel(constraint.rule)}${sym}`;
}

export interface TheoryMeta {
  title: string;
  shortLabel: string;
  summary: string;
  examples: string;
}

/** Return friendly metadata for explaining a theory rule in modals and strips. */
export function getTheoryMetadata(rule: TheoryRule): TheoryMeta {
  switch (rule.kind) {
    case 'multiples': {
      const b = rule.base;
      return {
        title: `Multiples of ${b}`,
        shortLabel: `×${b}`,
        summary: `Any cage marked ×${b} must evaluate to a positive multiple of ${b}.`,
        examples: `${b} · ${b * 2} · ${b * 3} · ${b * 4}…`,
      };
    }
    case 'fibonacci':
      return {
        title: 'Fibonacci Sequence',
        shortLabel: 'FIB',
        summary: 'Each number is the sum of the two before it. Theory cages must hit a Fibonacci value.',
        examples: rule.minVal <= 5 ? '5 · 8 · 13 · 21 · 34…' : '8 · 13 · 21 · 34…',
      };
    case 'squares':
      return {
        title: 'Perfect Squares',
        shortLabel: 'n²',
        summary: 'Theory cages must evaluate to an exact integer square (n × n).',
        examples: rule.minVal <= 4 ? '4 · 9 · 16 · 25 · 36…' : '9 · 16 · 25 · 36…',
      };
    case 'primes':
      return {
        title: rule.minVal <= 5 ? 'Prime Numbers' : `Primes ≥ ${rule.minVal}`,
        shortLabel: 'PRIME',
        summary: 'Primes are only divisible by 1 and themselves. Solve the cage to produce a prime!',
        examples:
          rule.minVal <= 5
            ? '2 · 3 · 5 · 7 · 11 · 13…'
            : rule.minVal <= 7
              ? '7 · 11 · 13 · 17 · 19…'
              : '11 · 13 · 17 · 19 · 23…',
      };
  }
}

/**
 * Evaluate a completed cage's numeric result under Calcudoku rules.
 * - `'+'` and `'*'` work on any cage size (commutative).
 * - `'-'` and `'/'` strictly expect 2 values and apply larger-op-smaller;
 *   returns `null` if division isn't an exact positive integer.
 */
export function evaluateCageValues(values: readonly number[], operator: Operator): number | null {
  if (values.length === 0) return null;
  if (operator === '+') {
    let sum = 0;
    for (const v of values) sum += v;
    return sum;
  }
  if (operator === '*') {
    let prod = 1;
    for (const v of values) prod *= v;
    return prod;
  }
  if (values.length !== 2) return null;
  const a = values[0] ?? 0;
  const b = values[1] ?? 0;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (operator === '-') {
    return hi - lo;
  }
  if (lo <= 0 || hi % lo !== 0) return null;
  return hi / lo;
}

/** Compute live status string for the HUD when a player selects a cage. */
export function describeCageLiveState(values: readonly number[], cage: Cage): string {
  const { constraint } = cage;
  if (constraint.kind === 'single') {
    const v = values[0] ?? 0;
    return v > 0 ? `Clue: ${v}` : `Given: ${constraint.target}`;
  }

  const filled = values.filter((v) => v > 0);
  const sym = getOperatorSymbol(constraint.operator);
  const targetLabel =
    constraint.kind === 'exact'
      ? String(constraint.target)
      : getTheoryShortLabel(constraint.rule);

  if (filled.length === 0) {
    return `Cage ${formatCageLabel(constraint)} · ${cage.cells.length} cells`;
  }

  if (filled.length < cage.cells.length) {
    if (constraint.operator === '+') {
      const s = filled.reduce((a, b) => a + b, 0);
      return `Now: ${filled.join(' + ')} = ${s}  →  ${targetLabel}`;
    }
    if (constraint.operator === '*') {
      const p = filled.reduce((a, b) => a * b, 1);
      return `Now: ${filled.join(' × ')} = ${p}  →  ${targetLabel}`;
    }
    return `Now: ${filled[0]} ${sym} ?  →  ${targetLabel}`;
  }

  const res = evaluateCageValues(filled, constraint.operator);
  if (res === null) {
    return `Not exact integer ${sym}  ✗`;
  }
  const ok =
    constraint.kind === 'exact'
      ? res === constraint.target
      : matchesTheoryRule(res, constraint.rule);

  const ordered =
    constraint.operator === '-' || constraint.operator === '/'
      ? [...filled].sort((a, b) => b - a)
      : filled;
  return `${ordered.join(` ${sym} `)} = ${res}  ${ok ? '✓' : '✗'}`;
}
