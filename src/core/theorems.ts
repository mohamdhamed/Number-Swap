import type { NumberTheoryRule, PathOperand, TileOperator } from './types';

export interface RuleMetadata {
  title: string;
  shortLabel: string;
  summary: string;
  sequencePreview: readonly string[];
  exampleEquation: string;
  rewardGuide: string;
  hudPill: string;
}

export interface ExpressionResult {
  validExpression: boolean;
  result: number;
}

const OPERATOR_SYMBOLS: Readonly<Record<TileOperator, string>> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

/** Return the crisp display symbol for a tile operator. */
export function getOperatorSymbol(op: TileOperator): string {
  return OPERATOR_SYMBOLS[op];
}

/** Return true if integer `n` is a prime number (`>= 2`). */
export function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) {
    return false;
  }
  if (n === 2 || n === 3) {
    return true;
  }
  if (n % 2 === 0 || n % 3 === 0) {
    return false;
  }
  const limit = Math.floor(Math.sqrt(n));
  for (let i = 5; i <= limit; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) {
      return false;
    }
  }
  return true;
}

/** Return true if integer `n` is a non-negative perfect square. */
export function isPerfectSquare(n: number): boolean {
  if (!Number.isInteger(n) || n < 0) {
    return false;
  }
  const root = Math.floor(Math.sqrt(n));
  return root * root === n;
}

/** Return true if integer `n` belongs to the Fibonacci sequence. */
export function isFibonacci(n: number): boolean {
  if (!Number.isInteger(n) || n < 0) {
    return false;
  }
  // Exact integer criterion: n is Fibonacci iff 5n² + 4 or 5n² - 4 is a perfect square.
  const fiveNSq = 5 * n * n;
  return isPerfectSquare(fiveNSq + 4) || isPerfectSquare(fiveNSq - 4);
}

/** Return true if evaluated integer `n` satisfies the active number theory rule. */
export function matchesRule(n: number, rule: NumberTheoryRule): boolean {
  if (!Number.isInteger(n) || n <= 0) {
    return false;
  }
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

/**
 * Return the smallest valid integer strictly greater than `Math.max(0, currentValue)`
 * that satisfies `rule` — used as a live hint (`NEXT: 13`) in the Sum Bar.
 */
export function getNextTargetForRule(currentValue: number, rule: NumberTheoryRule): number {
  const start = Math.max(0, Math.floor(currentValue));
  switch (rule.kind) {
    case 'multiples': {
      const base = Math.max(1, rule.base);
      return (Math.floor(start / base) + 1) * base;
    }
    case 'fibonacci': {
      let a = 1;
      let b = 1;
      while (b < rule.minVal || b <= start) {
        const next = a + b;
        a = b;
        b = next;
      }
      return b;
    }
    case 'squares': {
      let k = Math.max(1, Math.ceil(Math.sqrt(Math.max(rule.minVal, start + 1))));
      while (k * k < rule.minVal || k * k <= start) {
        k++;
      }
      return k * k;
    }
    case 'primes': {
      let candidate = Math.max(rule.minVal, start + 1);
      while (!isPrime(candidate)) {
        candidate++;
      }
      return candidate;
    }
  }
}

/**
 * Evaluate a single binary step left-to-right.
 * Division (`'/'`) is strictly exact integer division (`acc > 0 && v > 0 && acc % v === 0`).
 */
export function applyOperator(acc: number, operator: TileOperator, value: number): ExpressionResult {
  switch (operator) {
    case '+':
      return { validExpression: true, result: acc + value };
    case '-':
      return { validExpression: true, result: acc - value };
    case '*':
      return { validExpression: true, result: acc * value };
    case '/':
      if (acc > 0 && value > 0 && acc % value === 0) {
        return { validExpression: true, result: acc / value };
      }
      return { validExpression: false, result: acc };
  }
}

/**
 * Evaluate a path of tile operands sequentially left-to-right (NO PEMDAS).
 * The 1st operand always sets the starting value regardless of its badge.
 */
export function evaluateOperands(operands: readonly PathOperand[]): ExpressionResult {
  const first = operands[0];
  if (!first) {
    return { validExpression: true, result: 0 };
  }

  let acc = first.value;
  for (let i = 1; i < operands.length; i++) {
    const operand = operands[i];
    if (!operand) continue;
    const step = applyOperator(acc, operand.operator, operand.value);
    if (!step.validExpression) {
      return { validExpression: false, result: acc };
    }
    acc = step.result;
  }

  return { validExpression: true, result: acc };
}

/**
 * Format an operand sequence into a readable sequential equation string.
 * Compacts gracefully if longer than 5 operands.
 */
export function formatEquation(operands: readonly PathOperand[]): string {
  if (operands.length === 0) {
    return '';
  }
  const evalRes = evaluateOperands(operands);
  if (operands.length > 5) {
    return `${operands.length} tiles = ${evalRes.result}`;
  }

  const first = operands[0];
  if (!first) {
    return '';
  }
  if (operands.length === 1) {
    return String(first.value);
  }

  let text = String(first.value);
  for (let i = 1; i < operands.length; i++) {
    const op = operands[i];
    if (!op) continue;
    text += ` ${getOperatorSymbol(op.operator)} ${op.value}`;
  }

  return `${text} = ${evalRes.result}`;
}

/** Return concise, player-friendly metadata and examples for a Number Theory rule. */
export function getRuleMetadata(rule: NumberTheoryRule): RuleMetadata {
  switch (rule.kind) {
    case 'multiples': {
      const b = rule.base;
      const b2 = b * 2;
      const b3 = b * 3;
      const b4 = b * 4;
      const ex =
        b === 7
          ? '3 + 4 = 7  or  5 × 3 − 1 = 14 ⚡'
          : b === 11
            ? '5 + 6 = 11  or  4 × 6 − 2 = 22 ⚡'
            : `${Math.floor(b / 2)} + ${Math.ceil(b / 2)} = ${b}`;
      return {
        title: `Multiples of ${b}`,
        shortLabel: `×${b}`,
        summary: `Build any expression evaluating to a positive multiple of ${b} (${b}, ${b2}, ${b3}…).`,
        sequencePreview: [String(b), `${b2}⚡`, `${b3}💣`, String(b4)],
        exampleEquation: ex,
        rewardGuide: `${b2} = Line Clear ⚡ · ${b3}+ = Bomb 💣`,
        hudPill: `×${b}: ${b} · ${b2}⚡ · ${b3}💣`,
      };
    }
    case 'fibonacci':
      return {
        title: 'Fibonacci Sequence',
        shortLabel: 'FIB',
        summary: 'Each number is the sum of the two before it. Hit 8 or higher in the Fibonacci sequence!',
        sequencePreview: ['8', '13', '21⚡', '34💣', '55'],
        exampleEquation: '4 × 5 + 1 = 21 ⚡',
        rewardGuide: '13 = 1.5× · 21 = Line Clear ⚡ · 34+ = Bomb 💣',
        hudPill: 'FIB: 8 · 13 · 21⚡ · 34💣',
      };
    case 'squares':
      return {
        title: 'Perfect Squares',
        shortLabel: 'n²',
        summary: 'Hit exact integer squares (n × n) starting from 9: 9, 16, 25, 36, 49…',
        sequencePreview: ['9', '16', '25⚡', '36💣', '49'],
        exampleEquation: '4 × 6 + 1 = 25 ⚡',
        rewardGuide: '16 = 1.5× · 25 = Line Clear ⚡ · 36+ = Bomb 💣',
        hudPill: 'SQUARES: 9 · 16 · 25⚡ · 36💣',
      };
    case 'primes':
      return {
        title: 'Prime Numbers ≥ 11',
        shortLabel: 'PRIME',
        summary: 'A prime has only two divisors: 1 and itself. Use × to climb, then +/− to break composites!',
        sequencePreview: ['11', '13', '17⚡', '19⚡', '23⚡', '29💣'],
        exampleEquation: '4 × 5 − 3 = 17 ⚡',
        rewardGuide: '13 = 1.5× · 17+ = Line Clear ⚡ · 29+ = Bomb 💣',
        hudPill: 'PRIMES ≥11: 11 · 13 · 17⚡ · 29💣',
      };
  }
}
