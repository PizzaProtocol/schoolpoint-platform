import React, { useMemo, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Tabs, Tab } from '@mui/material';
import { PageHeader, MaterialSymbol, tokens } from '../../../shared/design-system';

export type { SettingsNavSection } from '../../../shared/design-system/components/SettingsNav';
import type { SettingsNavSection } from '../../../shared/design-system/components/SettingsNav';

/**
 * Reusable animated wrapper for sub-page transitions inside SettingsLayout.
 * Use this around the body of a section component (siblings of the layout).
 */
export const SettingsSection: React.FC<{ children: ReactNode }> = ({
  children,
}) => (
  <Box
    sx={{
      display: 'flex',
      flexDirection: 'column',
      gap: tokens.spacing.s3,
      width: '100%',
      minWidth: 0,
    }}
  >
    {children}
  </Box>
);

interface SettingsLayoutProps {
  /** Page header eyebrow — can be a string or a ReactNode (e.g. back-link). */
  eyebrow: ReactNode;
  /** Page title. */
  title: ReactNode;
  /** Page subtitle. */
  subtitle?: ReactNode;
  /** Sub-navigation sections to render as horizontal tabs. */
  sections: SettingsNavSection[];
  /**
   * Section content. Typically the host page passes its own `<Routes>` here.
   * The layout does NOT wrap the children in an `<Outlet />`; the host
   * decides which section to mount (route-based or otherwise).
   */
  children: ReactNode;
}

export const SettingsLayout: React.FC<SettingsLayoutProps> = ({
  eyebrow,
  title,
  subtitle,
  sections,
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  // Плоский массив всех пунктов для маппинга табов
  const allItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  // Определяем текущий активный таб на основе URL
  const activeTabId = useMemo(() => {
    const path = location.pathname;
    const match = allItems.find((item) => path.endsWith(item.id));
    return match ? match.id : allItems[0]?.id;
  }, [location.pathname, allItems]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: string) => {
    // Index tab (e.g. "General") uses the parent path, not /parent/{id}.
    // Relative navigate('general') from /profile/preferences would create
    // /profile/general which has no matching route — only the index route at
    // /profile matches. Navigate to '.' to stay at the parent level for index.
    const isIndex = allItems[0]?.id === newValue;
    navigate(isIndex ? '.' : newValue);
  };

  return (
    <Box
      sx={{
        maxWidth: 1200,
        mx: 'auto',
        width: '100%',
        px: { xs: 2, sm: 4, md: 6 },
        pt: { xs: 3, md: 4 },
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100%',
      }}
    >
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
      />

      <Box
        sx={{
          borderBottom: '1px solid',
          borderColor: 'divider',
          mb: tokens.spacing.s3,
          mt: tokens.spacing.s1,
          width: '100%',
        }}
      >
        <Tabs
          value={activeTabId}
          onChange={handleTabChange}
          textColor="inherit"
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 36,
            '& .MuiTabs-indicator': {
              backgroundColor: 'primary.main',
              height: 2,
            },
            '& .MuiTab-root': {
              minHeight: 36,
              textTransform: 'none',
              fontWeight: 500,
              fontSize: '0.875rem',
              color: 'text.secondary',
              px: 2,
              pb: 1,
              '&.Mui-selected': {
                color: 'text.primary',
                fontWeight: 600,
              },
            },
          }}
        >
          {allItems.map((item) => (
            <Tab
              key={item.id}
              value={item.id}
              label={item.label}
              icon={<MaterialSymbol name={item.icon} size={16} style={{ color: 'inherit' }} />}
              iconPosition="start"
            />
          ))}
        </Tabs>
      </Box>

      <Box sx={{ width: '100%' }}>
        {children}
      </Box>
    </Box>
  );
};