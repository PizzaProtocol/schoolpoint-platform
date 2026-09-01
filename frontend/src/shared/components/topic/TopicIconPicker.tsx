/**
 * @module TopicIconPicker
 *
 * WAI-ARIA 1.2 compliant single-select listbox for topic icon selection.
 *
 * Architecture:
 * - Pure `<Box role="listbox">` / `<Box role="option">` — no Menu/MenuList
 *   semantic conflicts.
 * - `aria-activedescendant` model: focus stays on the listbox container,
 *   keyboard navigation updates which option ID is pointed to.
 * - Focus management: Escape and selection return focus to the trigger;
 *   backdrop click does NOT force focus return (preserves natural flow).
 */

import { useRef, useState, useCallback, useEffect, useId } from 'react';
import { Box, Popover, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import { TopicIcon } from './topicIconComponents';
import { getAllTopicIconDefinitions } from './topicIconRegistry';
import type { TopicIconKey, TopicIconDefinition } from './topicIconRegistry';
import { useTranslation } from '../../i18n/useTranslation';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface TopicIconPickerProps {
  /** Currently selected icon key, or null for "no icon". */
  readonly value: TopicIconKey | null;
  /** Callback fired when the user selects an icon or clears the selection. */
  readonly onChange: (value: TopicIconKey | null) => void;
  /** Visual size of the trigger and option icons. @default 'medium' */
  readonly size?: 'small' | 'medium' | 'large';
  /** Disables the trigger button and prevents opening. @default false */
  readonly disabled?: boolean;
  /** Shows the "no icon" option at the top of the list. @default true */
  readonly allowClear?: boolean;
  /** CSS class applied to the trigger button. */
  readonly className?: string;
  /** MUI sx prop applied to the trigger button for style overrides. */
  readonly sx?: SxProps<Theme>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ICON_SIZES: Record<'small' | 'medium' | 'large', number> = {
  small: 24,
  medium: 32,
  large: 40,
};

const TRIGGER_SIZES: Record<'small' | 'medium' | 'large', { w: number; h: number }> = {
  small: { w: 36, h: 36 },
  medium: { w: 44, h: 44 },
  large: { w: 52, h: 52 },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Computes the index that should be highlighted when the popup opens.
 * Prefers the currently selected item; falls back to the first item.
 */
function resolveInitialHighlightIndex(
  definitions: readonly TopicIconDefinition[],
  value: TopicIconKey | null,
  allowClear: boolean,
): number {
  if (value != null) {
    const idx = definitions.findIndex((d) => d.key === value);
    if (idx !== -1) return allowClear ? idx + 1 : idx;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const TopicIconPicker = ({
  value,
  onChange,
  size = 'medium',
  disabled = false,
  allowClear = true,
  className,
  sx,
}: TopicIconPickerProps) => {
  const { t } = useTranslation();
  const generatedId = useId();

  // --- Stable IDs ----------------------------------------------------------
  const listboxId = `topic-icon-listbox-${generatedId}`;
  const getOptionId = (key: string) => `${listboxId}-option-${key}`;

  // --- Refs ----------------------------------------------------------------
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // --- State ---------------------------------------------------------------
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  // --- Derived -------------------------------------------------------------
  const open = Boolean(anchorEl);
  const definitions = getAllTopicIconDefinitions();
  const iconSize = ICON_SIZES[size];
  const triggerSize = TRIGGER_SIZES[size];

  /**
   * Flat list of selectable items.
   * `null` represents the "no icon" option (index 0 when allowClear).
   */
  const items = allowClear ? [null, ...definitions] : definitions;

  // --- Open / Close --------------------------------------------------------

  const openPopup = useCallback(() => {
    if (!disabled) setAnchorEl(triggerRef.current);
  }, [disabled]);

  /**
   * Closes the popup.
   * @param returnFocus  `true` for Escape / selection (return to trigger),
   *                     `false` for backdrop click (preserve natural focus).
   */
  const closePopup = useCallback((returnFocus: boolean) => {
    setAnchorEl(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // --- Selection -----------------------------------------------------------

  const handleSelect = useCallback(
    (key: TopicIconKey | null) => {
      onChange(key);
      closePopup(true);
    },
    [onChange, closePopup],
  );

  // --- Highlight navigation ------------------------------------------------

  const moveHighlight = useCallback(
    (delta: 1 | -1) => {
      setHighlightedIndex((prev) => {
        const next = prev + delta;
        if (next < 0) return items.length - 1;
        if (next >= items.length) return 0;
        return next;
      });
    },
    [items.length],
  );

  const moveHighlightTo = useCallback((index: number) => {
    setHighlightedIndex(index);
  }, []);

  // --- Keyboard handling (on the listbox element) --------------------------

  const handleListKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          moveHighlight(1);
          break;

        case 'ArrowUp':
          event.preventDefault();
          moveHighlight(-1);
          break;

        case 'Home':
          event.preventDefault();
          moveHighlightTo(0);
          break;

        case 'End':
          event.preventDefault();
          moveHighlightTo(items.length - 1);
          break;

        case 'Enter':
        case ' ': {
          event.preventDefault();
          const item = items[highlightedIndex];
          if (item === undefined) return;
          handleSelect(item === null ? null : item.key);
          break;
        }

        case 'Escape':
          event.preventDefault();
          event.stopPropagation();
          closePopup(true);
          break;

        default:
          break;
      }
    },
    [moveHighlight, moveHighlightTo, highlightedIndex, items, handleSelect, closePopup],
  );

  // --- Popover close (backdrop click only — Escape is handled in handleListKeyDown) ---

  const handlePopoverClose = useCallback(() => {
    closePopup(false);
  }, [closePopup]);

  // --- Sync highlight index on open ----------------------------------------

  useEffect(() => {
    if (open) {
      setHighlightedIndex(resolveInitialHighlightIndex(definitions, value, allowClear));
    }
  }, [open, definitions, value, allowClear]);

  // --- Move DOM focus into the listbox when it opens -----------------------

  useEffect(() => {
    if (open) listRef.current?.focus();
  }, [open]);

  // --- Scroll the highlighted option into view -----------------------------

  const activeDescendantId =
    open && highlightedIndex >= 0 && highlightedIndex < items.length
      ? getOptionId(items[highlightedIndex]?.key ?? 'none')
      : undefined;

  useEffect(() => {
    if (!open || !activeDescendantId) return;
    document.getElementById(activeDescendantId)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeDescendantId]);

  // --- Render --------------------------------------------------------------

  return (
    <>
      {/* ===== Trigger Button ===== */}
      <Box
        ref={triggerRef}
        component="button"
        type="button"
        onClick={openPopup}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={t('topic.icon.picker.label', { defaultValue: 'Выбрать иконку темы' })}
        className={className}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: triggerSize.w,
          height: triggerSize.h,
          minWidth: triggerSize.w,
          minHeight: triggerSize.h,
          p: 0,
          borderRadius: 1.5,
          border: '1px solid',
          borderColor: disabled ? 'divider' : 'grey.400',
          backgroundColor: disabled ? 'grey.100' : 'transparent',
          cursor: disabled ? 'not-allowed' : 'pointer',
          transition: 'border-color 0.2s, box-shadow 0.2s',
          '&:hover:not(:disabled)': {
            borderColor: 'primary.main',
            boxShadow: (theme: Theme) => `0 0 0 2px ${theme.palette.primary.light}40`,
          },
          '&:focus-visible': {
            outline: 'none',
            borderColor: 'primary.main',
            boxShadow: (theme: Theme) => `0 0 0 2px ${theme.palette.primary.main}60`,
          },
          ...sx,
        }}
      >
        <TopicIcon
          iconKey={value}
          size={iconSize}
          alt={value ? undefined : t('topic.icon.none', { defaultValue: 'Не выбрано' })}
        />
      </Box>

      {/* ===== Popup ===== */}
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handlePopoverClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 3,
              maxHeight: 320,
              minWidth: 180,
              overflow: 'auto',
            },
          },
        }}
      >
        {/* ===== Listbox ===== */}
        <Box
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={t('topic.icon.picker.list', { defaultValue: 'Иконки тем' })}
          aria-activedescendant={activeDescendantId}
          tabIndex={0}
          onKeyDown={handleListKeyDown}
          sx={{ py: 0.5, outline: 'none' }}
        >
          {/* "No icon" option */}
          {allowClear && (
            <ListboxOption
              id={getOptionId('none')}
              isSelected={value === null}
              isHighlighted={highlightedIndex === 0}
              onSelect={() => handleSelect(null)}
              onMouseEnter={() => moveHighlightTo(0)}
              iconSize={iconSize}
              iconKey={null}
              label={t('topic.icon.none', { defaultValue: 'Без иконки' })}
            />
          )}

          {/* Icon options */}
          {definitions.map((def, idx) => {
            const flatIndex = allowClear ? idx + 1 : idx;
            return (
              <ListboxOption
                key={def.key}
                id={getOptionId(def.key)}
                isSelected={value === def.key}
                isHighlighted={highlightedIndex === flatIndex}
                onSelect={() => handleSelect(def.key)}
                onMouseEnter={() => moveHighlightTo(flatIndex)}
                iconSize={iconSize}
                iconKey={def.key}
                label={t(def.labelKey, { defaultValue: def.fallbackLabel })}
              />
            );
          })}
        </Box>
      </Popover>
    </>
  );
};

// ---------------------------------------------------------------------------
// ListboxOption — a single `role="option"` element
// ---------------------------------------------------------------------------

interface ListboxOptionProps {
  id: string;
  isSelected: boolean;
  isHighlighted: boolean;
  onSelect: () => void;
  onMouseEnter: () => void;
  iconSize: number;
  iconKey: TopicIconKey | null;
  label: string;
}

const ListboxOption = ({
  id,
  isSelected,
  isHighlighted,
  onSelect,
  onMouseEnter,
  iconSize,
  iconKey,
  label,
}: ListboxOptionProps) => (
  <Box
    id={id}
    role="option"
    aria-selected={isSelected}
    onClick={onSelect}
    onMouseEnter={onMouseEnter}
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.5,
      px: 1.5,
      py: 1,
      mx: 0.5,
      borderRadius: 1,
      cursor: 'pointer',
      userSelect: 'none',
      backgroundColor: isHighlighted ? 'action.hover' : 'transparent',
      transition: 'background-color 0.1s',
      '&:hover': {
        backgroundColor: 'action.hover',
      },
    }}
  >
    <TopicIcon iconKey={iconKey} size={iconSize} />
    <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
      {label}
    </Typography>
  </Box>
);
