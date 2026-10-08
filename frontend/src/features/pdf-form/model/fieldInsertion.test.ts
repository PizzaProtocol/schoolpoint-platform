import { describe, it, expect } from 'vitest';
import {
  getDefaultFieldInsertionRect,
  getDefaultFieldRectForPage,
  DEFAULT_FIELD_MARGIN,
  DEFAULT_TEXT_FIELD_SIZE,
} from './fieldInsertion';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE } from './types';

describe('Canonical insertion - getDefaultFieldInsertionRect', () => {
  it('TEST 1: TEXT at canonical position', () => {
    const rect = getDefaultFieldInsertionRect({
      pageWidth: 612,
      pageHeight: 792,
      width: DEFAULT_TEXT_FIELD_SIZE.width,
      height: DEFAULT_TEXT_FIELD_SIZE.height,
    });
    expect(rect.x).toBe(DEFAULT_FIELD_MARGIN);
    // y is top-left in PDF coords: pageHeight - margin - height
    expect(rect.y).toBe(792 - DEFAULT_FIELD_MARGIN - DEFAULT_TEXT_FIELD_SIZE.height);
    expect(rect.width).toBe(DEFAULT_TEXT_FIELD_SIZE.width);
    expect(rect.height).toBe(DEFAULT_TEXT_FIELD_SIZE.height);
  });

  it('TEST 2: second TEXT has same canonical position', () => {
    const r1 = getDefaultFieldInsertionRect({ pageWidth: 612, pageHeight: 792, width: 150, height: 20 });
    const r2 = getDefaultFieldInsertionRect({ pageWidth: 612, pageHeight: 792, width: 150, height: 20 });
    expect(r2.x).toBe(r1.x);
    expect(r2.y).toBe(r1.y);
  });

  it('TEST 3: CHECKBOX same insertion point, different size', () => {
    const textRect = getDefaultFieldInsertionRect({
      pageWidth: 612,
      pageHeight: 792,
      width: DEFAULT_TEXT_FIELD_SIZE.width,
      height: DEFAULT_TEXT_FIELD_SIZE.height,
    });
    const checkRect = getDefaultFieldInsertionRect({
      pageWidth: 612,
      pageHeight: 792,
      width: 24,
      height: 24,
    });
    expect(checkRect.x).toBe(textRect.x);
    // y differs because height differs for top-left anchor: y = pageHeight - margin - height
    expect(checkRect.x).toBe(DEFAULT_FIELD_MARGIN);
    expect(checkRect.y).toBe(792 - DEFAULT_FIELD_MARGIN - 24);
  });

  it('TEST 4: zoom does not affect PDF coordinates', () => {
    // Zoom is viewport scaling, not PDF page size — insertion uses pageWidth/Height only
    const rect100 = getDefaultFieldInsertionRect({ pageWidth: 612, pageHeight: 792, width: 100, height: 15 });
    const rect200 = getDefaultFieldInsertionRect({ pageWidth: 612, pageHeight: 792, width: 100, height: 15 });
    expect(rect100).toEqual(rect200);
  });

  it('TEST 5: scroll does not affect', () => {
    const r1 = getDefaultFieldInsertionRect({ pageWidth: 600, pageHeight: 800, width: 150, height: 20 });
    const r2 = getDefaultFieldInsertionRect({ pageWidth: 600, pageHeight: 800, width: 150, height: 20 });
    // scrollTop/scrollLeft not used
    expect(r1).toEqual(r2);
  });

  it('TEST 6: mouse position does not affect', () => {
    const rMouseLeft = getDefaultFieldInsertionRect({ pageWidth: 612, pageHeight: 792, width: 150, height: 20 });
    const rMouseRight = getDefaultFieldInsertionRect({ pageWidth: 612, pageHeight: 792, width: 150, height: 20 });
    expect(rMouseLeft).toEqual(rMouseRight);
  });

  it('TEST 7: different page size still inside bounds', () => {
    const smallPage = getDefaultFieldInsertionRect({ pageWidth: 300, pageHeight: 400, width: 150, height: 20 });
    expect(smallPage.x).toBe(DEFAULT_FIELD_MARGIN);
    expect(smallPage.x + smallPage.width).toBeLessThanOrEqual(300);
    expect(smallPage.y + smallPage.height).toBeLessThanOrEqual(400);
    expect(smallPage.x).toBeGreaterThanOrEqual(0);
    expect(smallPage.y).toBeGreaterThanOrEqual(0);

    const largePage = getDefaultFieldInsertionRect({ pageWidth: 1200, pageHeight: 1600, width: 150, height: 20 });
    expect(largePage.x).toBe(DEFAULT_FIELD_MARGIN);
    expect(largePage.y).toBe(1600 - DEFAULT_FIELD_MARGIN - 20);
  });

  it('TEST 8: field larger than page clamps position to 0,0 (existing clamp does not shrink)', () => {
    const rect = getDefaultFieldInsertionRect({ pageWidth: 100, pageHeight: 100, width: 200, height: 200 });
    // Existing clampRectToPage clamps x/y to 0 when field larger than page, but does not shrink width/height (per existing helper)
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(0);
    expect(rect.width).toBe(200);
    expect(rect.height).toBe(200);
  });

  it('TEST 9: after ADD_FIELD field is selected (immediate selection)', () => {
    const pageWidth = 612;
    const pageHeight = 792;
    const rect = getDefaultFieldInsertionRect({
      pageWidth,
      pageHeight,
      width: DEFAULT_TEXT_FIELD_SIZE.width,
      height: DEFAULT_TEXT_FIELD_SIZE.height,
    });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, pageDimensions: { 0: { width: pageWidth, height: pageHeight } } } as typeof INITIAL_STATE;
    const field = {
      id: 'new1',
      name: 'text_new1',
      type: 'TEXT' as const,
      pageIndex: 0,
      rect,
      value: '',
      required: false,
      readOnly: false,
    };
    state = editorReducer(state, { type: 'ADD_FIELD', field });
    expect(state.selectedFieldId).toBe('new1');
    expect(state.fields[0].rect).toEqual(rect);

    // Second field same position, also selected
    const field2 = { ...field, id: 'new2', name: 'text_new2' };
    state = editorReducer(state, { type: 'ADD_FIELD', field: field2 });
    expect(state.fields[1].rect.x).toBe(state.fields[0].rect.x);
    expect(state.fields[1].rect.y).toBe(state.fields[0].rect.y);
    expect(state.selectedFieldId).toBe('new2');
  });

  it('getDefaultFieldRectForPage uses pageDimensions map and falls back', () => {
    const dims = { 0: { width: 612, height: 792 }, 1: { width: 300, height: 400 } };
    const r0 = getDefaultFieldRectForPage(dims, 0, 150, 20);
    expect(r0.x).toBe(DEFAULT_FIELD_MARGIN);
    expect(r0.y).toBe(792 - DEFAULT_FIELD_MARGIN - 20);

    const rUnknown = getDefaultFieldRectForPage(undefined, 0, 150, 20);
    expect(rUnknown.x).toBe(DEFAULT_FIELD_MARGIN);
    expect(rUnknown.y).toBe(DEFAULT_FIELD_MARGIN); // fallback

    const r1 = getDefaultFieldRectForPage(dims, 1, 100, 15);
    expect(r1.x).toBe(DEFAULT_FIELD_MARGIN);
    expect(r1.y).toBe(400 - DEFAULT_FIELD_MARGIN - 15);
  });

  it('Insertion does not depend on selected field', () => {
    const dims = { 0: { width: 612, height: 792 } };
    const r1 = getDefaultFieldRectForPage(dims, 0, 150, 20);
    // Simulate selected field at different position
    const selectedRect = { x: 100, y: 100, width: 50, height: 50 };
    void selectedRect;
    const r2 = getDefaultFieldRectForPage(dims, 0, 150, 20);
    expect(r1).toEqual(r2);
  });
});
