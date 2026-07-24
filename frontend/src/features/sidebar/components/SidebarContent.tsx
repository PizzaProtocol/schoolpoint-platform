import React from 'react';
import { Box } from '@mui/material';
import { ModuleRenderer } from './ModuleRenderer';
import { GroupRenderer } from './GroupRenderer';
import { NavigationItem } from './NavigationItem';
import { NavigationHeader } from './NavigationHeader';
import { NavigationDivider } from './NavigationDivider';
import { NavigationLabelResolver, type TFunction } from '../../../shared/navigation/services/NavigationLabelResolver';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { NavigationNode } from '../api/navigationApi';

interface SidebarContentProps {
  items: NavigationNode[];
  depth?: number;
  collapsed: boolean;
}

function isModule(item: NavigationNode, depth: number): boolean {
  return depth === 0 && item.nodeType === 'group';
}

function isClickable(item: NavigationNode): boolean {
  return item.nodeType === 'menu' || item.nodeType === 'link' || item.nodeType === 'external';
}

function hasValidLabel(item: NavigationNode, t: TFunction): boolean {
  if (item.nodeType === 'divider') return true;
  if (item.nodeType === 'header') return !!(item.titleKey && NavigationLabelResolver.resolveRaw(item.titleKey, t));
  return NavigationLabelResolver.resolveLabel(item, t) !== null;
}

const sorted = (items: NavigationNode[]): NavigationNode[] =>
  [...items].sort((a, b) => a.order - b.order);

export const SidebarContent: React.FC<SidebarContentProps> = React.memo(({ items, depth = 0, collapsed }) => {
  const { t } = useTranslation();
  const sortedItems = React.useMemo(() => {
    return sorted(items).filter((item) => {
      if (isClickable(item) && !item.target) return false;
      return hasValidLabel(item, t as TFunction);
    });
  }, [items, t]);

  if (depth === 0) {
    const rendered: React.ReactNode[] = [];
    for (const item of sortedItems) {
      if (isModule(item, depth)) {
        rendered.push(<ModuleRenderer key={item.code} item={item} collapsed={collapsed} />);
      } else if (item.nodeType === 'group') {
        rendered.push(<GroupRenderer key={item.code} item={item} depth={depth} collapsed={collapsed} />);
      } else {
        switch (item.nodeType) {
          case 'menu':
          case 'link':
          case 'external':
            rendered.push(<NavigationItem key={item.code} item={item} depth={depth} collapsed={collapsed} />);
            break;
          case 'header':
            rendered.push(<NavigationHeader key={item.code} titleKey={item.titleKey} collapsed={collapsed} />);
            break;
          case 'divider':
            rendered.push(<NavigationDivider key={item.code} collapsed={collapsed} />);
            break;
        }
      }
    }
    return <>{rendered}</>;
  }

  return (
    <Box>
      {sortedItems.map((item, idx) => {
        const isLast = idx === sortedItems.length - 1;

        if (item.nodeType === 'group') {
          return <GroupRenderer key={item.code} item={item} depth={depth} collapsed={collapsed} />;
        }

        switch (item.nodeType) {
          case 'menu':
          case 'link':
          case 'external':
            return (
              <NavigationItem key={item.code} item={item} depth={depth} collapsed={collapsed} isLast={isLast} />
            );
          case 'header':
            return <NavigationHeader key={item.code} titleKey={item.titleKey} collapsed={collapsed} />;
          case 'divider':
            return <NavigationDivider key={item.code} collapsed={collapsed} />;
          default:
            return null;
        }
      })}
    </Box>
  );
});
