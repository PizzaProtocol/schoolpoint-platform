export const tokens = {
  brand: {
    primary: 'var(--accent-primary, #4ADE80)',
    primarySoft: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.12))',
    primarySoftDark: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.18))',
  },

  semantic: {
    success: '#22C55E',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#3B82F6',
  },

  lightSemantic: {
    success: '#1A7A48',
    warning: '#996E00',
    error: '#B51818',
    info: '#2563EB',
  },

  role: {
    student: '#22C55E',
    teacher: '#3B82F6',
    parent: '#8B5CF6',
    administrator: '#F97316',
  },

  gamification: {
    xp: 'var(--accent-primary, #4ADE80)',
    level: '#FBBF24',
    achievement: '#F59E0B',
    title: '#A855F7',
    ranking: '#06B6D4',
  },

  light: {
    bgApp: '#DADBDF',
    bgSidebar: '#D5D6DA',
    bgHeader: '#E0E1E5',
    bgSurface: '#E8E9ED',
    bgNested: '#EEEEF2',
    bgElevated: '#F5F6F9',

    border: 'rgba(0,0,0,0.08)',
    borderSubtle: 'rgba(0,0,0,0.04)',

    textPrimary: '#14151A',
    textSecondary: '#5A5D65',
    textMuted: '#888B94',

    hover: 'rgba(0,0,0,0.04)',
    selected: 'rgba(0,0,0,0.07)',

    bgPrimary: '#DADBDF',
    bgSecondary: '#E8E9ED',
  },

  dark: {
    bgPrimary: '#0D0E12',
    bgSecondary: '#161B22',
    bgElevated: '#1C2128',
    bgApp: '#0D0E12',
    bgSidebar: '#0D0E12',
    bgHeader: '#161B22',
    bgSurface: '#161B22',
    bgNested: '#0D0E12',
    border: 'rgba(255,255,255,0.06)',
    borderSubtle: 'rgba(255,255,255,0.06)',

    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',

    hover: 'rgba(255,255,255,0.06)',
    selected: 'rgba(255,255,255,0.08)',
  },

  radius: {
    button: 12,
    input: 16,
    card: 24,
    hero: 28,
    dialog: 24,
    chip: 999,
  },

  spacing: {
    s1: 4,
    s2: 8,
    s3: 16,
    s4: 24,
    s5: 32,
    s6: 40,
    s7: 48,
    s8: 64,
  },

  elevation: {
    l0: 'none',
    l1: '0 2px 8px rgba(0,0,0,0.15)',
    l2: '0 8px 24px rgba(0,0,0,0.25)',
    l3: '0 16px 40px rgba(0,0,0,0.35)',
    l4: '0 24px 60px rgba(0,0,0,0.45)',
  },

  lightElevation: {
    l0: 'none',
    l1: '0 1px 3px rgba(0,0,0,0.05)',
    l2: '0 2px 8px rgba(0,0,0,0.06)',
    l3: '0 4px 16px rgba(0,0,0,0.08)',
    l4: '0 8px 28px rgba(0,0,0,0.10)',
  },

  motion: {
    fast: 200,
    base: 250,
    slow: 300,
    max: 500,
  },

  layout: {
    appBarHeight: 72,
    stickyBuffer: 16,
    sidebar: {
      width: {
        expanded: 280,
        collapsed: 64,
      }
    },
    drawers: {
      context: {
        width: 420,
      }
    }
  },

  font: {
    family: "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
    weightBody: 400,
    weightLabel: 500,
    weightSection: 600,
    weightHeading: 700,

    h1: '36px',
    h2: '30px',
    h3: '24px',
    h4: '20px',
    bodyLarge: '16px',
    bodySmall: '14px',
    caption: '12px',

    leadingDefault: 1.5,
    leadingHeading: 1.2,
  },
} as const;

export type SpacingKey = keyof typeof tokens.spacing;
export type RadiusKey = keyof typeof tokens.radius;
export type FontSizeKey =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'bodyLarge'
  | 'bodySmall'
  | 'caption';
