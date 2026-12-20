import type { Digit, TileColorId } from './types';

export interface ColorStyle {
  id: TileColorId;
  label: string;
  fill: string;
  text: string;
}

/**
 * Visual metadata for each semantic color ID.
 * Enables dynamic objective labels (fixing the legacy hardcoded "Clear Reds" bug).
 */
export const COLOR_META: Readonly<Record<TileColorId, ColorStyle>> = {
  cyan: { id: 'cyan', label: 'Cyan', fill: '#06b6d4', text: '#082f49' },
  emerald: { id: 'emerald', label: 'Green', fill: '#10b981', text: '#022c22' },
  amber: { id: 'amber', label: 'Yellow', fill: '#facc15', text: '#422006' },
  orange: { id: 'orange', label: 'Orange', fill: '#f97316', text: '#431407' },
  coral: { id: 'coral', label: 'Coral', fill: '#fb7185', text: '#4c0519' },
  rose: { id: 'rose', label: 'Red', fill: '#e11d48', text: '#ffffff' },
  fuchsia: { id: 'fuchsia', label: 'Pink', fill: '#d946ef', text: '#ffffff' },
  indigo: { id: 'indigo', label: 'Indigo', fill: '#6366f1', text: '#ffffff' },
  violet: { id: 'violet', label: 'Violet', fill: '#8b5cf6', text: '#ffffff' },
};

/**
 * Strict 1:1 mapping from each digit (1..9) to a unique color ID.
 * Fixes the legacy GameMaker bug where digits 2 and 8 both used `c_lime`.
 */
export const DIGIT_PALETTE: Readonly<Record<Digit, TileColorId>> = {
  1: 'cyan',
  2: 'emerald',
  3: 'amber',
  4: 'orange',
  5: 'coral',
  6: 'rose',
  7: 'fuchsia',
  8: 'indigo',
  9: 'violet',
};

/** Return the color style assigned to a given tile digit. */
export function getDigitStyle(digit: Digit): ColorStyle {
  const colorId = DIGIT_PALETTE[digit];
  return COLOR_META[colorId];
}
