import { countSolutions, getBoxIndex } from './solver';
import { evaluateCageValues, matchesTheoryRule } from './theorems';
import type {
  Cage,
  CageConstraint,
  Difficulty,
  GridSize,
  Operator,
  Puzzle,
  TheoryRule,
} from './types';

/** Deterministic Mulberry32 PRNG so every level and daily puzzle is reproducible. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}

/** Generate a random valid Latin square (optionally respecting 2×3 boxes on 6×6). */
export function generateSolutionGrid(
  size: GridSize,
  useBoxes: boolean,
  rng: () => number,
): number[] {
  const total = size * size;
  const board = new Int8Array(total);
  const rowMask = new Int32Array(size);
  const colMask = new Int32Array(size);
  const boxMask = new Int32Array(size);

  const digitsBase: number[] = [];
  for (let d = 1; d <= size; d++) digitsBase.push(d);

  function fill(idx: number): boolean {
    if (idx === total) return true;
    const r = Math.floor(idx / size);
    const c = idx % size;
    const b = useBoxes ? getBoxIndex(r, c, size) : 0;
    const used = rowMask[r]! | colMask[c]! | (useBoxes ? boxMask[b]! : 0);

    const choices = shuffleInPlace([...digitsBase], rng);
    for (const d of choices) {
      const bit = 1 << (d - 1);
      if ((used & bit) !== 0) continue;

      board[idx] = d;
      rowMask[r] = rowMask[r]! | bit;
      colMask[c] = colMask[c]! | bit;
      if (useBoxes) boxMask[b] = boxMask[b]! | bit;

      if (fill(idx + 1)) return true;

      board[idx] = 0;
      rowMask[r] = rowMask[r]! & ~bit;
      colMask[c] = colMask[c]! & ~bit;
      if (useBoxes) boxMask[b] = boxMask[b]! & ~bit;
    }
    return false;
  }

  fill(0);
  return Array.from(board);
}

function getOrthogonalNeighbors(idx: number, size: GridSize): number[] {
  const r = Math.floor(idx / size);
  const c = idx % size;
  const out: number[] = [];
  if (r > 0) out.push((r - 1) * size + c);
  if (r < size - 1) out.push((r + 1) * size + c);
  if (c > 0) out.push(r * size + (c - 1));
  if (c < size - 1) out.push(r * size + (c + 1));
  return out;
}

function pickDesiredCageSize(difficulty: Difficulty, size: GridSize, rng: () => number): number {
  const roll = rng();
  if (difficulty === 'easy') {
    if (roll < 0.55) return 2;
    if (roll < 0.92) return 3;
    return size >= 5 ? 4 : 3;
  }
  if (difficulty === 'medium') {
    if (roll < 0.42) return 2;
    if (roll < 0.85) return 3;
    return size >= 5 ? 4 : 3;
  }
  // Hard: more 3- and 4-cell cages for richer deduction.
  if (roll < 0.34) return 2;
  if (roll < 0.72) return 3;
  return 4;
}

function partitionIntoCages(
  size: GridSize,
  difficulty: Difficulty,
  rng: () => number,
): number[][] {
  const total = size * size;
  const assigned = new Int16Array(total);
  assigned.fill(-1);
  const cages: number[][] = [];
  const order = shuffleInPlace(
    Array.from({ length: total }, (_, i) => i),
    rng,
  );

  // Desired freebie single-cell clues for a welcoming flow.
  const maxSingletons =
    difficulty === 'easy'
      ? size === 4
        ? 2
        : 2
      : difficulty === 'medium'
        ? 1
        : size === 6
          ? 1
          : 0;
  let singletonsLeft = maxSingletons;

  for (const start of order) {
    if (assigned[start] !== -1) continue;

    if (singletonsLeft > 0 && rng() < 0.14) {
      const cid = cages.length;
      cages.push([start]);
      assigned[start] = cid;
      singletonsLeft--;
      continue;
    }

    const desiredLen = pickDesiredCageSize(difficulty, size, rng);
    const cells = [start];
    const cid = cages.length;
    assigned[start] = cid;

    while (cells.length < desiredLen) {
      const frontier: number[] = [];
      const seen = new Set<number>(cells);
      for (const cell of cells) {
        for (const n of getOrthogonalNeighbors(cell, size)) {
          if (assigned[n] === -1 && !seen.has(n)) {
            seen.add(n);
            frontier.push(n);
          }
        }
      }
      if (frontier.length === 0) break;
      const pick = frontier[Math.floor(rng() * frontier.length)]!;
      cells.push(pick);
      assigned[pick] = cid;
    }

    cages.push(cells);
  }

  // Merge excess isolated 1-cell cages into neighboring cages of length <= 3.
  const targetSingles = maxSingletons;
  let currentSingles = cages.filter((c) => c.length === 1).length;
  for (let cid = 0; cid < cages.length && currentSingles > targetSingles; cid++) {
    const cage = cages[cid];
    if (!cage || cage.length !== 1) continue;
    const cell = cage[0]!;
    const neighbors = shuffleInPlace(getOrthogonalNeighbors(cell, size), rng);
    for (const n of neighbors) {
      const nCid = assigned[n]!;
      const nCage = cages[nCid];
      if (nCid !== cid && nCage && nCage.length < 4) {
        nCage.push(cell);
        assigned[cell] = nCid;
        cages[cid] = [];
        currentSingles--;
        break;
      }
    }
  }

  return cages.filter((c) => c.length > 0);
}

function buildExactConstraint(
  values: readonly number[],
  allowedOperators: readonly Operator[],
  rng: () => number,
): CageConstraint {
  if (values.length === 1) {
    return { kind: 'single', target: values[0] ?? 1 };
  }

  const candidates: Array<{ op: Operator; target: number; weight: number }> = [];

  for (const op of allowedOperators) {
    if (values.length === 2) {
      const res = evaluateCageValues(values, op);
      if (res === null || res <= 0) continue;
      if (op === '/' && res < 2) continue; // avoid boring 1÷ cages
      if (op === '-' && res < 1) continue;
      const weight = op === '/' ? 26 : op === '-' ? 24 : op === '*' ? 26 : 24;
      candidates.push({ op, target: res, weight });
    } else if (op === '+' || op === '*') {
      const res = evaluateCageValues(values, op);
      if (res === null || res <= 0) continue;
      if (op === '*' && res > 240) continue; // keep multiplication mentally pleasant
      const weight = op === '*' ? 34 : 66;
      candidates.push({ op, target: res, weight });
    }
  }

  if (candidates.length === 0) {
    const sum = values.reduce((a, b) => a + b, 0);
    return { kind: 'exact', target: sum, operator: '+' };
  }

  const totalW = candidates.reduce((acc, c) => acc + c.weight, 0);
  let roll = rng() * totalW;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) {
      return { kind: 'exact', target: c.target, operator: c.op };
    }
  }
  const fallback = candidates[0]!;
  return { kind: 'exact', target: fallback.target, operator: fallback.op };
}

export interface GeneratePuzzleOptions {
  size: GridSize;
  difficulty: Difficulty;
  seed: number;
  useBoxes?: boolean;
  allowedOperators: readonly Operator[];
  theoryRule?: TheoryRule;
  /** Fraction of non-single cages to attempt promoting to theory cages (0..0.55). */
  theoryRatio?: number;
}

/**
 * Generate a mathematically verified **single unique solution** Calcudoku puzzle.
 * - Promotes eligible cages to **Theory Cages** ONLY when uniqueness (`solutionCount === 1`) holds.
 * - If an arithmetic partition initially allows >1 solution, gently reveals 1 differing cell
 *   as a clue so generation always finishes cleanly and quickly in the browser.
 */
export function generateUniquePuzzle(options: GeneratePuzzleOptions): Puzzle {
  const {
    size,
    difficulty,
    seed,
    allowedOperators,
    theoryRule,
    theoryRatio = 0,
  } = options;
  const useBoxes = Boolean(options.useBoxes && size === 6);
  const ops: readonly Operator[] = allowedOperators.length > 0 ? allowedOperators : ['+'];

  let bestPuzzle: Puzzle | null = null;
  let bestScore = -1;
  const requireTheory = Boolean(theoryRule && theoryRatio > 0);
  const maxAttempts = requireTheory ? 64 : 28;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = createSeededRng(seed + attempt * 7919);
    const solution = generateSolutionGrid(size, useBoxes, rng);
    const rawCages = partitionIntoCages(size, difficulty, rng);

    const cages: Cage[] = rawCages.map((cells, id) => {
      const vals = cells.map((idx) => solution[idx] ?? 1);
      return {
        id,
        cells,
        constraint: buildExactConstraint(vals, ops, rng),
      };
    });

    const puzzle: Puzzle = {
      size,
      useBoxes,
      solution,
      givenIndices: [],
      cages,
      seed,
      difficulty,
      allowedOperators: ops,
      ...(theoryRule ? { theoryRule } : {}),
    };

    // Ensure arithmetic baseline is unique; if ambiguous, promote up to maxExtraClues removable leaf cells.
    let solveRes = countSolutions(puzzle, 2, 70000);
    if (solveRes.aborted) continue;

    const isConnected = (cells: readonly number[]): boolean => {
      if (cells.length <= 1) return true;
      const cellSet = new Set(cells);
      const seen = new Set<number>([cells[0]!]);
      const queue = [cells[0]!];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const n of getOrthogonalNeighbors(cur, size)) {
          if (cellSet.has(n) && !seen.has(n)) {
            seen.add(n);
            queue.push(n);
          }
        }
      }
      return seen.size === cells.length;
    };

    let extraClues = 0;
    const maxExtraClues = size === 4 ? 2 : size === 5 ? 3 : 4;
    while (solveRes.count > 1 && extraClues < maxExtraClues) {
      let pickCage: Cage | null = null;
      let splitPos = -1;
      for (const c of cages) {
        if (c.cells.length < 2) continue;
        if (pickCage && c.cells.length <= pickCage.cells.length) continue;
        for (let k = c.cells.length - 1; k >= 0; k--) {
          const remaining = c.cells.filter((_, idx) => idx !== k);
          if (isConnected(remaining)) {
            pickCage = c;
            splitPos = k;
            break;
          }
        }
      }
      if (!pickCage || splitPos < 0) break;

      const [splitIdx] = pickCage.cells.splice(splitPos, 1);
      if (splitIdx === undefined) break;
      const remVals = pickCage.cells.map((idx) => solution[idx] ?? 1);
      pickCage.constraint = buildExactConstraint(remVals, ops, rng);
      cages.push({
        id: cages.length,
        cells: [splitIdx],
        constraint: { kind: 'single', target: solution[splitIdx] ?? 1 },
      });
      extraClues++;
      solveRes = countSolutions(puzzle, 2, 70000);
      if (solveRes.aborted) break;
    }

    if (solveRes.aborted || solveRes.count !== 1) continue;

    // Safely promote eligible arithmetic cages into Theory Cages while preserving uniqueness.
    let promoted = 0;
    let desiredTheory = 0;
    if (theoryRule && theoryRatio > 0) {
      const nonSingleCount = cages.filter((c) => c.constraint.kind !== 'single').length;
      desiredTheory = Math.max(1, Math.round(nonSingleCount * Math.min(0.55, theoryRatio)));

      const eligible = cages.filter(
        (c) =>
          c.constraint.kind === 'exact' &&
          matchesTheoryRule(c.constraint.target, theoryRule) &&
          c.cells.length >= 2,
      );
      shuffleInPlace(eligible, rng);

      for (const cage of eligible) {
        if (promoted >= desiredTheory) break;
        const original = cage.constraint;
        if (original.kind !== 'exact') continue;
        cage.constraint = {
          kind: 'theory',
          rule: theoryRule,
          operator: original.operator,
        };
        const check = countSolutions(puzzle, 2, 45000);
        if (!check.aborted && check.count === 1) {
          promoted++;
        } else {
          cage.constraint = original;
        }
      }
    }

    puzzle.givenIndices = cages
      .filter((c) => c.constraint.kind === 'single')
      .map((c) => c.cells[0]!);

    const usedOps = new Set<Operator>();
    for (const c of cages) {
      if (c.constraint.kind !== 'single') usedOps.add(c.constraint.operator);
    }

    const minDesiredTheory = requireTheory ? (size >= 5 ? Math.min(2, desiredTheory) : 1) : 0;
    const minDesiredOps = Math.min(ops.length, size === 4 ? 2 : 3);
    const qualityScore =
      promoted * 100 +
      usedOps.size * 18 -
      puzzle.givenIndices.length * 4;

    if (qualityScore > bestScore) {
      bestScore = qualityScore;
      bestPuzzle = puzzle;
    }

    if (promoted >= minDesiredTheory && usedOps.size >= minDesiredOps && puzzle.givenIndices.length <= maxExtraClues + 2) {
      return puzzle;
    }
  }

  if (bestPuzzle) {
    return bestPuzzle;
  }

  // Ultra-safe deterministic fallback: 4×4 or N×N Latin square with single-cell clues revealed as needed.
  const fallbackRng = createSeededRng(seed ^ 0x5bd1e995);
  const solution = generateSolutionGrid(size, useBoxes, fallbackRng);
  const cages: Cage[] = [];
  for (let i = 0; i < solution.length; i++) {
    cages.push({
      id: i,
      cells: [i],
      constraint: { kind: 'single', target: solution[i] ?? 1 },
    });
  }
  return {
    size,
    useBoxes,
    solution,
    givenIndices: cages.map((c) => c.cells[0]!),
    cages,
    seed,
    difficulty,
    allowedOperators: ops,
    ...(theoryRule ? { theoryRule } : {}),
  };
}
