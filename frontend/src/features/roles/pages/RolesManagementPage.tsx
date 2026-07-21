import React, { useEffect, useState, useMemo } from 'react';
import {
  Box, Button, Chip, InputAdornment, Paper, Skeleton, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography, alpha,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { rolePermissionApi } from '../../role-permissions/api/rolePermissionApi';
import { permissionsApi } from '../../permissions/api/permissionsApi';
import type { RoleSummaryResponse } from '../api/roleAssignmentApi';
import { PageHeader } from '../../../shared/design-system';

export const RolesManagementPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [roles, setRoles] = useState<RoleSummaryResponse[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [permissionCounts, setPermissionCounts] = useState<Map<string, number>>(new Map());
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;

    rolePermissionApi.getRoles()
      .then((rolesData) => {
        if (cancelled) return;
        setRoles(rolesData);

        return Promise.all([
          permissionsApi.getAllPermissions(),
          ...rolesData.map((r) =>
            rolePermissionApi.getRolePermissionsByCode(r.code)
              .then((res) => ({ code: r.code, count: res.assignedPermissions.length }))
              .catch(() => ({ code: r.code, count: 0 })),
          ),
        ]);
      })
      .then((results) => {
        if (!results || cancelled) return;
        const [catalogData, ...roleCounts] = results as [unknown[], ...Array<{ code: string; count: number }>];
        const counts = new Map<string, number>();
        counts.set('__catalog__', (catalogData as unknown[]).length);
        roleCounts.forEach((c) => counts.set(c.code, c.count));
        setPermissionCounts(counts);
      })
      .catch(() => { if (!cancelled) setRolesLoading(false); })
      .finally(() => { if (!cancelled) setRolesLoading(false); });

    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    if (!search) return roles;
    const q = search.toLowerCase();
    return roles.filter((role) => {
      return role.code.toLowerCase().includes(q) || role.name.toLowerCase().includes(q);
    });
  }, [roles, search]);

  if (rolesLoading) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>{t('roles.title')}</Typography>
        <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={52} sx={{ m: 1 }} />
          ))}
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('roles.title')}
        subtitle={t('roles.subtitle')}
        actions={
          <Button
            variant="outlined"
            size="small"
            disabled
            sx={{ borderRadius: 1, color: 'text.disabled', borderColor: 'divider', opacity: 0.5, fontSize: '0.75rem', textTransform: 'none', fontWeight: 500 }}
          >
            {t('roles.createRole')}
          </Button>
        }
      />

      <TextField
        size="small"
        placeholder={t('roles.searchPlaceholder')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ fontSize: 16, color: 'action.disabled' }} />
              </InputAdornment>
            ),
          },
        }}
        sx={{
          maxWidth: 320,
          '& .MuiOutlinedInput-root': {
            borderRadius: 1,
            fontSize: '0.8rem',
            bgcolor: 'action.hover',
            '&:hover': { bgcolor: alpha('#000', 0.06) },
            '&.Mui-focused': { bgcolor: 'background.paper' },
          },
        }}
      />

      <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.disabled', borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                {t('roles.tableRole')}
              </TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.disabled', borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                {t('roles.tableCode')}
              </TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.disabled', borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                {t('roles.tableUsers')}
              </TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.disabled', borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                {t('roles.tablePermissions')}
              </TableCell>
              <TableCell sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.disabled', borderBottom: '1px solid', borderColor: 'divider', py: 1.25, width: 120 }}>
                {t('roles.tableActions')}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((role) => {
              const permCount = permissionCounts.get(role.code);

              return (
                <TableRow
                  key={role.code}
                  hover
                  sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 'none' }, '&:hover': { bgcolor: alpha('#000', 0.04) } }}
                  onClick={() => navigate(`/system/roles/${role.code}`)}
                >
                  <TableCell sx={{ borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                    <Typography sx={{ fontWeight: 600, fontSize: '0.875rem', lineHeight: 1.3, color: 'text.primary' }}>
                      {role.name}
                    </Typography>
                    <Typography variant="caption" sx={{ fontSize: '0.65rem', mt: 0.15, display: 'block', lineHeight: 1.3, color: 'text.secondary' }}>
                      {role.code}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                    <Chip
                      label={role.code}
                      size="small"
                      variant="outlined"
                      sx={{
                        fontFamily: 'monospace',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        borderRadius: '4px',
                        height: 22,
                        color: 'text.secondary',
                        borderColor: 'divider',
                      }}
                    />
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                    <Typography variant="body2" sx={{ fontSize: '0.8rem', color: 'text.disabled' }}>—</Typography>
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                    {permCount === undefined
                      ? <Skeleton width={36} height={18} sx={{ borderRadius: '4px' }} />
                      : (
                        <Typography sx={{ fontWeight: 700, fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums', color: 'text.primary' }}>
                          {permCount}
                        </Typography>
                      )}
                  </TableCell>
                  <TableCell sx={{ borderBottom: '1px solid', borderColor: 'divider', py: 1.25 }}>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={(e) => { e.stopPropagation(); navigate(`/system/roles/${role.code}`); }}
                      sx={{
                        textTransform: 'none',
                        fontWeight: 500,
                        fontSize: '0.75rem',
                        borderRadius: '4px',
                        color: 'text.secondary',
                        borderColor: 'divider',
                        py: 0.25,
                        px: 1,
                        '&:hover': { borderColor: 'text.primary', color: 'text.primary', bgcolor: alpha('#000', 0.04) },
                      }}
                    >
                      {t('roles.manageAction')}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
};
