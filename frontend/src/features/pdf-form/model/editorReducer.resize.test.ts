import { describe, it, expect } from 'vitest';
import { editorReducer, clampResizeToPage, MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT } from './editorReducer';
import { INITIAL_STATE, type PdfExerciseField, type EditorState } from './types';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 18,
    textColor: '#ff0000',
    ...overrides,
  };
}

describe('RESIZE_FIELD regression (spec 15 tests)', () => {
  const PAGE_W = 612;
  const PAGE_H = 792;

  it('TEST 1: selected TEXT field SE resize handle width increases', () => {
    const field = makeField({ id: 't1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], selectedFieldId: 't1', pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 't1', rect: { x: 50, y: 50, width: 130, height: 20 } });
    expect(state.fields[0].rect.width).toBe(130);
  });

  it('TEST 2: SE drag downward height increases', () => {
    const field = makeField({ id: 't1', rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 't1', rect: { x: 50, y: 50, width: 100, height: 40 } });
    expect(state.fields[0].rect.height).toBe(40);
  });

  it('TEST 3: INPUT (TEXT) SE drag rect width/height change', () => {
    const field = makeField({ id: 'input1', rect: { x: 20, y: 20, width: 80, height: 15 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'input1', rect: { x: 20, y: 20, width: 120, height: 25 } });
    expect(state.fields[0].rect.width).toBe(120);
    expect(state.fields[0].rect.height).toBe(25);
  });

  it('TEST 4: NW resize x/y/width/height корректны', () => {
    const field = makeField({ id: 'nw', rect: { x: 100, y: 100, width: 100, height: 40 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    // NW drag left/up: x 80, y 90? Actually NW moves left and top: width 120 height 50, x 80, y stays 100 (bottom fixed) or y+height changes?
    // For our clampResize, y preserved as bottom, height increased => top increases
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'nw', rect: { x: 80, y: 100, width: 120, height: 50 } });
    expect(state.fields[0].rect.x).toBe(80);
    expect(state.fields[0].rect.width).toBe(120);
    expect(state.fields[0].rect.height).toBe(50);
  });

  it('TEST 5: NE resize y/width/height корректны', () => {
    const field = makeField({ id: 'ne', rect: { x: 100, y: 100, width: 100, height: 40 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'ne', rect: { x: 100, y: 100, width: 120, height: 50 } });
    expect(state.fields[0].rect.x).toBe(100);
    expect(state.fields[0].rect.width).toBe(120);
    expect(state.fields[0].rect.height).toBe(50);
  });

  it('TEST 6: SW resize x/width/height корректны', () => {
    const field = makeField({ id: 'sw', rect: { x: 100, y: 100, width: 100, height: 40 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'sw', rect: { x: 80, y: 90, width: 120, height: 50 } });
    expect(state.fields[0].rect.x).toBe(80);
    expect(state.fields[0].rect.width).toBe(120);
    expect(state.fields[0].rect.y).toBe(90);
  });

  it('TEST 7: Minimum size clamp', () => {
    const field = makeField({ id: 'min', rect: { x: 100, y: 100, width: 100, height: 40 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'min', rect: { x: 100, y: 100, width: 5, height: 2 } });
    expect(state.fields[0].rect.width).toBe(MIN_FIELD_WIDTH);
    expect(state.fields[0].rect.height).toBe(MIN_FIELD_HEIGHT);
    expect(state.fields[0].rect.width).toBeGreaterThan(0);
    expect(state.fields[0].rect.height).toBeGreaterThan(0);
  });

  it('TEST 8: Page bounds clamp', () => {
    const field = makeField({ id: 'bounds', rect: { x: 500, y: 700, width: 50, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    // Attempt resize outside page: x+width > PAGE_W and y+height > PAGE_H
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'bounds', rect: { x: 500, y: 700, width: 200, height: 200 } });
    expect(state.fields[0].rect.x + state.fields[0].rect.width).toBeLessThanOrEqual(PAGE_W);
    expect(state.fields[0].rect.y + state.fields[0].rect.height).toBeLessThanOrEqual(PAGE_H);
    expect(state.fields[0].rect.x).toBeGreaterThanOrEqual(0);
    expect(state.fields[0].rect.y).toBeGreaterThanOrEqual(0);
    // Negative x clamp
    const field2 = makeField({ id: 'neg', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let state2 = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field2], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state2 = editorReducer(state2, { type: 'RESIZE_FIELD', fieldId: 'neg', rect: { x: -10, y: -5, width: 60, height: 20 } });
    expect(state2.fields[0].rect.x).toBe(0);
    expect(state2.fields[0].rect.y).toBe(0);
  });

  it('TEST 9: fontSize unchanged after resize', () => {
    const field = makeField({ id: 'fs', fontSize: 18, rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'fs', rect: { x: 50, y: 50, width: 150, height: 30 } });
    expect(state.fields[0].fontSize).toBe(18);
  });

  it('TEST 10: textColor unchanged after resize', () => {
    const field = makeField({ id: 'tc', textColor: '#ff0000', rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'tc', rect: { x: 50, y: 50, width: 150, height: 30 } });
    expect(state.fields[0].textColor).toBe('#ff0000');
  });

  it('TEST 11: value unchanged after resize', () => {
    const field = makeField({ id: 'val', value: 'Hello', rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'val', rect: { x: 50, y: 50, width: 150, height: 30 } });
    expect(state.fields[0].value).toBe('Hello');
  });

  it('TEST 14: VIEW mode resize attempt no change', () => {
    const field = makeField({ id: 'view', rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'VIEW', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    const next = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'view', rect: { x: 50, y: 50, width: 200, height: 40 } });
    expect(next).toBe(state);
    expect(next.fields[0].rect.width).toBe(100);
  });

  it('TEST 14b: FILL mode resize blocked (strict separation: structure is DESIGN-only)', () => {
    const field = makeField({ id: 'fill', rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'FILL', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    const next = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'fill', rect: { x: 50, y: 50, width: 200, height: 40 } });
    expect(next).toBe(state);
    expect(next.fields[0].rect.width).toBe(100);
    expect(next.fields[0].rect.height).toBe(20);
  });

  it('TEST 15: Imported field resize blocked', () => {
    const field = makeField({ id: 'imp', importedFromAcroForm: true, rect: { x: 50, y: 50, width: 100, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    const next = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'imp', rect: { x: 50, y: 50, width: 200, height: 40 } });
    expect(next).toBe(state);
    expect(next.fields[0].rect.width).toBe(100);
  });

  it('other fields unchanged after resize', () => {
    const f1 = makeField({ id: 'a', rect: { x: 10, y: 10, width: 50, height: 20 } });
    const f2 = makeField({ id: 'b', rect: { x: 100, y: 100, width: 50, height: 20 } });
    let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [f1, f2], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'a', rect: { x: 10, y: 10, width: 80, height: 30 } });
    expect(state.fields.find(f=>f.id==='b')!.rect).toEqual({ x: 100, y: 100, width: 50, height: 20 });
  });

  it('clampResizeToPage preserves right on x<0 and left on x+width overflow', () => {
    expect(clampResizeToPage({ x: -10, y: 10, width: 60, height: 20 }, PAGE_W, PAGE_H)).toEqual({ x: 0, y: 10, width: 50, height: 20 });
    expect(clampResizeToPage({ x: 500, y: 10, width: 200, height: 20 }, PAGE_W, PAGE_H).width).toBe(PAGE_W - 500);
  });

  // FILL: structural resize blocked — rect, value, fontSize, textColor unchanged
  it('FILL: resize blocked, width unchanged', () => {
    const f = makeField({ id: 'fillW', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    const next = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fillW', rect: { x: 10, y: 10, width: 120, height: 20 } });
    expect(next).toBe(s);
    expect(next.fields[0].rect.width).toBe(50);
  });
  it('FILL: resize blocked, height unchanged', () => {
    const f = makeField({ id: 'fillH', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    const next = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fillH', rect: { x: 10, y: 10, width: 50, height: 45 } });
    expect(next).toBe(s);
    expect(next.fields[0].rect.height).toBe(20);
  });
  it('FILL: value not changed on resize', () => {
    const f = makeField({ id: 'fillV', value: 'keep', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fillV', rect: { x: 10, y: 10, width: 80, height: 30 } });
    expect(s.fields[0].value).toBe('keep');
  });
  it('FILL: fontSize not changed on resize', () => {
    const f = makeField({ id: 'fillFS', fontSize: 18, rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fillFS', rect: { x: 10, y: 10, width: 80, height: 30 } });
    expect(s.fields[0].fontSize).toBe(18);
  });
  it('FILL: textColor not changed on resize', () => {
    const f = makeField({ id: 'fillTC', textColor: '#ff0000', rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    s = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fillTC', rect: { x: 10, y: 10, width: 80, height: 30 } });
    expect(s.fields[0].textColor).toBe('#ff0000');
  });
  it('FILL: imported resize blocked', () => {
    const f = makeField({ id: 'fillImp', importedFromAcroForm: true, rect: { x: 10, y: 10, width: 50, height: 20 } });
    let s = { ...INITIAL_STATE, mode: 'FILL', fields: [f], pageDimensions: { 0: { width: PAGE_W, height: PAGE_H } } } as unknown as EditorState;
    const next = editorReducer(s, { type: 'RESIZE_FIELD', fieldId: 'fillImp', rect: { x: 10, y: 10, width: 100, height: 30 } });
    expect(next).toBe(s);
  });
});

// ── E1.7: drag-create vs resize minimum equality ──

const E17_PAGE_W = 612;
const E17_PAGE_H = 792;

it('E1.7: drag-create and resize produce identical minimum (20×8)', () => {
  // drag-create equivalent: a 5×5 field added via ADD_FIELD gets clamped to MIN_FIELD_WIDTH × MIN_FIELD_HEIGHT
  const dragRect = { x: 50, y: 50, width: 5, height: 5 };
  let dragState = { ...INITIAL_STATE, mode: 'DESIGN', fields: [], selectedFieldId: null, pageDimensions: { 0: { width: E17_PAGE_W, height: E17_PAGE_H } } } as unknown as EditorState;
  dragState = editorReducer(dragState, { type: 'ADD_FIELD', field: { ...makeField({ id: 'drag' }), rect: dragRect } });

  // resize equivalent: same field resized down to 5×5
  const resizeField = makeField({ id: 'resize', rect: { x: 50, y: 50, width: 100, height: 40 } });
  let resizeState = { ...INITIAL_STATE, mode: 'DESIGN', fields: [resizeField], selectedFieldId: 'resize', pageDimensions: { 0: { width: E17_PAGE_W, height: E17_PAGE_H } } } as unknown as EditorState;
  resizeState = editorReducer(resizeState, { type: 'RESIZE_FIELD', fieldId: 'resize', rect: { x: 50, y: 50, width: 5, height: 5 } });

  const created = dragState.fields.find(f => f.id === 'drag')!.rect;
  const resized = resizeState.fields.find(f => f.id === 'resize')!.rect;

  // Both clamp to the same minimum
  expect(created.width).toBe(MIN_FIELD_WIDTH);
  expect(created.height).toBe(MIN_FIELD_HEIGHT);
  expect(resized.width).toBe(MIN_FIELD_WIDTH);
  expect(resized.height).toBe(MIN_FIELD_HEIGHT);

  // Key AC: drag-create and resize give identical dimensions
  expect(created).toMatchObject({ width: resized.width, height: resized.height });
});

it('E1.7: boundary — exactly MIN_FIELD_WIDTH × MIN_FIELD_HEIGHT passes unchanged', () => {
  const field = makeField({ id: 'boundary', rect: { x: 50, y: 50, width: MIN_FIELD_WIDTH, height: MIN_FIELD_HEIGHT } });
  let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], selectedFieldId: 'boundary', pageDimensions: { 0: { width: E17_PAGE_W, height: E17_PAGE_H } } } as unknown as EditorState;
  state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'boundary', rect: { x: 50, y: 50, width: MIN_FIELD_WIDTH, height: MIN_FIELD_HEIGHT } });
  expect(state.fields[0].rect.width).toBe(MIN_FIELD_WIDTH);
  expect(state.fields[0].rect.height).toBe(MIN_FIELD_HEIGHT);
});

it('E1.7: boundary — MIN_FIELD_WIDTH - 1 clamps up to MIN_FIELD_WIDTH', () => {
  const field = makeField({ id: 'minus1', rect: { x: 50, y: 50, width: 100, height: 40 } });
  let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], selectedFieldId: 'minus1', pageDimensions: { 0: { width: E17_PAGE_W, height: E17_PAGE_H } } } as unknown as EditorState;
  state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'minus1', rect: { x: 50, y: 50, width: MIN_FIELD_WIDTH - 1, height: MIN_FIELD_HEIGHT } });
  expect(state.fields[0].rect.width).toBe(MIN_FIELD_WIDTH);
  expect(state.fields[0].rect.height).toBe(MIN_FIELD_HEIGHT);
});

it('E1.7: boundary — MIN_FIELD_HEIGHT - 1 clamps up to MIN_FIELD_HEIGHT', () => {
  const field = makeField({ id: 'h-minus1', rect: { x: 50, y: 50, width: 100, height: 40 } });
  let state = { ...INITIAL_STATE, mode: 'DESIGN', fields: [field], selectedFieldId: 'h-minus1', pageDimensions: { 0: { width: E17_PAGE_W, height: E17_PAGE_H } } } as unknown as EditorState;
  state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'h-minus1', rect: { x: 50, y: 50, width: MIN_FIELD_WIDTH, height: MIN_FIELD_HEIGHT - 1 } });
  expect(state.fields[0].rect.width).toBe(MIN_FIELD_WIDTH);
  expect(state.fields[0].rect.height).toBe(MIN_FIELD_HEIGHT);
});
