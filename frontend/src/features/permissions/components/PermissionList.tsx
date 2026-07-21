import React from 'react';
import { List, ListItemButton, ListItemText } from '@mui/material';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

interface PermissionListProps {
  items: readonly PermissionResponse[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  emptyLabel: string;
  searchQuery: string;
}

export const PermissionList: React.FC<PermissionListProps> = ({
  items,
  selectedId,
  onSelect,
  emptyLabel,
  searchQuery,
}) => {
  if (items.length === 0) {
    const filtered = searchQuery.trim().length > 0;
    return (
      <ListItemText
        primary={
          <span style={{ fontSize: '0.75rem', color: 'text.disabled' }}>
            {filtered ? 'No permissions match your search' : emptyLabel}
          </span>
        }
      />
    );
  }

  return (
    <List disablePadding dense>
      {items.map((perm) => (
        <ListItemButton
          key={perm.id}
          selected={selectedId === perm.id}
          onClick={() => onSelect(selectedId === perm.id ? null : perm.id)}
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter') onSelect(selectedId === perm.id ? null : perm.id); }}
          role="option"
          aria-selected={selectedId === perm.id}
          sx={{ borderRadius: 1, mb: 0.25, py: 0.5 }}
        >
          <ListItemText
            primary={perm.code}
            secondary={`${perm.displayName ?? perm.code} · ${perm.category}`}
            primaryTypographyProps={{
              variant: 'caption',
              fontFamily: 'monospace',
              fontWeight: selectedId === perm.id ? 600 : 400,
            }}
            secondaryTypographyProps={{ variant: 'caption', fontSize: '0.6rem' }}
          />
        </ListItemButton>
      ))}
    </List>
  );
};
