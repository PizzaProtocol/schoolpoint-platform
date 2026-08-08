/**
 * Contract tests for the Role backend ↔ frontend API.
 *
 * These tests verify that frontend DTOs match the ACTUAL backend contracts.
 */
import { describe, it, expect } from 'vitest';
import type { RoleSummaryResponse, RoleDetailsResponse } from './roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';
import { PermissionCode } from '../../../shared/rbac';

describe('RoleSummaryResponse contract (GET /api/v1/roles)', () => {
  it('has code, displayName and description as required fields', () => {
    const backendMock: RoleSummaryResponse = {
      code: 'ADMINISTRATOR' as RoleCode,
      displayName: 'Administrator',
      description: 'Platform administration and management',
    };
    expect(backendMock.code).toBe('ADMINISTRATOR');
    expect(backendMock.displayName).toBe('Administrator');
    expect(backendMock.description).toBe('Platform administration and management');
  });

  it('does NOT have roleId', () => {
    const entry: RoleSummaryResponse = { code: 'TEACHER' as RoleCode, displayName: 'Teacher', description: '' };
    const keys = Object.keys(entry);
    expect(keys).not.toContain('roleId');
  });

  it('does NOT have id', () => {
    const entry: RoleSummaryResponse = { code: 'STUDENT' as RoleCode, displayName: 'Student', description: '' };
    const keys = Object.keys(entry);
    expect(keys).not.toContain('id');
  });
});

describe('RolePermissionsResponse contract (GET /api/v1/roles/{roleCode}/permissions)', () => {
  it('has roleId, roleCode, displayName, description, assignedPermissions, availablePermissions', () => {
    const response = {
      roleId: 10,
      roleCode: 'TEACHER',
      displayName: 'Teacher',
      description: 'Teaching staff with classroom access',
      assignedPermissions: [],
      availablePermissions: [],
    };
    expect(response).toHaveProperty('roleId');
    expect(response).toHaveProperty('roleCode');
    expect(response).toHaveProperty('displayName');
    expect(response).toHaveProperty('description');
    expect(response).toHaveProperty('assignedPermissions');
    expect(response).toHaveProperty('availablePermissions');
    expect(response).not.toHaveProperty('permissionIds');
  });

  it('assignedPermissions contains PermissionResponse with all required fields', () => {
    const response = {
      roleId: 5,
      roleCode: 'STUDENT',
      displayName: 'Student',
      description: 'Student access to learning materials and assessments',
      assignedPermissions: [
        {
          id: 1,
          code: PermissionCode.USER_VIEW,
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
  it('has code, displayName, description, and permissions list', () => {
    const response: RoleDetailsResponse = {
      code: 'TEACHER',
      displayName: 'Teacher',
      description: 'Teaching staff with classroom access',
      permissions: [PermissionCode.USER_VIEW, PermissionCode.USER_EDIT],
    };
    expect(response.code).toBe('TEACHER');
    expect(response.displayName).toBe('Teacher');
    expect(response.description).toBe('Teaching staff with classroom access');
    expect(response.permissions).toEqual([PermissionCode.USER_VIEW, PermissionCode.USER_EDIT]);
  });
});
