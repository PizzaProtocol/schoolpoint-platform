import { describe, it, expect, vi, beforeEach } from 'vitest';
import { rolePermissionApi } from './rolePermissionApi';

vi.mock('../../../shared/api/axios-client', () => ({
  axiosClient: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

describe('rolePermissionApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getRoles', () => {
    it('returns RoleSummaryResponse[] with code, displayName, and description fields', async () => {
      const { axiosClient } = await import('../../../shared/api/axios-client');
      (axiosClient.get as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: [
          { code: 'ADMINISTRATOR', displayName: 'Administrator', description: 'Platform administration' },
          { code: 'TEACHER', displayName: 'Teacher', description: 'Teaching staff' },
          { code: 'STUDENT', displayName: 'Student', description: 'Learning access' },
        ],
      });

      const result = await rolePermissionApi.getRoles();
      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ code: 'ADMINISTRATOR', displayName: 'Administrator', description: 'Platform administration' });
      expect(result[1]).toEqual({ code: 'TEACHER', displayName: 'Teacher', description: 'Teaching staff' });

      expect(axiosClient.get).toHaveBeenCalledWith('/api/v1/roles');
    });
  });

  describe('getRolePermissionsByCode', () => {
    it('calls /api/v1/roles/{roleCode}/permissions with the role code', async () => {
      const { axiosClient } = await import('../../../shared/api/axios-client');
      (axiosClient.get as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: {
          roleId: 5,
          roleCode: 'TEACHER',
          displayName: 'Teacher',
          description: 'Teaching staff',
          assignedPermissions: [],
          availablePermissions: [],
        },
      });

      const result = await rolePermissionApi.getRolePermissionsByCode('TEACHER');
      expect(axiosClient.get).toHaveBeenCalledWith(
        '/api/v1/roles/TEACHER/permissions',
      );
      expect(result.roleId).toBe(5);
      expect(result.roleCode).toBe('TEACHER');
      expect(result.displayName).toBe('Teacher');
      expect(result.description).toBe('Teaching staff');
    });

    it('returns assignedPermissions and availablePermissions from backend', async () => {
      const { axiosClient } = await import('../../../shared/api/axios-client');
      (axiosClient.get as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: {
          roleId: 3,
          roleCode: 'STUDENT',
          displayName: 'Student',
          description: 'Learning access',
          assignedPermissions: [
            { id: 10, code: 'USER_VIEW', displayName: 'View Users', shortDescription: 'View user list', longDescription: '', category: 'USERS', domain: 'GENERAL', assignable: true, active: true, deprecated: false, replacementPermissionCode: null },
            { id: 11, code: 'HOMEWORK_VIEW', displayName: 'View Homework', shortDescription: '', longDescription: '', category: 'CURRICULUM', domain: 'ACADEMIC', assignable: true, active: true, deprecated: false, replacementPermissionCode: null },
          ],
          availablePermissions: [
            { id: 20, code: 'USER_VIEW', displayName: 'View Users', shortDescription: '', longDescription: '', category: 'USERS', domain: 'GENERAL', assignable: true, active: true, deprecated: false, replacementPermissionCode: null },
          ],
        },
      });

      const result = await rolePermissionApi.getRolePermissionsByCode('STUDENT');
      expect(result.assignedPermissions).toHaveLength(2);
      expect(result.availablePermissions).toHaveLength(1);
      expect(result.assignedPermissions[0].id).toBe(10);
      expect(result.assignedPermissions[0].code).toBe('USER_VIEW');
    });
  });

  describe('replaceRolePermissions', () => {
    it('calls PUT /api/v1/roles/{roleId}/permissions with permissionIds', async () => {
      const { axiosClient } = await import('../../../shared/api/axios-client');
      (axiosClient.put as ReturnType<typeof vi.fn>).mockResolvedValue({});

      await rolePermissionApi.replaceRolePermissions(5, [10, 20, 30]);
      expect(axiosClient.put).toHaveBeenCalledWith(
        '/api/v1/roles/5/permissions',
        { permissionIds: [10, 20, 30] },
      );
    });
  });
});
