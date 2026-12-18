/**
 * Sticky note block geometry and color constants.
 * 
 * These constants define the default properties for STICKY_NOTE blocks.
 * They are referenced by the createStickyNoteBlock factory function.
 */

import type { StickyNoteColor } from './types';

/**
 * DIVIDER geometry shared by the renderer and the layout engine.
 * The divider is a real flow block: its footprint is the 1px line plus the
 * 24px top/bottom margins painted by `DividerBlockRenderer` = 49px total.
 */
export const DIVIDER_LINE_HEIGHT = 1;
export const DIVIDER_VERTICAL_MARGIN = 24;
export const DIVIDER_BLOCK_HEIGHT =
  DIVIDER_LINE_HEIGHT + DIVIDER_VERTICAL_MARGIN * 2;
export const DIVIDER_BLOCK_WIDTH = 600;

export const STICKY_NOTE_INITIAL_POSITION = { x: 250, y: 140 };
export const STICKY_NOTE_INITIAL_WIDTH = 220;
export const STICKY_NOTE_INITIAL_HEIGHT = 220;
export const STICKY_NOTE_MIN_SIZE = 100;
export const STICKY_NOTE_MAX_SIZE = 1000;
export const STICKY_NOTE_MIN_FONT_SIZE = 10;
export const STICKY_NOTE_MAX_FONT_SIZE = 128;
export const STICKY_NOTE_MAX_TEXT_LENGTH = 5000;

/**
 * Sticky note color palette - semantic colors with hex values and labels.
 * Used for color selection and display in the UI.
 */
export const STICKY_NOTE_COLORS: Record<StickyNoteColor, { hex: string; label: string }> = {
  SUNSHINE: { hex: '#FFE58A', label: 'Жёлтый' },
  LAVENDER: { hex: '#DCCEFF', label: 'Лавандовый' },
  SKY: { hex: '#BFE6FF', label: 'Голубой' },
  MINT: { hex: '#BCEEDC', label: 'Мятный' },
  ROSE: { hex: '#FFD1DF', label: 'Розовый' },
  CLOUD: { hex: '#E5E7EB', label: 'Серый' },
};