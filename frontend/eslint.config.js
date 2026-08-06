import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', '.agents']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['src/features/**'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: 'axios',
          message: 'Use axiosClient from shared/api/axios-client instead of direct axios imports. See developerApi.ts for the only allowed exception.',
          allowTypeImports: true,
        }],
      }],
    },
  },
  {
    files: ['src/features/content-studio/**'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: 'axios',
          message: 'Use axiosClient from shared/api/axios-client instead of direct axios imports. See developerApi.ts for the only allowed exception.',
          allowTypeImports: true,
        }],
        patterns: [
          {
            regex: '(^|[\\\\/])platform-administration[\\\\/]',
            message: 'content-studio must not import platform-administration (bounded context boundary, see docs/content-studio/stage3-frontend-migration-plan.md).',
          },
          {
            regex: '(^|[\\\\/])features[\\\\/]assessment[\\\\/]',
            message: 'content-studio must not import assessment (dependency direction: assessment -> content-studio).',
          },
        ],
      }],
    },
  },
  {
    files: ['src/features/platform-administration/**'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: 'axios',
          message: 'Use axiosClient from shared/api/axios-client instead of direct axios imports. See developerApi.ts for the only allowed exception.',
          allowTypeImports: true,
        }],
        patterns: [
          {
            regex: '(^|[\\\\/])content-studio[\\\\/]',
            message: 'platform-administration must not import content-studio (bounded context boundary, see docs/content-studio/stage3-frontend-migration-plan.md).',
          },
          {
            regex: '(^|[\\\\/])features[\\\\/]assessment[\\\\/]',
            message: 'platform-administration must not import assessment (dependency direction: assessment -> platform-administration).',
          },
        ],
      }],
    },
  },
  {
    files: ['src/features/assessment/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            regex: '(^|[\\\\/])platform-administration[\\\\/]',
            message: 'assessment must not import platform-administration (use Academic Context for lookup; see Stage 3.6).',
          },
        ],
      }],
    },
  },
  {
    files: ['src/shared/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            regex: '(^|[\\\\/])features[\\\\/]',
            message: 'shared must not import from features/ (dependencies are injected; legacy exception: shared/context/academic depends on features/account for persistence).',
          },
        ],
      }],
    },
  },
  {
    files: [
      'src/shared/curriculum/**',
      'src/shared/context/academic/**',
      'src/shared/navigation/**',
      'src/shared/audit/**',
      'src/shared/utils/theme-mapper.ts',
      'src/shared/utils/preferences-mapper.ts',
    ],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/features/platform-administration/programs/pages/CurriculumTopicsTab.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: 'axios',
          message: 'Use axiosClient from shared/api/axios-client instead of direct axios imports.',
          allowTypeImports: true,
        }],
        patterns: [
          {
            regex: '(^|[\\\\/])content-studio[\\\\/](?!topics[\\\\/]components[\\\\/]TopicSection)',
            message: 'platform-administration must not import content-studio (except public API: TopicSection).',
          },
          {
            regex: '(^|[\\\\/])features[\\\\/]assessment[\\\\/]',
            message: 'platform-administration must not import assessment.',
          },
        ],
      }],
    },
  },
])
