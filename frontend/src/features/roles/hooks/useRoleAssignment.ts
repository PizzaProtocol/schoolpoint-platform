import { useState, useCallback, useRef, useEffect } from 'react';
import {
  roleAssignmentApi,
  type RoleAssignmentResponse,
  type RoleDetailsResponse,
  type UserSearchResult,
} from '../api/roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';

export interface RoleAssignmentState {
  searchQuery: string;
  searchResults: UserSearchResult[];
  searchLoading: boolean;
  searchError: string | null;
  selectedUser: UserSearchResult | null;
  assignmentData: RoleAssignmentResponse | null;
  assignmentLoading: boolean;
  assignmentError: string | null;
  roleDetails: RoleDetailsResponse | null;
  roleDetailsLoading: boolean;
  selectedRoleCode: RoleCode | null;
  actionLoading: boolean;
  confirmDialog: {
    open: boolean;
    roleName: string;
    roleCode: RoleCode;
  } | null;
}

export const useRoleAssignment = () => {
  const [state, setState] = useState<RoleAssignmentState>({
    searchQuery: '',
    searchResults: [],
    searchLoading: false,
    searchError: null,
    selectedUser: null,
    assignmentData: null,
    assignmentLoading: false,
    assignmentError: null,
    roleDetails: null,
    roleDetailsLoading: false,
    selectedRoleCode: null,
    actionLoading: false,
    confirmDialog: null,
  });

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const initialLoadRef = useRef(false);

  useEffect(() => {
    if (initialLoadRef.current) return;
    initialLoadRef.current = true;

    const controller = new AbortController();
    setState(prev => ({ ...prev, searchLoading: true }));

    roleAssignmentApi.listUsers(0, 20, controller.signal)
      .then((response) => {
        setState(prev => ({
          ...prev,
          searchResults: response.content,
          searchLoading: false,
          searchError: response.content.length === 0 ? 'roleAssignment.noResults' : null,
        }));
      })
      .catch(() => {
        setState(prev => ({ ...prev, searchLoading: false }));
      });

    return () => controller.abort();
  }, []);

  const setSearchQuery = useCallback((query: string) => {
    setState(prev => ({ ...prev, searchQuery: query }));
  }, []);

  const searchUsers = useCallback(async (query: string) => {
    if (!query.trim()) {
      setState(prev => ({ ...prev, searchResults: [], searchLoading: false, searchError: null }));
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState(prev => ({ ...prev, searchLoading: true, searchError: null }));

    try {
      const response = await roleAssignmentApi.searchUsers(query.trim(), 0, 10, controller.signal);
      setState(prev => ({
        ...prev,
        searchResults: response.content,
        searchLoading: false,
        searchError: response.content.length === 0 ? 'roleAssignment.noResults' : null,
      }));
    } catch (err) {
      if ((err as { name?: string })?.name === 'CanceledError') return;
      setState(prev => ({
        ...prev,
        searchResults: [],
        searchLoading: false,
        searchError: 'roleAssignment.searchError',
      }));
    }
  }, []);

  const isNumeric = (v: string): boolean => /^\d+$/.test(v.trim());

  const onSearchChange = useCallback((query: string) => {
    setSearchQuery(query);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    const trimmed = query.trim();

    if (trimmed.length > 0 && isNumeric(trimmed)) {
      searchUsers(trimmed);
      return;
    }

    if (trimmed.length >= 3) {
      searchTimerRef.current = setTimeout(() => searchUsers(trimmed), 400);
    }
  }, [setSearchQuery, searchUsers]);

  const selectUser = useCallback(async (user: UserSearchResult) => {
    setState(prev => ({
      ...prev,
      selectedUser: user,
      assignmentData: null,
      assignmentLoading: true,
      assignmentError: null,
      roleDetails: null,
      selectedRoleCode: null,
    }));

    try {
      const assignment = await roleAssignmentApi.getRoleAssignment(user.id);
      setState(prev => ({
        ...prev,
        assignmentData: assignment,
        assignmentLoading: false,
      }));
    } catch {
      setState(prev => ({
        ...prev,
        assignmentLoading: false,
        assignmentError: 'roleAssignment.loadFailed',
      }));
    }
  }, []);

  const selectRole = useCallback((roleCode: RoleCode | null) => {
    setState(prev => ({ ...prev, selectedRoleCode: roleCode }));
  }, []);

  const loadRoleDetails = useCallback(async (roleCode: RoleCode) => {
    setState(prev => ({ ...prev, roleDetailsLoading: true }));
    try {
      const details = await roleAssignmentApi.getRoleDetails(roleCode);
      setState(prev => ({ ...prev, roleDetails: details, roleDetailsLoading: false }));
    } catch {
      setState(prev => ({ ...prev, roleDetailsLoading: false }));
    }
  }, []);

  const openConfirmDialog = useCallback((
    roleName: string,
    roleCode: RoleCode,
  ) => {
    setState(prev => ({
      ...prev,
      confirmDialog: { open: true, roleName, roleCode },
    }));
  }, []);

  const closeConfirmDialog = useCallback(() => {
    setState(prev => ({ ...prev, confirmDialog: null }));
  }, []);

  const executeAssign = useCallback(async (userId: number, roleCode: RoleCode) => {
    setState(prev => ({ ...prev, actionLoading: true }));
    try {
      await roleAssignmentApi.assignRole(userId, roleCode);
      const assignment = await roleAssignmentApi.getRoleAssignment(userId);
      setState(prev => ({
        ...prev,
        assignmentData: assignment,
        actionLoading: false,
        confirmDialog: null,
        selectedRoleCode: null,
      }));
      return { success: true };
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setState(prev => ({
        ...prev,
        actionLoading: false,
        confirmDialog: null,
      }));
      return { success: false, message };
    }
  }, []);

  return {
    state,
    onSearchChange,
    selectUser,
    selectRole,
    loadRoleDetails,
    openConfirmDialog,
    closeConfirmDialog,
    executeAssign,
  };
};

export type { RoleCode };
