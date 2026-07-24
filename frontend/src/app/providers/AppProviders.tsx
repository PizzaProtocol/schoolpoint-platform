import React, { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './AuthProvider';
import { ContextProvider } from '../../shared/context/ContextProvider';
import { SettingsProvider } from './SettingsProvider';
import { ThemeProvider } from './ThemeProvider';
import { LanguageProvider } from './LanguageProvider';
import { NotifierProvider } from './NotifierProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

interface AppProvidersProps {
  children: ReactNode;
}

export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => (
  <QueryClientProvider client={queryClient}>
    <NotifierProvider>
      <AuthProvider>
        <ContextProvider>
          <SettingsProvider>
            <LanguageProvider>
              <ThemeProvider>
                {children}
              </ThemeProvider>
            </LanguageProvider>
          </SettingsProvider>
        </ContextProvider>
      </AuthProvider>
    </NotifierProvider>
  </QueryClientProvider>
);