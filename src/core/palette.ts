import type { Digit, TileColorId } from './types';

export interface ColorStyle {
  id: TileColorId;
  label: string;
  fill: string;
  text: string;
}

/**
 * Six maximally distinct Jewel-on-Slate hues for digits 1..6.
 */
export const COLOR_META: Readonly<Record<TileColorId, ColorStyle>> = {
  cyan: { id: 'cyan', label: 'Cyan', fill: '#06b6d4', text: '#082f49' },
  emerald: { id: 'emerald', label: 'Green', fill: '#10b981', text: '#022c22' },
  amber: { id: 'amber', label: 'Yellow', fill: '#facc15', text: '#422006' },
  orange: { id: 'orange', label: 'Orange', fill: '#f97316', text: '#431407' },
  rose: { id: 'rose', label: 'Red', fill: '#f43f5e', text: '#ffffff' },
  violet: { id: 'violet', label: 'Violet', fill: '#8b5cf6', text: '#ffffff' },
};

/**
 * Strict 1:1 mapping from each digit (1..6) to a unique semantic color ID.
 */
export const DIGIT_PALETTE: Readonly<Record<Digit, TileColorId>> = {
  1: 'cyan',
  2: 'emerald',
  3: 'amber',
  4: 'orange',
  5: 'rose',
  6: 'violet',
};

/** Return the color style assigned to a given tile digit. */
export function getDigitStyle(digit: Digit): ColorStyle {
  const colorId = DIGIT_PALETTE[digit];
  return COLOR_META[colorId];
}
