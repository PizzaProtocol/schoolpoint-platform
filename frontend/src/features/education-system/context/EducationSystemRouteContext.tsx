import React, { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import type { EducationSystem } from '../../reference/education-systems/types/educationSystem';
import { useEducationSystemDetails } from '../../reference/education-systems/hooks/useEducationSystems';
import { setActiveEducationSystemId } from '../../../shared/api/axios-client';

interface EducationSystemRouteContextValue {
  educationSystemId: number | null;
  educationSystem: EducationSystem | null;
  isLoading: boolean;
  isError: boolean;
}

const EducationSystemRouteContext = createContext<EducationSystemRouteContextValue | undefined>(undefined);

export const EducationSystemRouteProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { educationSystemId: idParam } = useParams<{ educationSystemId: string }>();
  const educationSystemId = idParam ? Number(idParam) : null;

  const { data: educationSystem, isLoading, isError } = useEducationSystemDetails(educationSystemId);

  useEffect(() => {
    setActiveEducationSystemId(educationSystemId);
    return () => setActiveEducationSystemId(null);
  }, [educationSystemId]);

  const value = useMemo<EducationSystemRouteContextValue>(
    () => ({ educationSystemId, educationSystem: educationSystem ?? null, isLoading, isError }),
    [educationSystemId, educationSystem, isLoading, isError],
  );

  return (
    <EducationSystemRouteContext.Provider value={value}>
      {children}
    </EducationSystemRouteContext.Provider>
  );
};

export const useEducationSystemRoute = (): EducationSystemRouteContextValue => {
  const ctx = useContext(EducationSystemRouteContext);
  if (!ctx) {
    throw new Error('useEducationSystemRoute must be used within an EducationSystemRouteProvider');
  }
  return ctx;
};