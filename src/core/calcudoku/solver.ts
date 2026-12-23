import { evaluateCageValues, formatCageLabel, getOperatorSymbol, matchesTheoryRule } from './theorems';
import type { Cage, CageConstraint, CageStatus, GridSize, HintResult, Puzzle } from './types';

/** Compute `2×3` Sudoku box index for a `6×6` board. */
export function getBoxIndex(row: number, col: number, size: GridSize): number {
  if (size !== 6) return 0;
  return Math.floor(row / 2) * 2 + Math.floor(col / 3);
}

/** Return all peer indices (same row, same col, and same 2×3 box when enabled) excluding `idx`. */
export function getPeerIndices(idx: number, size: GridSize, useBoxes: boolean): number[] {
  const row = Math.floor(idx / size);
  const col = idx % size;
  const peers = new Set<number>();

  for (let i = 0; i < size; i++) {
    const rIdx = row * size + i;
    if (rIdx !== idx) peers.add(rIdx);
    const cIdx = i * size + col;
    if (cIdx !== idx) peers.add(cIdx);
  }

  if (useBoxes && size === 6) {
    const br = Math.floor(row / 2) * 2;
    const bc = Math.floor(col / 3) * 3;
    for (let r = br; r < br + 2; r++) {
      for (let c = bc; c < bc + 3; c++) {
        const bIdx = r * size + c;
        if (bIdx !== idx) peers.add(bIdx);
      }
    }
  }

  return Array.from(peers);
}

/** Find all cells currently violating row/column(/box) uniqueness. */
export function getBoardConflicts(
  values: readonly number[],
  size: GridSize,
  useBoxes: boolean,
): Set<number> {
  const conflicts = new Set<number>();

  const markGroup = (indices: readonly number[]) => {
    const seen = new Map<number, number[]>();
    for (const idx of indices) {
      const v = values[idx] ?? 0;
      if (v <= 0) continue;
      const list = seen.get(v);
      if (list) list.push(idx);
      else seen.set(v, [idx]);
    }
    for (const list of seen.values()) {
      if (list.length > 1) {
        for (const idx of list) conflicts.add(idx);
      }
    }
  };

  for (let r = 0; r < size; r++) {
    const rowIdx: number[] = [];
    const colIdx: number[] = [];
    for (let c = 0; c < size; c++) {
      rowIdx.push(r * size + c);
      colIdx.push(c * size + r);
    }
    markGroup(rowIdx);
    markGroup(colIdx);
  }

  if (useBoxes && size === 6) {
    for (let br = 0; br < 6; br += 2) {
      for (let bc = 0; bc < 6; bc += 3) {
        const boxIdx: number[] = [];
        for (let r = br; r < br + 2; r++) {
          for (let c = bc; c < bc + 3; c++) {
            boxIdx.push(r * 6 + c);
          }
        }
        markGroup(boxIdx);
      }
    }
  }

  return conflicts;
}

/** Check whether a fully filled cage's numbers satisfy its constraint. */
export function isCageConstraintSatisfied(
  filledValues: readonly number[],
  constraint: CageConstraint,
): boolean {
  if (constraint.kind === 'single') {
    return filledValues.length === 1 && filledValues[0] === constraint.target;
  }
  const result = evaluateCageValues(filledValues, constraint.operator);
  if (result === null) return false;
  if (constraint.kind === 'exact') {
    return result === constraint.target;
  }
  return matchesTheoryRule(result, constraint.rule);
}

/** Evaluate UI display status (`empty`, `partial`, `valid`, `invalid`) for a cage. */
export function getCageStatus(values: readonly number[], cage: Cage): CageStatus {
  const filled: number[] = [];
  for (const idx of cage.cells) {
    const v = values[idx] ?? 0;
    if (v > 0) filled.push(v);
  }
  if (filled.length === 0) return 'empty';
  if (filled.length < cage.cells.length) return 'partial';
  return isCageConstraintSatisfied(filled, cage.constraint) ? 'valid' : 'invalid';
}

/** Fast feasibility check for solver pruning on a partially or fully assigned cage. */
export function isCageFeasible(
  filled: readonly number[],
  emptyCount: number,
  constraint: CageConstraint,
  maxDigit: number,
): boolean {
  if (emptyCount === 0) {
    return isCageConstraintSatisfied(filled, constraint);
  }

  if (constraint.kind === 'single') {
    return true;
  }

  const { operator } = constraint;

  if (operator === '+') {
    let sum = 0;
    for (const v of filled) sum += v;
    const minTotal = sum + emptyCount;
    const maxTotal = sum + emptyCount * maxDigit;

    if (constraint.kind === 'exact') {
      return constraint.target >= minTotal && constraint.target <= maxTotal;
    }
    for (let s = minTotal; s <= maxTotal; s++) {
      if (matchesTheoryRule(s, constraint.rule)) return true;
    }
    return false;
  }

  if (operator === '*') {
    let prod = 1;
    for (const v of filled) prod *= v;

    if (constraint.kind === 'exact') {
      if (constraint.target % prod !== 0) return false;
      const rem = constraint.target / prod;
      if (emptyCount === 1) {
        return rem >= 1 && rem <= maxDigit;
      }
      const maxRem = Math.pow(maxDigit, emptyCount);
      return rem >= 1 && rem <= maxRem;
    }

    if (emptyCount === 1) {
      for (let d = 1; d <= maxDigit; d++) {
        if (matchesTheoryRule(prod * d, constraint.rule)) return true;
      }
      return false;
    }
    const minTotal = prod;
    const maxTotal = prod * Math.pow(maxDigit, emptyCount);
    // Keep wide bound fast without enumerating large products.
    if (constraint.rule.kind === 'multiples') {
      const b = constraint.rule.base;
      const firstMult = Math.ceil(minTotal / b) * b;
      return firstMult <= maxTotal;
    }
    for (let d = 1; d <= maxDigit; d++) {
      const p1 = prod * d;
      if (emptyCount === 2) {
        for (let d2 = 1; d2 <= maxDigit; d2++) {
          if (matchesTheoryRule(p1 * d2, constraint.rule)) return true;
        }
      } else {
        // For >= 3 empty cells, fast interval check is sound.
        return true;
      }
    }
    return false;
  }

  // '-' and '/' are strictly 2-cell cages.
  if (filled.length === 0) return true;
  if (filled.length === 1 && emptyCount === 1) {
    const a = filled[0] ?? 0;
    for (let d = 1; d <= maxDigit; d++) {
      const res = evaluateCageValues([a, d], operator);
      if (res === null) continue;
      if (constraint.kind === 'exact' ? res === constraint.target : matchesTheoryRule(res, constraint.rule)) {
        return true;
      }
    }
    return false;
  }

  return true;
}

export interface SolveCountResult {
  count: number;
  solution: number[] | null;
  aborted: boolean;
}

/**
 * Count solutions for a Calcudoku puzzle up to `limit` using bitmasks + MRV + cage pruning.
 * Used during generation to guarantee **strictly 1 unique solution**.
 */
export function countSolutions(
  puzzle: Pick<Puzzle, 'size' | 'useBoxes' | 'cages'>,
  limit = 2,
  maxNodes = 90000,
): SolveCountResult {
  const { size, useBoxes, cages } = puzzle;
  const total = size * size;
  const allMask = (1 << size) - 1;
  const board = new Int8Array(total);
  const rowMask = new Int32Array(size);
  const colMask = new Int32Array(size);
  const boxMask = new Int32Array(size);
  const cellToCage = new Int16Array(total);
  cellToCage.fill(-1);

  for (let ci = 0; ci < cages.length; ci++) {
    const cage = cages[ci];
    if (!cage) continue;
    for (const idx of cage.cells) {
      cellToCage[idx] = ci;
    }
    if (cage.constraint.kind === 'single' && cage.cells.length === 1) {
      const idx = cage.cells[0]!;
      const val = cage.constraint.target;
      if (val < 1 || val > size) return { count: 0, solution: null, aborted: false };
      const r = Math.floor(idx / size);
      const c = idx % size;
      const b = useBoxes ? getBoxIndex(r, c, size) : 0;
      const bit = 1 << (val - 1);
      if ((rowMask[r]! & bit) !== 0 || (colMask[c]! & bit) !== 0 || (useBoxes && (boxMask[b]! & bit) !== 0)) {
        return { count: 0, solution: null, aborted: false };
      }
      board[idx] = val;
      rowMask[r] = rowMask[r]! | bit;
      colMask[c] = colMask[c]! | bit;
      if (useBoxes) boxMask[b] = boxMask[b]! | bit;
    }
  }

  let count = 0;
  let solution: number[] | null = null;
  let nodes = 0;
  let aborted = false;

  const filledBuf: number[] = [];

  function checkCageAt(cageIdx: number): boolean {
    const cage = cages[cageIdx];
    if (!cage) return true;
    filledBuf.length = 0;
    let empty = 0;
    for (const cell of cage.cells) {
      const v = board[cell]!;
      if (v > 0) filledBuf.push(v);
      else empty++;
    }
    return isCageFeasible(filledBuf, empty, cage.constraint, size);
  }

  function backtrack(): void {
    if (count >= limit || aborted) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }

    // MRV: pick the unassigned cell with the fewest legal digits (breaking ties by smaller cage).
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = size + 1;
    let bestCageSize = 99;

    for (let idx = 0; idx < total; idx++) {
      if (board[idx] !== 0) continue;
      const r = Math.floor(idx / size);
      const c = idx % size;
      const b = useBoxes ? getBoxIndex(r, c, size) : 0;
      const used = rowMask[r]! | colMask[c]! | (useBoxes ? boxMask[b]! : 0);
      const avail = allMask & ~used;
      if (avail === 0) return;

      let cCount = 0;
      let tmp = avail;
      while (tmp !== 0) {
        tmp &= tmp - 1;
        cCount++;
      }

      const cageIdx = cellToCage[idx]!;
      const cageLen = cageIdx >= 0 ? (cages[cageIdx]?.cells.length ?? 99) : 99;
      if (cCount < bestCount || (cCount === bestCount && cageLen < bestCageSize)) {
        bestIdx = idx;
        bestMask = avail;
        bestCount = cCount;
        bestCageSize = cageLen;
        if (bestCount === 1 && bestCageSize <= 2) break;
      }
    }

    if (bestIdx === -1) {
      count++;
      if (!solution) {
        solution = Array.from(board);
      }
      return;
    }

    const r = Math.floor(bestIdx / size);
    const c = bestIdx % size;
    const b = useBoxes ? getBoxIndex(r, c, size) : 0;
    const cageIdx = cellToCage[bestIdx]!;

    for (let d = 1; d <= size; d++) {
      const bit = 1 << (d - 1);
      if ((bestMask & bit) === 0) continue;

      board[bestIdx] = d;
      rowMask[r] = rowMask[r]! | bit;
      colMask[c] = colMask[c]! | bit;
      if (useBoxes) boxMask[b] = boxMask[b]! | bit;

      if (cageIdx < 0 || checkCageAt(cageIdx)) {
        backtrack();
      }

      board[bestIdx] = 0;
      rowMask[r] = rowMask[r]! & ~bit;
      colMask[c] = colMask[c]! & ~bit;
      if (useBoxes) boxMask[b] = boxMask[b]! & ~bit;

      if (count >= limit || aborted) return;
    }
  }

  backtrack();
  return { count, solution, aborted };
}

/** Check if the player's board completely and correctly solves `puzzle`. */
export function isPuzzleSolved(values: readonly number[], puzzle: Puzzle): boolean {
  const total = puzzle.size * puzzle.size;
  if (values.length !== total) return false;
  for (let i = 0; i < total; i++) {
    const v = values[i] ?? 0;
    if (v < 1 || v > puzzle.size) return false;
  }
  if (getBoardConflicts(values, puzzle.size, puzzle.useBoxes).size > 0) return false;
  for (const cage of puzzle.cages) {
    const cageVals = cage.cells.map((idx) => values[idx] ?? 0);
    if (!isCageConstraintSatisfied(cageVals, cage.constraint)) return false;
  }
  return true;
}

/** Return the set of candidate digits (`1..size`) allowed by row/col/box & cage feasibility. */
export function getLegalCandidates(
  idx: number,
  values: readonly number[],
  puzzle: Puzzle,
): number[] {
  const { size, useBoxes, cages } = puzzle;
  const used = new Set<number>();
  for (const p of getPeerIndices(idx, size, useBoxes)) {
    const v = values[p] ?? 0;
    if (v > 0) used.add(v);
  }
  const cage = cages.find((c) => c.cells.includes(idx));
  const out: number[] = [];

  for (let d = 1; d <= size; d++) {
    if (used.has(d)) continue;
    if (cage) {
      const filled: number[] = [d];
      let empty = 0;
      for (const ci of cage.cells) {
        if (ci === idx) continue;
        const v = values[ci] ?? 0;
        if (v > 0) filled.push(v);
        else empty++;
      }
      if (!isCageFeasible(filled, empty, cage.constraint, size)) continue;
    }
    out.push(d);
  }

  return out;
}

/**
 * Produce a helpful 2-step **Smart Hint** explaining *why* a cell takes its digit.
 */
export function findSmartHint(values: readonly number[], puzzle: Puzzle): HintResult | null {
  const { size, useBoxes, cages, solution } = puzzle;
  const total = size * size;

  // 1. Prioritize fixing any wrong cell that disagrees with the unique solution.
  for (let i = 0; i < total; i++) {
    const v = values[i] ?? 0;
    const sol = solution[i] ?? 0;
    if (v > 0 && v !== sol) {
      const cage = cages.find((c) => c.cells.includes(i));
      const r = Math.floor(i / size) + 1;
      const c = (i % size) + 1;
      return {
        cellIndex: i,
        value: sol,
        cageId: cage?.id ?? -1,
        highlightCells: cage ? [...cage.cells] : [i],
        reason: `Row ${r}, Col ${c} has a conflict with the unique solution — try ${sol}.`,
        reasonKind: 'conflict',
      };
    }
  }

  // 2. Look for a cage with exactly 1 empty cell left.
  for (const cage of cages) {
    const empties = cage.cells.filter((i) => (values[i] ?? 0) === 0);
    if (empties.length === 1) {
      const idx = empties[0]!;
      const sol = solution[idx]!;
      const label = formatCageLabel(cage.constraint);
      return {
        cellIndex: idx,
        value: sol,
        cageId: cage.id,
        highlightCells: [...cage.cells],
        reason: `Last empty cell in cage ${label} — only ${sol} completes it!`,
        reasonKind: 'last_cage',
      };
    }
  }

  // 3. Look for a row or column missing exactly 1 digit.
  for (let r = 0; r < size; r++) {
    const rowCells: number[] = [];
    for (let c = 0; c < size; c++) rowCells.push(r * size + c);
    const empties = rowCells.filter((i) => (values[i] ?? 0) === 0);
    if (empties.length === 1) {
      const idx = empties[0]!;
      const sol = solution[idx]!;
      const cage = cages.find((c) => c.cells.includes(idx));
      return {
        cellIndex: idx,
        value: sol,
        cageId: cage?.id ?? -1,
        highlightCells: rowCells,
        reason: `Row ${r + 1} is only missing ${sol}!`,
        reasonKind: 'last_row',
      };
    }
  }

  for (let c = 0; c < size; c++) {
    const colCells: number[] = [];
    for (let r = 0; r < size; r++) colCells.push(r * size + c);
    const empties = colCells.filter((i) => (values[i] ?? 0) === 0);
    if (empties.length === 1) {
      const idx = empties[0]!;
      const sol = solution[idx]!;
      const cage = cages.find((c) => c.cells.includes(idx));
      return {
        cellIndex: idx,
        value: sol,
        cageId: cage?.id ?? -1,
        highlightCells: colCells,
        reason: `Column ${c + 1} is only missing ${sol}!`,
        reasonKind: 'last_col',
      };
    }
  }

  // 4. Naked single (only 1 candidate fits row/col/box + cage math).
  let bestIdx = -1;
  let bestCandCount = size + 1;

  for (let i = 0; i < total; i++) {
    if ((values[i] ?? 0) > 0) continue;
    const cands = getLegalCandidates(i, values, puzzle);
    if (cands.length === 1) {
      const sol = solution[i]!;
      const cage = cages.find((c) => c.cells.includes(i));
      const r = Math.floor(i / size) + 1;
      const c = (i % size) + 1;
      const opNote =
        cage && cage.constraint.kind !== 'single'
          ? ` using ${formatCageLabel(cage.constraint)} (${getOperatorSymbol(cage.constraint.operator)})`
          : '';
      return {
        cellIndex: i,
        value: sol,
        cageId: cage?.id ?? -1,
        highlightCells: cage ? [...cage.cells] : [i],
        reason: `Only ${sol} fits Row ${r}, Col ${c}${opNote}.`,
        reasonKind: 'only_fits',
      };
    }
    if (cands.length < bestCandCount) {
      bestCandCount = cands.length;
      bestIdx = i;
    }
  }

  // 5. Fallback: point to the most constrained empty cell's cage.
  if (bestIdx >= 0) {
    const cage = cages.find((c) => c.cells.includes(bestIdx));
    const sol = solution[bestIdx]!;
    const peers = getPeerIndices(bestIdx, size, useBoxes);
    const label = cage ? formatCageLabel(cage.constraint) : '';
    return {
      cellIndex: bestIdx,
      value: sol,
      cageId: cage?.id ?? -1,
      highlightCells: cage ? [...cage.cells] : [bestIdx, ...peers.slice(0, 2)],
      reason: cage
        ? `Focus on cage ${label} — this cell must be ${sol}.`
        : `This cell must be ${sol}.`,
      reasonKind: 'focus',
    };
  }

  return null;
}
