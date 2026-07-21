import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function useCurriculumFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const searchParam = searchParams.get('search') ?? '';
  const gradeParam = searchParams.get('gradeLevelId') ?? '';
  const subjectParam = searchParams.get('subjectId') ?? '';
  const activeParam = searchParams.get('active') ?? '';
  const pageParam = Math.max(0, Number(searchParams.get('page')) || 0);

  const [search, setSearch] = useState(searchParam);
  const [gradeLevelId, setGradeLevelIdRaw] = useState(gradeParam ? Number(gradeParam) : null);
  const [subjectId, setSubjectIdRaw] = useState(subjectParam ? Number(subjectParam) : null);
  const [active, setActiveRaw] = useState(activeParam === '' ? null : activeParam === 'true');
  const [page, setPageRaw] = useState(pageParam);

  const debouncedSearch = useDebounce(search, 500);

  const setPage = useCallback((p: number) => {
    setPageRaw(p);
  }, []);

  const setGradeLevelId = useCallback((value: number | null) => {
    setGradeLevelIdRaw(value);
    setPageRaw(0);
  }, []);

  const setSubjectId = useCallback((value: number | null) => {
    setSubjectIdRaw(value);
    setPageRaw(0);
  }, []);

  const setActive = useCallback((value: boolean | null) => {
    setActiveRaw(value);
    setPageRaw(0);
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setPageRaw(0);
  }, []);

  const filters = useMemo(() => ({
    search: debouncedSearch || undefined,
    gradeLevelId,
    subjectId,
    active,
    page,
    size: 20,
  }), [debouncedSearch, gradeLevelId, subjectId, active, page]);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (gradeLevelId != null) params.gradeLevelId = String(gradeLevelId);
    if (subjectId != null) params.subjectId = String(subjectId);
    if (active != null) params.active = String(active);
    if (page > 0) params.page = String(page);
    params.size = '20';

    const currentSearch = window.location.search;
    const newSearch = new URLSearchParams(params).toString();
    if (currentSearch !== (newSearch ? `?${newSearch}` : '')) {
      setSearchParams(params, { replace: true });
    }
  }, [debouncedSearch, gradeLevelId, subjectId, active, page, setSearchParams]);

  return {
    search,
    gradeLevelId,
    subjectId,
    active,
    page,
    filters,
    setSearch: handleSearchChange,
    setGradeLevelId,
    setSubjectId,
    setActive,
    setPage,
  };
}
