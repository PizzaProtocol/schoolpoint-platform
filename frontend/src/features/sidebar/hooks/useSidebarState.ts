import { useState, useCallback } from 'react';
import { SidebarStateService } from '../services/SidebarStateService';

export function useSidebarState(code: string, isModule: boolean) {
  const [expanded, setExpanded] = useState(() =>
    isModule
      ? SidebarStateService.isModuleExpanded(code)
      : SidebarStateService.isGroupExpanded(code),
  );

  const toggle = useCallback(() => {
    setExpanded((prev) => {
      const next = !prev;
      if (isModule) {
        SidebarStateService.toggleModule(code);
      } else {
        SidebarStateService.toggleGroup(code);
      }
      return next;
    });
  }, [code, isModule]);

  const set = useCallback(
    (value: boolean) => {
      setExpanded(value);
      if (isModule) {
        SidebarStateService.setModuleExpanded(code, value);
      } else {
        SidebarStateService.setGroupExpanded(code, value);
      }
    },
    [code, isModule],
  );

  return { expanded, toggle, set };
}
