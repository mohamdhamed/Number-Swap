import { isOrthogonalAdjacent, posEquals } from '../core/rules';
import type { GridPos } from '../core/types';

export interface PointerControllerCallbacks {
  screenToGrid: (clientX: number, clientY: number, forgivingRadiusFactor?: number) => GridPos | null;
  clientToCanvas: (clientX: number, clientY: number) => { x: number; y: number };
  isInteractionAllowed: () => boolean;
  isSwapMode: () => boolean;
  canPickSwapTile: (pos: GridPos) => boolean;
  onSwapInvalidPick?: () => void;
  onDragStart: (pos: GridPos, pointerPos: { x: number; y: number }) => void;
  onDragMove: (pos: GridPos | null, pointerPos: { x: number; y: number }) => void;
  onDragEnd: () => void;
  onSwapPickChange: (firstPick: GridPos | null) => void;
  onSwapAttempt: (a: GridPos, b: GridPos) => void;
}

const DRAG_FORGIVING_RADIUS = 0.43;

/**
 * Unified Pointer Events controller supporting mouse & touch dragging
 * with forgiving hit radii and toggleable Tactical Swap tapping.
 */
export class PointerController {
  private readonly canvas: HTMLCanvasElement;
  private readonly cb: PointerControllerCallbacks;
  private activePointerId: number | null = null;
  private swapFirstPick: GridPos | null = null;

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (!this.cb.isInteractionAllowed()) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (this.cb.isSwapMode()) {
      const pos = this.cb.screenToGrid(e.clientX, e.clientY);
      if (!pos) return;

      if (!this.cb.canPickSwapTile(pos)) {
        this.cb.onSwapInvalidPick?.();
        return;
      }

      if (!this.swapFirstPick) {
        this.swapFirstPick = pos;
        this.cb.onSwapPickChange(pos);
      } else if (posEquals(this.swapFirstPick, pos)) {
        this.swapFirstPick = null;
        this.cb.onSwapPickChange(null);
      } else if (isOrthogonalAdjacent(this.swapFirstPick, pos)) {
        const first = this.swapFirstPick;
        this.swapFirstPick = null;
        this.cb.onSwapPickChange(null);
        this.cb.onSwapAttempt(first, pos);
      } else {
        this.swapFirstPick = pos;
        this.cb.onSwapPickChange(pos);
      }
      return;
    }

    const pos = this.cb.screenToGrid(e.clientX, e.clientY);
    if (!pos) return;

    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure on synthetic events.
    }
    this.cb.onDragStart(pos, this.cb.clientToCanvas(e.clientX, e.clientY));
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    if (!this.cb.isInteractionAllowed()) {
      this.finishDrag();
      return;
    }
    const pos = this.cb.screenToGrid(e.clientX, e.clientY, DRAG_FORGIVING_RADIUS);
    this.cb.onDragMove(pos, this.cb.clientToCanvas(e.clientX, e.clientY));
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.finishDrag();
  };

  private readonly handlePointerCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.finishDrag();
  };

  constructor(canvas: HTMLCanvasElement, callbacks: PointerControllerCallbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
  }

  private finishDrag(): void {
    const id = this.activePointerId;
    this.activePointerId = null;
    if (id !== null) {
      try {
        if (this.canvas.hasPointerCapture(id)) {
          this.canvas.releasePointerCapture(id);
        }
      } catch {
        // Ignore release errors.
      }
    }
    this.cb.onDragEnd();
  }

  /** Clear any active drag or first swap target selection. */
  reset(): void {
    this.activePointerId = null;
    this.swapFirstPick = null;
    this.cb.onSwapPickChange(null);
  }

  /** Remove all pointer listeners from the canvas. */
  destroy(): void {
    this.reset();
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
  }
}
