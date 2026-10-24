import { createTheme, type Theme } from '@mui/material/styles';
import { tokens } from './tokens';

const sharedTypography = {
  fontFamily: tokens.font.family,
  fontSize: 16,
  htmlFontSize: 16,
  h1: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.h1,
    fontWeight: tokens.font.weightHeading,
    lineHeight: tokens.font.leadingHeading,
    letterSpacing: '-0.02em',
  },
  h2: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.h2,
    fontWeight: tokens.font.weightHeading,
    lineHeight: tokens.font.leadingHeading,
    letterSpacing: '-0.015em',
  },
  h3: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.h3,
    fontWeight: tokens.font.weightSection,
    lineHeight: tokens.font.leadingHeading,
    letterSpacing: '-0.01em',
  },
  h4: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.h4,
    fontWeight: tokens.font.weightSection,
    lineHeight: tokens.font.leadingHeading,
  },
  h5: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.h4,
    fontWeight: tokens.font.weightSection,
    lineHeight: tokens.font.leadingHeading,
  },
  h6: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.bodyLarge,
    fontWeight: tokens.font.weightSection,
    lineHeight: tokens.font.leadingHeading,
  },
  body1: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.bodyLarge,
    fontWeight: tokens.font.weightBody,
    lineHeight: tokens.font.leadingDefault,
  },
  body2: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.bodySmall,
    fontWeight: tokens.font.weightBody,
    lineHeight: tokens.font.leadingDefault,
  },
  caption: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.caption,
    fontWeight: tokens.font.weightBody,
    lineHeight: tokens.font.leadingDefault,
    letterSpacing: '0.02em',
  },
  button: {
    fontFamily: tokens.font.family,
    fontSize: tokens.font.bodySmall,
    fontWeight: tokens.font.weightLabel,
    lineHeight: tokens.font.leadingDefault,
    letterSpacing: '0.01em',
    textTransform: 'none' as const,
  },
};

const sharedComponents = {
  MuiCssBaseline: {
    styleOverrides: {
      body: {
        fontFamily: tokens.font.family,
        fontSize: tokens.font.bodyLarge,
      },
    },
  },
  MuiButton: {
    defaultProps: {
      disableElevation: true,
    },
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.button,
        textTransform: 'none' as const,
        fontWeight: tokens.font.weightLabel,
        fontSize: tokens.font.bodySmall,
        paddingInline: tokens.spacing.s3,
        paddingBlock: tokens.spacing.s2,
        minHeight: 40,
        transition: `background-color ${tokens.motion.base}ms ease, box-shadow ${tokens.motion.base}ms ease, transform ${tokens.motion.fast}ms ease`,
        '&:hover': {
          transform: 'scale(1.02)',
        },
        '&:active': {
          transform: 'scale(0.99)',
        },
        '&:focus-visible': {
          outline: `2px solid var(--accent-primary, #4ADE80)`,
          outlineOffset: 2,
        },
      },
      sizeSmall: {
        minHeight: 32,
        paddingInline: tokens.spacing.s2,
      },
      sizeLarge: {
        minHeight: 48,
        paddingInline: tokens.spacing.s4,
        fontSize: tokens.font.bodyLarge,
      },
      containedPrimary: {
        boxShadow: 'none',
        '&:hover': {
          filter: 'brightness(0.94)',
          transform: 'scale(1.02)',
        },
      },
      outlinedPrimary: {
        '&:hover': {
          backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.08))',
        },
      },
      textPrimary: {
        '&:hover': {
          backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.08))',
        },
      },
    },
  },
  MuiIconButton: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.button,
        transition: `background-color ${tokens.motion.base}ms ease, color ${tokens.motion.base}ms ease`,
      },
    },
  },
  MuiOutlinedInput: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.input,
        transition: `background-color ${tokens.motion.base}ms ease, box-shadow ${tokens.motion.base}ms ease`,
        '& fieldset': {
          borderWidth: 1,
          transition: `border-color ${tokens.motion.base}ms ease`,
        },
        '&:hover fieldset': {
          borderWidth: 1.5,
        },
        '&.Mui-focused': {
          boxShadow: `0 0 0 4px var(--accent-primary-soft, rgba(74, 222, 128, 0.12))`,
        },
      },
      input: {
        paddingBlock: tokens.spacing.s2,
        paddingInline: tokens.spacing.s3,
        fontSize: tokens.font.bodyLarge,
      },
      notchedOutline: {
        borderRadius: tokens.radius.input,
      },
    },
  },
  MuiInputLabel: {
    styleOverrides: {
      root: {
        fontSize: tokens.font.bodySmall,
        fontWeight: tokens.font.weightLabel,
      },
    },
  },
  MuiFormHelperText: {
    styleOverrides: {
      root: {
        fontSize: tokens.font.caption,
        marginInline: tokens.spacing.s1,
        marginBlockStart: tokens.spacing.s1,
      },
    },
  },
  MuiCard: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.card,
        boxShadow: tokens.elevation.l0,
        border: '1px solid',
        borderColor: 'transparent',
        transition: `background-color ${tokens.motion.base}ms ease, border-color ${tokens.motion.base}ms ease, box-shadow ${tokens.motion.base}ms ease`,
      },
    },
  },
  MuiPaper: {
    defaultProps: {
      elevation: 0,
    },
    styleOverrides: {
      rounded: {
        borderRadius: tokens.radius.card,
      },
    },
  },
  MuiDialog: {
    styleOverrides: {
      paper: {
        borderRadius: tokens.radius.dialog,
      },
    },
  },
  MuiDrawer: {
    styleOverrides: {
      paper: {
        borderRadius: 0,
        borderRight: '1px solid',
      },
    },
  },
  MuiAppBar: {
    defaultProps: {
      elevation: 0,
    },
    styleOverrides: {
      root: {
        boxShadow: 'none',
        borderBottom: '1px solid',
      },
    },
  },
  MuiChip: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.chip,
        fontWeight: tokens.font.weightLabel,
        fontSize: tokens.font.caption,
        height: 26,
        transition: `background-color ${tokens.motion.base}ms ease, color ${tokens.motion.base}ms ease, border-color ${tokens.motion.base}ms ease`,
      },
      sizeSmall: {
        height: 22,
        fontSize: 11,
      },
    },
  },
  MuiTab: {
    styleOverrides: {
      root: {
        textTransform: 'none' as const,
        fontWeight: tokens.font.weightLabel,
        fontSize: tokens.font.bodySmall,
        minHeight: 44,
      },
    },
  },
  MuiTabs: {
    styleOverrides: {
      indicator: {
        height: 2,
        borderRadius: 2,
      },
    },
  },
  MuiListItemButton: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.button,
        transition: `background-color ${tokens.motion.base}ms ease, color ${tokens.motion.base}ms ease`,
      },
    },
  },
  MuiMenu: {
    styleOverrides: {
      paper: {
        borderRadius: tokens.radius.card,
        border: '1px solid',
        marginBlockStart: tokens.spacing.s1,
      },
    },
  },
  MuiMenuItem: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.button,
        marginInline: tokens.spacing.s1,
        marginBlock: 2,
        fontSize: tokens.font.bodySmall,
        fontWeight: tokens.font.weightBody,
      },
    },
  },
  MuiAlert: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.input,
        fontSize: tokens.font.bodySmall,
        fontWeight: tokens.font.weightBody,
      },
    },
  },
  MuiTooltip: {
    styleOverrides: {
      tooltip: {
        borderRadius: tokens.radius.button,
        fontSize: tokens.font.caption,
        fontWeight: tokens.font.weightLabel,
        paddingBlock: tokens.spacing.s1,
        paddingInline: tokens.spacing.s2,
      },
    },
  },
  MuiTableCell: {
    styleOverrides: {
      root: {
        fontSize: tokens.font.bodySmall,
        borderBottom: '1px solid',
      },
      head: {
        fontWeight: tokens.font.weightSection,
        fontSize: tokens.font.caption,
        textTransform: 'uppercase' as const,
        letterSpacing: '0.04em',
      },
    },
  },
  MuiPaginationItem: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.button,
      },
    },
  },
  MuiAvatar: {
    styleOverrides: {
      root: {
        fontWeight: tokens.font.weightSection,
      },
    },
  },
  MuiLinearProgress: {
    styleOverrides: {
      root: {
        borderRadius: tokens.radius.chip,
        height: 8,
      },
    },
  },
  MuiDivider: {
    styleOverrides: {
      root: {
        borderColor: 'inherit',
        opacity: 0.6,
      },
    },
  },
};

const buildTheme = (mode: 'light' | 'dark'): Theme => {
  const isLight = mode === 'light';
  const palette = isLight ? tokens.light : tokens.dark;
  const lev = isLight ? tokens.lightElevation : tokens.elevation;
  const sem = isLight ? tokens.lightSemantic : tokens.semantic;
  const primaryMain = isLight ? '#2A8F55' : '#4ADE80';
  const primaryContrast = isLight ? '#FFFFFF' : '#0F172A';

  return createTheme({
    palette: {
      mode,
      primary: {
        main: primaryMain,
        light: isLight ? '#3DA66A' : '#6BEDA0',
        contrastText: primaryContrast,
      },
      success: { main: sem.success, contrastText: '#FFFFFF' },
      warning: { main: sem.warning, contrastText: '#FFFFFF' },
      error: { main: sem.error, contrastText: '#FFFFFF' },
      info: { main: sem.info, contrastText: '#FFFFFF' },
      background: {
        default: isLight ? palette.bgApp : palette.bgPrimary,
        paper: isLight ? palette.bgSurface : palette.bgSecondary,
      },
      text: {
        primary: palette.textPrimary,
        secondary: palette.textSecondary,
        disabled: palette.textMuted,
      },
      divider: palette.border,
      role: {
        student: tokens.role.student,
        teacher: tokens.role.teacher,
        parent: tokens.role.parent,
        administrator: tokens.role.administrator,
      },
    },
    shape: {
      borderRadius: tokens.radius.card,
    },
    typography: sharedTypography,
    components: {
      ...sharedComponents,
      MuiAppBar: {
        ...sharedComponents.MuiAppBar,
        styleOverrides: {
          ...sharedComponents.MuiAppBar.styleOverrides,
          root: {
            ...sharedComponents.MuiAppBar.styleOverrides.root,
            backgroundColor: isLight ? palette.bgHeader : palette.bgSecondary,
            color: palette.textPrimary,
            borderColor: isLight ? 'rgba(0,0,0,0.06)' : palette.border,
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: tokens.radius.card,
            boxShadow: isLight ? lev.l1 : lev.l0,
            backgroundColor: isLight ? palette.bgSurface : palette.bgSecondary,
            border: `1px solid ${isLight ? palette.borderSubtle : palette.border}`,
            transition: `background-color ${tokens.motion.base}ms ease, border-color ${tokens.motion.base}ms ease, box-shadow ${tokens.motion.base}ms ease`,
            '&:hover': {
              boxShadow: isLight ? lev.l2 : undefined,
            },
          },
        },
      },
      MuiTableContainer: {
        styleOverrides: {
          root: {
            backgroundColor: isLight ? palette.bgNested : palette.bgSecondary,
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
          rounded: {
            borderRadius: tokens.radius.card,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRadius: 0,
            borderRight: `1px solid ${isLight ? 'rgba(0,0,0,0.05)' : palette.border}`,
            backgroundColor: isLight ? palette.bgSidebar : palette.bgSecondary,
            backgroundImage: 'none',
            boxShadow: isLight ? 'none' : '4px 0 24px rgba(0, 0, 0, 0.35)',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          ...sharedComponents.MuiOutlinedInput.styleOverrides,
          root: {
            ...sharedComponents.MuiOutlinedInput.styleOverrides.root,
            backgroundColor: isLight ? 'rgba(0,0,0,0.02)' : palette.bgSecondary,
            '& fieldset': {
              borderColor: isLight ? 'rgba(0,0,0,0.07)' : palette.border,
            },
            '&:hover fieldset': {
              borderColor: isLight ? 'rgba(0,0,0,0.14)' : undefined,
            },
            '&.Mui-focused': {
              borderColor: 'var(--accent-primary, #4ADE80)',
              boxShadow: '0 0 0 4px var(--accent-primary-soft, rgba(74, 222, 128, 0.12))',
            },
            '&.Mui-focused fieldset': {
              borderColor: 'var(--accent-primary, #4ADE80)',
              borderWidth: 1.5,
            },
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: tokens.radius.card,
            boxShadow: isLight ? lev.l3 : '0 12px 32px rgba(0, 0, 0, 0.6)',
            border: `1px solid ${isLight ? 'rgba(0,0,0,0.05)' : palette.border}`,
            marginBlockStart: tokens.spacing.s1,
            backgroundColor: isLight ? palette.bgElevated : palette.bgSecondary,
            backgroundImage: 'none',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: tokens.radius.dialog,
            boxShadow: isLight ? lev.l4 : '0 24px 60px rgba(0, 0, 0, 0.7)',
            backgroundColor: isLight ? palette.bgElevated : palette.bgSecondary,
            backgroundImage: 'none',
            border: `1px solid ${isLight ? 'rgba(0,0,0,0.05)' : palette.border}`,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          ...sharedComponents.MuiTableCell.styleOverrides,
          root: {
            ...sharedComponents.MuiTableCell.styleOverrides.root,
            borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.05)' : palette.border}`,
          },
          head: {
            ...sharedComponents.MuiTableCell.styleOverrides.head,
            backgroundColor: isLight ? 'rgba(0,0,0,0.025)' : undefined,
            borderBottom: `1px solid ${isLight ? 'rgba(0,0,0,0.07)' : palette.border}`,
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            '&:hover': {
              backgroundColor: isLight ? palette.hover : undefined,
            },
            '&.Mui-selected': {
              backgroundColor: isLight ? 'var(--accent-primary-soft, rgba(74, 222, 128, 0.06))' : undefined,
              '&:hover': {
                backgroundColor: isLight ? 'var(--accent-primary-soft, rgba(74, 222, 128, 0.10))' : undefined,
              },
            },
          },
        },
      },
      MuiListItemButton: {
        ...sharedComponents.MuiListItemButton,
        styleOverrides: {
          root: {
            borderRadius: tokens.radius.button,
            transition: `background-color ${tokens.motion.base}ms ease, color ${tokens.motion.base}ms ease`,
            '&.Mui-selected': {
              backgroundColor: isLight ? 'var(--accent-primary-soft, rgba(74, 222, 128, 0.08))' : undefined,
              '&:hover': {
                backgroundColor: isLight ? 'var(--accent-primary-soft, rgba(74, 222, 128, 0.12))' : undefined,
              },
            },
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            transition: `background-color ${tokens.motion.base}ms ease, color ${tokens.motion.base}ms ease, border-color ${tokens.motion.base}ms ease`,
            '&.Mui-selected': {
              backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.08))',
              borderColor: 'var(--accent-primary, #4ADE80)',
              color: 'var(--accent-primary, #4ADE80)',
              '&:hover': {
                backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.12))',
              },
            },
          },
        },
      },
      MuiChip: {
        ...sharedComponents.MuiChip,
        styleOverrides: {
          root: {
            borderRadius: tokens.radius.chip,
            fontWeight: tokens.font.weightLabel,
            fontSize: tokens.font.caption,
            height: 26,
            transition: `background-color ${tokens.motion.base}ms ease, color ${tokens.motion.base}ms ease, border-color ${tokens.motion.base}ms ease`,
          },
          sizeSmall: {
            height: 22,
            fontSize: 11,
          },
          colorPrimary: {
            backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.10))',
            color: 'var(--accent-primary, #4ADE80)',
            borderColor: 'var(--accent-primary, #4ADE80)',
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            borderRadius: tokens.radius.chip,
            height: 8,
            backgroundColor: isLight ? palette.border : undefined,
          },
          bar: {
            borderRadius: tokens.radius.chip,
            // NOTE: no `backgroundColor` here by design. The default bar must
            // resolve `palette.primary.main` (rebuilt live from
            // `--accent-primary` by ThemeProvider) and explicit
            // `color="success"|"warning"` variants must resolve their semantic
            // palette colors — a static override would freeze every bar to
            // the base green and clobber the semantic variants.
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            ...sharedComponents.MuiTooltip.styleOverrides.tooltip,
            backgroundColor: isLight ? '#1C1D21' : undefined,
            color: isLight ? '#F2F3F5' : undefined,
            boxShadow: isLight ? lev.l2 : undefined,
            borderLeft: isLight ? '2px solid var(--accent-primary, #4ADE80)' : undefined,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          ...sharedComponents.MuiAlert.styleOverrides,
          root: {
            ...sharedComponents.MuiAlert.styleOverrides.root,
            backgroundColor: isLight ? palette.bgSurface : undefined,
            boxShadow: isLight ? lev.l1 : undefined,
          },
          standardError: {
            border: `1px solid ${sem.error}40`,
          },
          standardWarning: {
            border: `1px solid ${sem.warning}40`,
          },
          standardInfo: {
            border: `1px solid ${sem.info}40`,
          },
          standardSuccess: {
            border: `1px solid ${sem.success}40`,
          },
        },
      },
      MuiSlider: {
        styleOverrides: {
          // NOTE: no `root.color` override here by design. MUI's default
          // `color="primary"` variant resolves `theme.palette.primary.main`
          // dynamically (the app ThemeProvider rebuilds it from
          // `--accent-primary`), while a static override would freeze every
          // Slider to the base green. Track/thumb/rail all paint with
          // `currentColor`, so they follow the accent automatically.
          // Disabled keeps the default `palette.grey[400]` (higher
          // specificity), unaffected by this.
          thumb: {
            boxShadow: isLight ? lev.l1 : undefined,
          },
        },
      },
      MuiTab: {
        ...sharedComponents.MuiTab,
        styleOverrides: {
          root: {
            textTransform: 'none' as const,
            fontWeight: tokens.font.weightLabel,
            fontSize: tokens.font.bodySmall,
            minHeight: 44,
            '&.Mui-selected': {
              color: 'var(--accent-primary, #4ADE80)',
            },
          },
        },
      },
      MuiTabs: {
        ...sharedComponents.MuiTabs,
        styleOverrides: {
          indicator: {
            height: 2,
            borderRadius: 2,
            backgroundColor: 'var(--accent-primary, #4ADE80)',
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: {
          root: {
            '&.Mui-checked': {
              color: 'var(--accent-primary, #4ADE80)',
            },
          },
        },
      },
      MuiRadio: {
        styleOverrides: {
          root: {
            '&.Mui-checked': {
              color: 'var(--accent-primary, #4ADE80)',
            },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          switchBase: {
            '&.Mui-checked': {
              color: 'var(--accent-primary, #4ADE80)',
              '& + .MuiSwitch-track': {
                // 50% of the live accent — the dynamic equivalent of the
                // former static `${primaryMain}80`. Unsupported browsers drop
                // this declaration and fall back to the MUI default track.
                backgroundColor: isLight ? 'color-mix(in srgb, var(--accent-primary, #4ADE80) 50%, transparent)' : undefined,
              },
            },
          },
          track: {
            backgroundColor: isLight ? 'rgba(0,0,0,0.12)' : undefined,
          },
        },
      },
      MuiPaginationItem: {
        ...sharedComponents.MuiPaginationItem,
        styleOverrides: {
          root: {
            borderRadius: tokens.radius.button,
          },
          outlinedPrimary: {
            '&.Mui-selected': {
              backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.10))',
              borderColor: 'var(--accent-primary, #4ADE80)',
              color: 'var(--accent-primary, #4ADE80)',
              '&:hover': {
                backgroundColor: 'var(--accent-primary-soft, rgba(74, 222, 128, 0.16))',
              },
            },
          },
        },
      },
      MuiStepIcon: {
        styleOverrides: {
          root: {
            '&.Mui-active': {
              color: 'var(--accent-primary, #4ADE80)',
            },
            '&.Mui-completed': {
              color: sem.success,
            },
          },
        },
      },
      MuiBreadcrumbs: {
        styleOverrides: {
          separator: {
            color: isLight ? 'rgba(0,0,0,0.12)' : undefined,
          },
        },
      },
      MuiSpeedDial: {
        styleOverrides: {
          fab: {
            backgroundColor: 'var(--accent-primary, #4ADE80)',
            '&:hover': {
              backgroundColor: 'var(--accent-primary-hover, #22C55E)',
            },
          },
        },
      },
      MuiRating: {
        styleOverrides: {
          iconFilled: {
            color: 'var(--accent-primary, #4ADE80)',
          },
          iconHover: {
            color: 'var(--accent-primary, #4ADE80)',
          },
        },
      },
      MuiSvgIcon: {
        styleOverrides: {
          root: {
            fontSize: '1.25rem',
          },
          fontSizeSmall: {
            fontSize: '1rem',
          },
          fontSizeLarge: {
            fontSize: '1.75rem',
          },
        },
      },
    },
  });
};

export const lightTheme = buildTheme('light');
export const darkTheme = buildTheme('dark');

declare module '@mui/material/styles' {
  interface Palette {
    role: {
      student: string;
      teacher: string;
      parent: string;
      administrator: string;
    };
  }
  interface PaletteOptions {
    role?: {
      student?: string;
      teacher?: string;
      parent?: string;
      administrator?: string;
    };
  }
}
