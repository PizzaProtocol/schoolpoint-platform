import { describe, it, expect, vi, beforeEach } from 'vitest';
import { rolePermissionApi } from './rolePermissionApi';
import { apiClient } from '../../../shared/api/client/ApiClient';
import { PermissionCode } from '../../../shared/rbac';

describe('rolePermissionApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getRoles', () => {
    it('returns RoleSummaryResponse[] with code, displayName, and description fields', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValue([
        { code: 'ADMINISTRATOR', displayName: 'Administrator', description: 'Platform administration' },
        { code: 'TEACHER', displayName: 'Teacher', description: 'Teaching staff' },
        { code: 'STUDENT', displayName: 'Student', description: 'Learning access' },
      ]);

      const result = await rolePermissionApi.getRoles();
      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ code: 'ADMINISTRATOR', displayName: 'Administrator', description: 'Platform administration' });
      expect(result[1]).toEqual({ code: 'TEACHER', displayName: 'Teacher', description: 'Teaching staff' });

      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/roles');
    });
  });

  describe('getRolePermissionsByCode', () => {
    it('calls /api/v1/roles/{roleCode}/permissions with the role code', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        roleId: 5,
        roleCode: 'TEACHER',
        displayName: 'Teacher',
        description: 'Teaching staff',
        assignedPermissions: [],
        availablePermissions: [],
      });

      const result = await rolePermissionApi.getRolePermissionsByCode('TEACHER');
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/v1/roles/TEACHER/permissions',
      );
      expect(result.roleId).toBe(5);
      expect(result.roleCode).toBe('TEACHER');
      expect(result.displayName).toBe('Teacher');
      expect(result.description).toBe('Teaching staff');
    });

    it('returns assignedPermissions and availablePermissions from backend', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        roleId: 3,
        roleCode: 'STUDENT',
        displayName: 'Student',
        description: 'Learning access',
        assignedPermissions: [
          { id: 10, code: PermissionCode.USER_VIEW, displayName: 'View Users', shortDescription: 'View user list', longDescription: '', category: 'USERS', domain: 'GENERAL', assignable: true, active: true, deprecated: false, replacementPermissionCode: null },
          { id: 11, code: PermissionCode.USER_VIEW, displayName: 'View Homework', shortDescription: '', longDescription: '', category: 'CONTENT', domain: 'ACADEMIC', assignable: true, active: true, deprecated: false, replacementPermissionCode: null },
        ],
        availablePermissions: [
          { id: 20, code: PermissionCode.USER_VIEW, displayName: 'View Users', shortDescription: '', longDescription: '', category: 'USERS', domain: 'GENERAL', assignable: true, active: true, deprecated: false, replacementPermissionCode: null },
        ],
      });

      const result = await rolePermissionApi.getRolePermissionsByCode('STUDENT');
      expect(result.assignedPermissions).toHaveLength(2);
      expect(result.availablePermissions).toHaveLength(1);
      expect(result.assignedPermissions[0].id).toBe(10);
      expect(result.assignedPermissions[0].code).toBe(PermissionCode.USER_VIEW);
    });
  });

  describe('replaceRolePermissions', () => {
    it('calls PUT /api/v1/roles/{roleId}/permissions with permissionIds', async () => {
      vi.spyOn(apiClient, 'put').mockResolvedValue({});

      await rolePermissionApi.replaceRolePermissions(5, [10, 20, 30]);
      expect(apiClient.put).toHaveBeenCalledWith(
        '/api/v1/roles/5/permissions',
        { permissionIds: [10, 20, 30] },
      );
    });
  });
});
