import { describe, expect, it } from 'vitest';
import {
  applyOperator,
  evaluateOperands,
  formatEquation,
  getNextTargetForRule,
  getRuleMetadata,
  isFibonacci,
  isPerfectSquare,
  isPrime,
  matchesRule,
} from '../src/core/theorems';

describe('number theory predicates', () => {
  it('identifies primes accurately', () => {
    expect(isPrime(-5)).toBe(false);
    expect(isPrime(0)).toBe(false);
    expect(isPrime(1)).toBe(false);
    expect(isPrime(2)).toBe(true);
    expect(isPrime(3)).toBe(true);
    expect(isPrime(9)).toBe(false);
    expect(isPrime(11)).toBe(true);
    expect(isPrime(13)).toBe(true);
    expect(isPrime(15)).toBe(false);
    expect(isPrime(17)).toBe(true);
    expect(isPrime(29)).toBe(true);
    expect(isPrime(31)).toBe(true);
    expect(isPrime(33)).toBe(false);
  });

  it('identifies perfect squares accurately', () => {
    expect(isPerfectSquare(-4)).toBe(false);
    expect(isPerfectSquare(0)).toBe(true);
    expect(isPerfectSquare(9)).toBe(true);
    expect(isPerfectSquare(16)).toBe(true);
    expect(isPerfectSquare(25)).toBe(true);
    expect(isPerfectSquare(36)).toBe(true);
    expect(isPerfectSquare(12)).toBe(false);
    expect(isPerfectSquare(20)).toBe(false);
  });

  it('identifies Fibonacci numbers accurately', () => {
    for (const f of [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144]) {
      expect(isFibonacci(f)).toBe(true);
    }
    for (const nf of [-1, 4, 6, 7, 9, 10, 12, 14, 20, 22, 33]) {
      expect(isFibonacci(nf)).toBe(false);
    }
  });

  it('evaluates matchesRule and getNextTargetForRule across all 4 theorem kinds', () => {
    expect(matchesRule(7, { kind: 'multiples', base: 7 })).toBe(true);
    expect(matchesRule(14, { kind: 'multiples', base: 7 })).toBe(true);
    expect(matchesRule(0, { kind: 'multiples', base: 7 })).toBe(false);
    expect(getNextTargetForRule(8, { kind: 'multiples', base: 7 })).toBe(14);

    expect(matchesRule(5, { kind: 'fibonacci', minVal: 8 })).toBe(false);
    expect(matchesRule(8, { kind: 'fibonacci', minVal: 8 })).toBe(true);
    expect(matchesRule(21, { kind: 'fibonacci', minVal: 8 })).toBe(true);
    expect(getNextTargetForRule(8, { kind: 'fibonacci', minVal: 8 })).toBe(13);
    expect(getNextTargetForRule(0, { kind: 'fibonacci', minVal: 8 })).toBe(8);

    expect(matchesRule(4, { kind: 'squares', minVal: 9 })).toBe(false);
    expect(matchesRule(9, { kind: 'squares', minVal: 9 })).toBe(true);
    expect(matchesRule(25, { kind: 'squares', minVal: 9 })).toBe(true);
    expect(getNextTargetForRule(9, { kind: 'squares', minVal: 9 })).toBe(16);

    expect(matchesRule(7, { kind: 'primes', minVal: 11 })).toBe(false);
    expect(matchesRule(11, { kind: 'primes', minVal: 11 })).toBe(true);
    expect(matchesRule(17, { kind: 'primes', minVal: 11 })).toBe(true);
    expect(getNextTargetForRule(11, { kind: 'primes', minVal: 11 })).toBe(13);
    expect(getNextTargetForRule(13, { kind: 'primes', minVal: 11 })).toBe(17);
  });
});

describe('sequential operators & equation formatting', () => {
  it('evaluates strictly left-to-right (no PEMDAS) and ignores operator on first tile', () => {
    const res = evaluateOperands([
      { value: 4, operator: '/' }, // ignored (start tile)
      { value: 3, operator: '*' }, // 4 * 3 = 12
      { value: 5, operator: '-' }, // 12 - 5 = 7
      { value: 6, operator: '+' }, // 7 + 6 = 13
    ]);
    expect(res).toEqual({ validExpression: true, result: 13 });
  });

  it('allows negative intermediate values that recover to positive results', () => {
    const res = evaluateOperands([
      { value: 2, operator: '+' },
      { value: 5, operator: '-' }, // -3
      { value: 11, operator: '+' }, // +8
    ]);
    expect(res).toEqual({ validExpression: true, result: 8 });
  });

  it('enforces exact integer division only', () => {
    expect(applyOperator(9, '/', 3)).toEqual({ validExpression: true, result: 3 });
    expect(applyOperator(7, '/', 3)).toEqual({ validExpression: false, result: 7 });
    expect(applyOperator(0, '/', 2)).toEqual({ validExpression: false, result: 0 });
    expect(applyOperator(-6, '/', 2)).toEqual({ validExpression: false, result: -6 });
    expect(
      evaluateOperands([
        { value: 4, operator: '+' },
        { value: 5, operator: '+' }, // 9
        { value: 3, operator: '/' }, // 9 / 3 = 3
        { value: 6, operator: '*' }, // 3 * 6 = 18
      ]),
    ).toEqual({ validExpression: true, result: 18 });
    expect(
      evaluateOperands([
        { value: 4, operator: '+' },
        { value: 3, operator: '+' }, // 7
        { value: 3, operator: '/' }, // invalid
      ]).validExpression,
    ).toBe(false);
  });

  it('formats equations cleanly and compacts long expressions', () => {
    expect(formatEquation([{ value: 6, operator: '+' }])).toBe('6');

    expect(
      formatEquation([
        { value: 4, operator: '*' },
        { value: 3, operator: '*' },
        { value: 5, operator: '-' },
        { value: 6, operator: '+' },
      ]),
    ).toBe('4 × 3 − 5 + 6 = 13');

    expect(
      formatEquation([
        { value: 1, operator: '+' },
        { value: 2, operator: '+' },
        { value: 3, operator: '+' },
        { value: 4, operator: '+' },
        { value: 5, operator: '+' },
        { value: 6, operator: '+' },
      ]),
    ).toBe('6 tiles = 21');
  });

  it('returns clear metadata for every theorem kind', () => {
    expect(getRuleMetadata({ kind: 'multiples', base: 7 }).title).toBe('Multiples of 7');
    expect(getRuleMetadata({ kind: 'fibonacci', minVal: 8 }).shortLabel).toBe('FIB');
    expect(getRuleMetadata({ kind: 'squares', minVal: 9 }).shortLabel).toBe('n²');
    expect(getRuleMetadata({ kind: 'primes', minVal: 11 }).shortLabel).toBe('PRIME');
  });
});
