import React, { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ForbiddenError } from '../../shared/api/errors/ForbiddenError';
import { AuthProvider } from './AuthProvider';
import { ContextProvider } from '../../shared/context/ContextProvider';
import { AcademicContextProvider } from '../../shared/context/academic/AcademicContextProvider';
import { SettingsProvider } from './SettingsProvider';
import { ThemeProvider } from './ThemeProvider';
import { LanguageProvider } from './LanguageProvider';
import { NotifierProvider } from './NotifierProvider';
import { ForbiddenHandler } from './ForbiddenHandler';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ForbiddenError) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
    },
  },
});

interface AppProvidersProps {
  children: ReactNode;
}

export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => {
  return (
  <QueryClientProvider client={queryClient}>
    <NotifierProvider>
      <AuthProvider>
        <ContextProvider>
          <AcademicContextProvider>
          <SettingsProvider>
            <LanguageProvider>
              <ThemeProvider>
                {children}
                <ForbiddenHandler />
              </ThemeProvider>
            </LanguageProvider>
          </SettingsProvider>
          </AcademicContextProvider>
        </ContextProvider>
      </AuthProvider>
    </NotifierProvider>
  </QueryClientProvider>
  );
};