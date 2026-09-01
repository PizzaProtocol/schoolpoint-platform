/**
 * @module topicIconComponents
 *
 * UI Adapter Layer — bridges the pure domain registry to MUI components.
 *
 * This module is the ONLY place that imports `@mui/icons-material` and
 * `@mui/material` for topic icons. It contains:
 *
 * 1. A typed mapping from `TopicSemanticVectorKey` → MUI icon component.
 * 2. A `TopicIcon` React component that renders via the discriminated union.
 */

import React from 'react';
import { Box, SvgIcon } from '@mui/material';
import {
  BookmarkBorder,
  Calculate,
  FormatListNumbered,
  BorderOuter,
  MenuBook,
  Edit,
  Science,
  Extension,
  Lightbulb,
} from '@mui/icons-material';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import {
  getTopicIconSafe,
  type TopicIconDisplay,
  type TopicSemanticVectorKey,
} from './topicIconRegistry';

// ---------------------------------------------------------------------------
// Vector Icon Map: semantic key → MUI component
// ---------------------------------------------------------------------------

/**
 * Maps {@link TopicSemanticVectorKey} to the actual MUI icon component.
 *
 * Every entry in `TopicSemanticVectorKey` MUST have a corresponding import.
 * `BookmarkBorder` is the ultimate fallback for invalid / unknown keys.
 */
const VECTOR_ICON_MAP: Record<TopicSemanticVectorKey, React.ComponentType<SvgIconProps>> = {
  calculator: Calculate,
  numbers: FormatListNumbered,
  geometry: BorderOuter,
  reading: MenuBook,
  writing: Edit,
  science: Science,
  puzzle: Extension,
  lightbulb: Lightbulb,
};

const FALLBACK_ICON: React.ComponentType<SvgIconProps> = BookmarkBorder;

// ---------------------------------------------------------------------------
// Size Helpers
// ---------------------------------------------------------------------------

type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;

const SIZE_MAP: Record<Exclude<IconSize, number>, number> = {
  xs: 20,
  sm: 24,
  md: 32,
  lg: 40,
  xl: 48,
};

// ---------------------------------------------------------------------------
// Component Props
// ---------------------------------------------------------------------------

interface TopicIconProps {
  iconKey?: string | null;
  size?: IconSize;
  className?: string;
  alt?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Renders a topic icon by resolving its display strategy from the registry.
 *
 * - `display.kind === 'asset'` → `<img>` with the 3D PNG.
 * - `display.kind === 'vector'` → `<SvgIcon>` with the mapped MUI component.
 * - Invalid / null key → `<SvgIcon>` with `BookmarkBorder` fallback.
 */
export const TopicIcon: React.FC<TopicIconProps> = ({
  iconKey,
  size = 'md',
  className,
  alt,
}) => {
  const pixelSize = typeof size === 'number' ? size : SIZE_MAP[size];
  const def = getTopicIconSafe(iconKey);
  const iconAlt = alt ?? def?.fallbackLabel ?? 'Тема';

  if (def) {
    return <ResolvedIcon display={def.display} pixelSize={pixelSize} alt={iconAlt} className={className} />;
  }

  return <VectorIcon Icon={FALLBACK_ICON} pixelSize={pixelSize} alt={iconAlt} className={className} />;
};

// ---------------------------------------------------------------------------
// Display Renderers
// ---------------------------------------------------------------------------

interface ResolvedIconProps {
  display: TopicIconDisplay;
  pixelSize: number;
  alt: string;
  className?: string;
}

const ResolvedIcon: React.FC<ResolvedIconProps> = ({ display, pixelSize, alt, className }) => {
  switch (display.kind) {
    case 'asset':
      return (
        <Box
          component="img"
          src={display.src}
          alt={alt}
          role="img"
          aria-label={alt}
          sx={{
            width: pixelSize,
            height: pixelSize,
            flexShrink: 0,
            objectFit: 'contain',
          }}
          className={className}
        />
      );

    case 'vector': {
      const Icon = VECTOR_ICON_MAP[display.semanticKey] ?? FALLBACK_ICON;
      return <VectorIcon Icon={Icon} pixelSize={pixelSize} alt={alt} className={className} />;
    }
  }
};

interface VectorIconProps {
  Icon: React.ComponentType<SvgIconProps>;
  pixelSize: number;
  alt: string;
  className?: string;
}

const VectorIcon: React.FC<VectorIconProps> = ({ Icon, pixelSize, alt, className }) => (
  <SvgIcon
    component={Icon}
    fontSize="inherit"
    sx={{
      width: pixelSize,
      height: pixelSize,
      flexShrink: 0,
      color: 'text.secondary',
    }}
    aria-label={alt}
    titleAccess={alt}
    className={className}
  />
);