import { useMediaQuery, useTheme } from '@mui/material';

export type DeviceKind = 'mobile' | 'tabletP' | 'tabletL' | 'laptop' | 'desktop' | 'desktopXL';

interface DeviceProfile {
  kind: DeviceKind;
  isMobile: boolean;
  isTabletP: boolean;
  isTabletL: boolean;
  isLaptop: boolean;
  isDesktop: boolean;
  isDesktopXL: boolean;
  /** Sub-nav should be a sticky column */
  subNavSticky: boolean;
  /** Sub-nav should be a permanent column (not a drawer trigger) */
  subNavPermanent: boolean;
}

export const useDevice = (): DeviceProfile => {
  const theme = useTheme();
  const xs = useMediaQuery(theme.breakpoints.down('sm')); // <600
  const sm = useMediaQuery(theme.breakpoints.between('sm', 'md')); // 600-900
  const md = useMediaQuery(theme.breakpoints.between('md', 'lg')); // 900-1200
  const lg = useMediaQuery(theme.breakpoints.between('lg', 'xl')); // 1200-1536
  const xl = useMediaQuery(theme.breakpoints.up('xl')); // 1536+

  const isMobile = xs;
  const isTabletP = sm;
  const isTabletL = md;
  const isLaptop = lg;
  const isDesktop = lg || xl;
  const isDesktopXL = xl;

  let kind: DeviceKind;
  if (xs) kind = 'mobile';
  else if (sm) kind = 'tabletP';
  else if (md) kind = 'tabletL';
  else if (lg) kind = 'laptop';
  else if (xl) kind = 'desktopXL';
  else kind = 'desktop';

  // Sub-nav rules per spec:
  // - Desktop (>=992): sticky vertical column
  // - Tablet (768–991): collapsible (drawer)
  // - <768: hidden, opens as drawer
  const subNavPermanent = md || lg || xl;
  const subNavSticky = md || lg || xl;

  return {
    kind,
    isMobile,
    isTabletP,
    isTabletL,
    isLaptop,
    isDesktop,
    isDesktopXL,
    subNavSticky,
    subNavPermanent,
  };
};
