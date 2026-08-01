import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounce } from '../../../../shared/hooks/useDebounce';

const PAGE_SIZE = 10;

export function useGradeLevelFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const educationSystemParam = searchParams.get('educationSystemId') ?? '';
  const activeParam = searchParams.get('active') ?? '';
  const pageParam = Number(searchParams.get('page')) || 1;

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(search, 500);

  useEffect(() => {
    const urlSearch = searchParams.get('search') ?? '';
    if (urlSearch !== debouncedSearch) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (debouncedSearch) next.set('search', debouncedSearch);
        else next.delete('search');
        next.delete('page');
        return next;
      }, { replace: true });
    }
  }, [debouncedSearch, searchParams, setSearchParams]);

  useEffect(() => {
    setSearch(searchParams.get('search') ?? '');
  }, [searchParams]);

  const setEducationSystemId = useCallback((value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set('educationSystemId', value);
      else next.delete('educationSystemId');
      next.delete('page');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const setIsActive = useCallback((value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set('active', value);
      else next.delete('active');
      next.delete('page');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const setPage = useCallback((page: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(page));
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const resetFilters = useCallback(() => {
    setSearch('');
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const filters = useMemo(() => ({
    name: debouncedSearch || undefined,
    isActive: activeParam === '' ? null : activeParam === 'true',
    educationSystemId: educationSystemParam ? Number(educationSystemParam) : undefined,
    page: pageParam,
    size: PAGE_SIZE,
  }), [debouncedSearch, activeParam, educationSystemParam, pageParam]);

  return {
    search,
    setSearch,
    educationSystemId: educationSystemParam,
    setEducationSystemId,
    isActive: activeParam,
    setIsActive,
    page: pageParam,
    setPage,
    resetFilters,
    filters,
  };
}
