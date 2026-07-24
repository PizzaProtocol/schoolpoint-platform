import { useAuthState } from '../../../app/providers/AuthProvider';
import { Role } from '../../../shared/types/rbac';
import { TenantSelector } from './TenantSelector';
import { SchoolSelector } from './SchoolSelector';
import { ContextHeader } from './ContextHeader';

interface ContextPanelProps {
  collapsed?: boolean;
}

export const ContextPanel = ({ collapsed = false }: ContextPanelProps) => {
  const { isSystemAdmin, user } = useAuthState();

  const isTenantAdmin = (user?.roles ?? []).includes(Role.TENANT_ADMIN);

  const showTenantSelector = isSystemAdmin;
  const showSchoolSelector = isSystemAdmin || isTenantAdmin;

  if (!showTenantSelector && !showSchoolSelector) {
    return <ContextHeader />;
  }

  return (
    <>
      {showTenantSelector && <TenantSelector collapsed={collapsed} />}
      {showSchoolSelector && <SchoolSelector collapsed={collapsed} />}
      <ContextHeader />
    </>
  );
};
