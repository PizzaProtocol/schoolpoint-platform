import React, { useState } from 'react';
import { Menu, MenuItem, Typography } from '@mui/material';
import { TRUE_FALSE_COLORS, type TrueFalseValue } from '../model/trueFalse';

export const TRUE_FALSE_OPTIONS: ReadonlyArray<{ value: TrueFalseValue; label: string }> = [
  { value: '', label: '—' },
  { value: 'T', label: 'T' },
  { value: 'F', label: 'F' },
];

export interface TrueFalseSelectorProps {
  /** Current tri-state value. */
  value: TrueFalseValue;
  onChange: (value: TrueFalseValue) => void;
  disabled?: boolean;
  /** Accessible name, e.g. `${field.name}: …` (mirrors the old <select>). */
  ariaLabel: string;
  /** Letter size in px (callers fit it to the field frame). */
  fontSize?: number;
  /** Focus-ring state driven by the parent fill engine. */
  active?: boolean;
  /** QOL hooks the old native control exposed to parents. */
  onFocus?: () => void;
  onTriggerKeyDown?: (e: React.KeyboardEvent) => void;
  onTriggerPointerDown?: (e: React.PointerEvent) => void;
  /** Extra props spread onto the trigger (positioning, data-attrs, key). */
  triggerProps?: React.HTMLAttributes<HTMLElement> & {
    ref?: React.Ref<HTMLElement>;
    [key: `data-${string}`]: string | boolean | undefined;
  };
}

/**
 * Custom TRUE_FALSE dropdown (replaces the native `<select>`, whose OS popup
 * cannot be styled): a compact trigger button + an app-styled MUI menu.
 *
 * Menu visuals (single source of truth for all fill surfaces):
 * floating paper (radius 12, soft shadow, dark blur, thin border), centered
 * options with padding, 0.2s hover transitions, accent-highlighted selection.
 * Keyboard (arrows/Enter/Escape), single tab stop and focus-registration
 * behave like the control it replaces.
 */
export const TrueFalseSelector = React.forwardRef<HTMLElement, TrueFalseSelectorProps>(function TrueFalseSelector(
  {
    value,
    onChange,
    disabled = false,
    ariaLabel,
    fontSize = 12,
    active = false,
    onFocus,
    onTriggerKeyDown,
    onTriggerPointerDown,
    triggerProps,
  }: TrueFalseSelectorProps,
  ref,
): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = anchorEl != null;

  const { ref: triggerRef, ...restTriggerProps } = triggerProps ?? {};

  const setRefs = (el: HTMLElement | null): void => {
    if (typeof ref === 'function') ref(el);
    else if (ref != null) (ref as React.MutableRefObject<HTMLElement | null>).current = el;
    if (typeof triggerRef === 'function') triggerRef(el);
    else if (triggerRef != null) (triggerRef as React.MutableRefObject<HTMLElement | null>).current = el;
  };

  const displayColor = value === '' ? '#666' : TRUE_FALSE_COLORS[value];

  return (
    <>
      <button
        {...restTriggerProps}
        ref={setRefs}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={(e) => {
          if (disabled) return;
          setAnchorEl(e.currentTarget);
        }}
        onFocus={onFocus}
        onKeyDown={onTriggerKeyDown}
        onPointerDown={onTriggerPointerDown}
        style={{
          margin: 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          lineHeight: 1,
          fontFamily: 'Helvetica, Arial, sans-serif',
          fontSize,
          color: displayColor,
          background: 'rgba(255,255,255,0.9)',
          border: '1px solid #222',
          borderRadius: 8,
          padding: '0 2px',
          cursor: disabled ? 'default' : 'pointer',
          outline: active ? '2px solid rgba(0, 102, 204, 0.5)' : 'none',
          outlineOffset: 1,
          opacity: disabled ? 0.7 : 1,
          boxSizing: 'border-box',
          ...((restTriggerProps as { style?: React.CSSProperties }).style ?? {}),
        }}
      >
        {value === '' ? '—' : value}
      </button>
      <Menu
        anchorEl={anchorEl}
        open={open && !disabled}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
        slotProps={{
          paper: {
            sx: {
              borderRadius: '12px',
              boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
              backgroundColor: 'rgba(28,33,40,0.92)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(255,255,255,0.12)',
              padding: '4px',
              minWidth: 72,
            },
          },
          list: {
            role: 'listbox',
            'aria-label': ariaLabel,
          } as object,
        }}
      >
        {TRUE_FALSE_OPTIONS.map((option) => {
          const selected = option.value === value;
          const optionColor = option.value === '' ? '#94A3B8' : TRUE_FALSE_COLORS[option.value];
          return (
            <MenuItem
              key={option.value || 'empty'}
              role="option"
              aria-selected={selected}
              aria-label={option.value === '' ? 'Без ответа' : option.value}
              selected={selected}
              onClick={() => {
                onChange(option.value);
                setAnchorEl(null);
              }}
              sx={{
                justifyContent: 'center',
                textAlign: 'center',
                padding: '6px 12px',
                borderRadius: '8px',
                fontWeight: selected ? 800 : 500,
                fontSize: '0.9rem',
                fontFamily: 'Helvetica, Arial, sans-serif',
                color: selected ? '#4ADE80' : optionColor,
                backgroundColor: selected ? 'rgba(74, 222, 128, 0.12)' : 'transparent',
                transition: 'all 0.2s ease',
                '&:hover': {
                  backgroundColor: selected ? 'rgba(74, 222, 128, 0.18)' : 'rgba(255,255,255,0.08)',
                },
                '&.Mui-selected': {
                  backgroundColor: 'rgba(74, 222, 128, 0.12)',
                  '&:hover': { backgroundColor: 'rgba(74, 222, 128, 0.18)' },
                },
              }}
            >
              <Typography component="span" sx={{ font: 'inherit', color: 'inherit' }}>
                {option.label}
              </Typography>
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
});
