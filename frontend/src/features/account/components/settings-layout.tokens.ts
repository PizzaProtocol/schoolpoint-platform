import { tokens } from '../../../shared/design-system/tokens';

/**
 * Layout tokens shared by every SettingsLayout host (Account / Platform /
 * future per-domain settings).
 *
 * Sizes are derived from the design system — never hardcode pixel values
 * inside the layout components.
 */

/**
 * Vertical offset (in px) at which a sticky sub-nav should stick.
 * Derived from the shared AppBar height plus a small breathing buffer.
 */
export const STICKY_TOP =
  tokens.layout.appBarHeight + tokens.layout.stickyBuffer; // 88

/**
 * Horizontal gap between the sub-nav and the content column.
 * Scales with viewport: tighter on smaller screens, more breathing room on
 * desktops.
 */
export const pageGap = {
  xs: tokens.spacing.s3,
  sm: tokens.spacing.s4,
  md: tokens.spacing.s4,
  lg: tokens.spacing.s5,
  xl: tokens.spacing.s6,
} as const;

/** Vertical gap between sibling sections inside the content column. */
export const sectionGap = {
  xs: tokens.spacing.s2,
  sm: tokens.spacing.s2,
  md: tokens.spacing.s3,
  lg: tokens.spacing.s3,
  xl: tokens.spacing.s4,
} as const;

/**
 * Fixed width of the inline sub-navigation column.
 * Mirrored in `useDrawerWidth` (MainLayout sidebar) for visual consistency.
 */
export const subNavWidth = {
  md: 240,
  lg: 280,
  xl: 320,
} as const;

/** Inner padding of cards (ProfileHeader, SectionCard, etc.). */
export const cardPadding = {
  xs: tokens.spacing.s3,
  sm: tokens.spacing.s3,
  md: tokens.spacing.s4,
  lg: tokens.spacing.s4,
  xl: tokens.spacing.s5,
} as const;

/** Profile avatar size, scales with viewport. */
export const avatarSize = {
  xs: 80,
  sm: 88,
  md: 96,
  lg: 96,
  xl: 104,
} as const;
