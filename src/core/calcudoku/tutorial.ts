import type { Lang, Puzzle } from './types';

export interface TutorialStep {
  targetCell: number;
  expectedDigit: number;
  highlightCells: number[];
  title: Record<Lang, string>;
  body: Record<Lang, string>;
}

/**
 * Hand-crafted, 100% unique-solution 4×4 tutorial board.
 *
 * Solution grid:
 *   Row 0: 1  2  3  4
 *   Row 1: 2  4  1  3
 *   Row 2: 3  1  4  2
 *   Row 3: 4  3  2  1
 *
 * Player starts with most cells filled cleanly except the 4 teaching cells:
 * - Step 1: idx 3  (Row 0, Col 3) -> 4   (unique row rule: 1, 2, 3 are already in Row 0!)
 * - Step 2: idx 5  (Row 1, Col 1) -> 4   (5+ cage with idx 6 = 1 -> 4 + 1 = 5!)
 * - Step 3: idx 10 (Row 2, Col 2) -> 4   (2− cage with idx 11 = 2 -> 4 − 2 = 2!)
 * - Step 4: idx 14 (Row 3, Col 2) -> 2   (×3+ Theory Cage with idx 15 = 1 -> 2 + 1 = 3, multiple of 3!)
 */
export const TUTORIAL_SOLUTION: readonly number[] = [
  1, 2, 3, 4,
  2, 4, 1, 3,
  3, 1, 4, 2,
  4, 3, 2, 1,
];

export const TUTORIAL_PUZZLE: Puzzle = {
  size: 4,
  useBoxes: false,
  solution: [...TUTORIAL_SOLUTION],
  givenIndices: [0, 1, 2, 4, 6, 7, 8, 9, 11, 12, 13, 15],
  cages: [
    { id: 0, cells: [0], constraint: { kind: 'single', target: 1 } },
    { id: 1, cells: [1], constraint: { kind: 'single', target: 2 } },
    { id: 2, cells: [2], constraint: { kind: 'single', target: 3 } },
    { id: 3, cells: [3, 7], constraint: { kind: 'exact', target: 7, operator: '+' } },
    { id: 4, cells: [4], constraint: { kind: 'single', target: 2 } },
    { id: 5, cells: [5, 6], constraint: { kind: 'exact', target: 5, operator: '+' } },
    { id: 6, cells: [8], constraint: { kind: 'single', target: 3 } },
    { id: 7, cells: [9], constraint: { kind: 'single', target: 1 } },
    { id: 8, cells: [10, 11], constraint: { kind: 'exact', target: 2, operator: '-' } },
    { id: 9, cells: [12], constraint: { kind: 'single', target: 4 } },
    { id: 10, cells: [13], constraint: { kind: 'single', target: 3 } },
    {
      id: 11,
      cells: [14, 15],
      constraint: { kind: 'theory', rule: { kind: 'multiples', base: 3 }, operator: '+' },
    },
  ],
  seed: 0,
  difficulty: 'easy',
  allowedOperators: ['+', '-'],
  theoryRule: { kind: 'multiples', base: 3 },
};

export const TUTORIAL_INITIAL_VALUES: readonly number[] = TUTORIAL_SOLUTION.map((v, idx) =>
  idx === 3 || idx === 5 || idx === 10 || idx === 14 ? 0 : v,
);

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    targetCell: 3,
    expectedDigit: 4,
    highlightCells: [0, 1, 2, 3],
    title: {
      ar: '1) قاعدة الصف: كل رقم مرة واحدة',
      en: '1) Row Rule: Every digit once',
    },
    body: {
      ar: 'الصف الأول فيه بالفعل 1 و 2 و 3. ممنوع التكرار! يبقى المربع المنوّر لازم يكون 4 — اضغط 4 تحت.',
      en: 'Row 1 already has 1, 2, and 3. No repeats allowed! The glowing cell must be 4 — tap 4 below.',
    },
  },
  {
    targetCell: 5,
    expectedDigit: 4,
    highlightCells: [5, 6],
    title: {
      ar: '2) مجموعة الجمع (5+)',
      en: '2) Addition Cage (5+)',
    },
    body: {
      ar: 'المربعين جوه الإطار ده مجموعهم لازم يساوي 5. بما إن فيه 1 جاهز، يبقى ناقص كام؟ اضغط 4!',
      en: 'The two cells in this frame must add up to 5. Since 1 is already there, tap 4!',
    },
  },
  {
    targetCell: 10,
    expectedDigit: 4,
    highlightCells: [10, 11],
    title: {
      ar: '3) مجموعة الطرح (2−)',
      en: '3) Subtraction Cage (2−)',
    },
    body: {
      ar: 'علامة (−) معناها الكبير ناقص الصغير = 2. معاك 2، عشان الفرق يبقى 2 اضغط 4!',
      en: 'Minus (−) means larger minus smaller = 2. With 2 already placed, tap 4!',
    },
  },
  {
    targetCell: 14,
    expectedDigit: 2,
    highlightCells: [14, 15],
    title: {
      ar: '4) المجموعة الملوّنة (×3+)',
      en: '4) Colored Theory Cage (×3+)',
    },
    body: {
      ar: 'بدل رقم ثابت، المجموعة دي بتطلب "مضاعف للعدد 3" (3 أو 6). معاك 1 — اضغط 2 عشان 2 + 1 = 3!',
      en: 'Instead of a fixed number, this cage wants a multiple of 3 (3 or 6). With 1 here, tap 2 so 2 + 1 = 3!',
    },
  },
];
