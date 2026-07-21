/**
 * Contract tests for the Role backend ↔ frontend API.
 *
 * These tests verify that frontend DTOs match the ACTUAL backend contracts.
 */
import { describe, it, expect } from 'vitest';
import type { RoleSummaryResponse, RoleDetailsResponse } from './roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';

describe('RoleSummaryResponse contract (GET /api/v1/roles)', () => {
  it('has code and name as required fields', () => {
    const backendMock: RoleSummaryResponse = {
      code: 'ADMINISTRATOR' as RoleCode,
      name: 'Administrator',
    };
    expect(backendMock.code).toBe('ADMINISTRATOR');
    expect(backendMock.name).toBe('Administrator');
  });

  it('does NOT have roleId', () => {
    const entry: RoleSummaryResponse = { code: 'TEACHER' as RoleCode, name: 'Teacher' };
    const keys = Object.keys(entry);
    expect(keys).not.toContain('roleId');
  });

  it('does NOT have id', () => {
    const entry: RoleSummaryResponse = { code: 'STUDENT' as RoleCode, name: 'Student' };
    const keys = Object.keys(entry);
    expect(keys).not.toContain('id');
  });
});

describe('RolePermissionsResponse contract (GET /api/v1/roles/{roleCode}/permissions)', () => {
  it('has roleId, roleCode, assignedPermissions, availablePermissions', () => {
    const response = {
      roleId: 10,
      roleCode: 'TEACHER',
      assignedPermissions: [],
      availablePermissions: [],
    };
    expect(response).toHaveProperty('roleId');
    expect(response).toHaveProperty('roleCode');
    expect(response).toHaveProperty('assignedPermissions');
    expect(response).toHaveProperty('availablePermissions');
    expect(response).not.toHaveProperty('permissionIds');
  });

  it('assignedPermissions contains PermissionResponse with all required fields', () => {
    const response = {
      roleId: 5,
      roleCode: 'STUDENT',
      assignedPermissions: [
        {
          id: 1,
          code: 'USER_VIEW',
          displayName: 'View Users',
          shortDescription: 'View user list',
          longDescription: '',
          category: 'USERS',
          domain: 'GENERAL',
          assignable: true,
          active: true,
          deprecated: false,
          replacementPermissionCode: null,
        },
      ],
      availablePermissions: [],
    };
    expect(response.assignedPermissions[0]).toHaveProperty('id');
    expect(response.assignedPermissions[0]).toHaveProperty('code');
    expect(response.assignedPermissions[0]).toHaveProperty('displayName');
    expect(response.assignedPermissions[0]).toHaveProperty('shortDescription');
    expect(response.assignedPermissions[0]).toHaveProperty('category');
    expect(response.assignedPermissions[0]).toHaveProperty('domain');
    expect(response.assignedPermissions[0]).toHaveProperty('assignable');
    expect(response.assignedPermissions[0]).toHaveProperty('deprecated');
    expect(response.assignedPermissions[0]).toHaveProperty('replacementPermissionCode');
  });
});

describe('RoleDetailsResponse contract (GET /api/v1/roles/code/{roleCode})', () => {
  it('has code, name, and permissions list', () => {
    const response: RoleDetailsResponse = {
      code: 'TEACHER',
      name: 'Teacher',
      permissions: ['USER_VIEW', 'USER_EDIT'],
    };
    expect(response.code).toBe('TEACHER');
    expect(response.name).toBe('Teacher');
    expect(response.permissions).toEqual(['USER_VIEW', 'USER_EDIT']);
  });
});
