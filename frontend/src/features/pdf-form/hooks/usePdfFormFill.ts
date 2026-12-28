import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { PdfExerciseField } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import { normalizeTrueFalse } from '../model/trueFalse';
import { sortFieldsForTabNavigation } from '../utils/tabNavigation';

export interface UsePdfFormFillProps {
  fields: PdfExerciseField[];
  initialValues?: FillValuesMap;
  onValuesChange?: (values: FillValuesMap) => void;
}

function extractInitialValues(
  fields: PdfExerciseField[],
  overrides?: FillValuesMap
): FillValuesMap {
  const result: FillValuesMap = {};
  for (const f of fields) {
    if (overrides && overrides[f.id] !== undefined) {
      result[f.id] = overrides[f.id];
    } else if (f.type === 'CHECKBOX') {
      result[f.id] = f.value === true || f.value === 'true';
    } else if (f.type === 'TRUE_FALSE') {
      result[f.id] = normalizeTrueFalse(f.value) ?? '';
    } else {
      result[f.id] = typeof f.value === 'string' ? f.value : '';
    }
  }
  return result;
}

export function usePdfFormFill({
  fields,
  initialValues,
  onValuesChange,
}: UsePdfFormFillProps) {
  const [values, setValues] = useState<FillValuesMap>(() =>
    extractInitialValues(fields, initialValues)
  );
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const pendingReconcileRef = useRef<Record<string, string> | null>(null);

  const fieldCompositionKey = useMemo(
    () => fields.map((f) => f.id).join('|'),
    [fields]
  );

  // Reset values when field IDs composition changes (not on value edits)
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    if (pendingReconcileRef.current) {
      // This composition change is only an id reconciliation; values were
      // already remapped in reconcileFieldIds and must not reset.
      return;
    }
    setValues(extractInitialValues(fields, initialValues));
    setIsDirty(false);
    setActiveFieldId(null);
  }, [fieldCompositionKey]);
  /* eslint-enable react-hooks/exhaustive-deps */

  // Sync values when canonical field values change externally (e.g., after Save → reload)
  // without resetting activeFieldId/isDirty unnecessarily. Fixes bug where preview stays empty
  // after backend persists value="Иван" but fill.values still "".
  useEffect(() => {
    if (pendingReconcileRef.current) {
      pendingReconcileRef.current = null;
      return;
    }
    setValues((prev) => {
      const nextValues = extractInitialValues(fields, initialValues);
      let differs = false;
      for (const f of fields) {
        if (nextValues[f.id] !== prev[f.id]) {
          differs = true;
          break;
        }
      }
      if (!differs && Object.keys(prev).length !== Object.keys(nextValues).length) differs = true;
      if (!differs) {
        // Check deleted/new keys
        for (const k of Object.keys(prev)) if (!(k in nextValues)) { differs = true; break; }
      }
      return differs ? nextValues : prev;
    });
  }, [fields, initialValues]);

  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (isDirty) {
      onValuesChange?.(values);
    }
  }, [values, isDirty, onValuesChange]);

  const orderedFieldIds = useMemo(() => {
    const sorted = sortFieldsForTabNavigation(fields);
    return sorted.filter((f) => !f.readOnly).map((f) => f.id);
  }, [fields]);

  const setFieldValue = useCallback((fieldId: string, val: FieldValue) => {
    setValues((prev) => {
      if (prev[fieldId] === val) return prev;
      return { ...prev, [fieldId]: val };
    });
    setIsDirty(true);
  }, []);

  const registerFieldRef = useRef<Record<string, HTMLElement | null>>({});

  const reconcileFieldIds = useCallback((map: Record<string, string>) => {
    const keys = Object.keys(map);
    if (keys.length === 0) return;
    pendingReconcileRef.current = { ...(pendingReconcileRef.current ?? {}), ...map };
    setValues((prev) => {
      let changed = false;
      const next: FillValuesMap = {};
      for (const [key, value] of Object.entries(prev)) {
        const mapped = map[key] ?? key;
        if (mapped !== key) changed = true;
        next[mapped] = value;
      }
      return changed ? next : prev;
    });
    setActiveFieldId((prev) => (prev != null ? (map[prev] ?? prev) : prev));
    const currentRefs = registerFieldRef.current;
    const nextRefs: Record<string, HTMLElement | null> = {};
    for (const [key, el] of Object.entries(currentRefs)) {
      nextRefs[map[key] ?? key] = el;
    }
    registerFieldRef.current = nextRefs;
  }, []);

  const setFieldRef = useCallback((fieldId: string, el: HTMLElement | null) => {
    registerFieldRef.current[fieldId] = el;
  }, []);

  const focusField = useCallback((fieldId: string) => {
    const el = registerFieldRef.current[fieldId];
    if (el) {
      el.focus({ preventScroll: true });
      setActiveFieldId(fieldId);
    }
  }, []);

  const getNextFieldId = useCallback(
    (currentId: string, direction: 'forward' | 'backward'): string | null => {
      if (orderedFieldIds.length === 0) return null;
      const idx = orderedFieldIds.indexOf(currentId);
      if (idx === -1) return orderedFieldIds[0];

      if (direction === 'forward') {
        return orderedFieldIds[(idx + 1) % orderedFieldIds.length];
      }
      return orderedFieldIds[(idx - 1 + orderedFieldIds.length) % orderedFieldIds.length];
    },
    [orderedFieldIds]
  );

  const handleTabKey = useCallback(
    (currentId: string, shiftKey: boolean) => {
      const nextId = getNextFieldId(currentId, shiftKey ? 'backward' : 'forward');
      if (nextId) {
        focusField(nextId);
      }
    },
    [getNextFieldId, focusField]
  );

  return {
    values,
    activeFieldId,
    isDirty,
    orderedFieldIds,
    setFieldValue,
    setActiveFieldId,
    setFieldRef,
    focusField,
    getNextFieldId,
    handleTabKey,
    reconcileFieldIds,
  };
}
