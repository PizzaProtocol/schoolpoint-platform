/**
 * Plugin configuration: documented defaults and defensive normalization.
 *
 * The plugin deliberately exports no schemastery `Config`: a profile-installed
 * bundle cannot rely on `@deepseek-ai/schemastery` being resolvable from its own
 * location, and this plugin ships zero runtime imports so it loads in any
 * profile. Validation therefore happens here, with explicit messages.
 *
 * @module schoolpoint-context-builder/src/config
 */

/** Workspace subdirectories worth scanning by default, in priority order. */
export const DEFAULT_ROOTS = Object.freeze([
  'backend/src/main/java',
  'backend/src/test/java',
  'backend/src/main/resources/db/migration',
  'frontend/src',
  'docs/ai',
  'pdf-detector-service/app',
  'pdf-detector-service/tests',
  'pdf-detector-service/ml/training',
  'renderer-service/src',
  'renderer-service/scripts',
])

/** Directory names never descended into. */
export const DEFAULT_IGNORE_DIRS = Object.freeze([
  'node_modules',
  'target',
  'build',
  'dist',
  'out',
  'coverage',
  'htmlcov',
  '.git',
  '.idea',
  '.gradle',
  '.next',
  '.dsh',
  'tmp',
  'vendor',
  'bower_components',
  '.turbo',
  '.parcel-cache',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '.tox',
  'site-packages',
])

/** Defaults for every accepted key. */
export const DEFAULT_CONFIG = Object.freeze({
  /** Hard ceiling for the rendered report, in characters. */
  maxChars: 24000,
  /** Files kept, with excerpts, after scoring. */
  maxFiles: 8,
  /** Related (import/type) paths reported without excerpts. */
  maxRelated: 12,
  /** Files considered during the walk before scanning stops. */
  maxScanFiles: 5000,
  /** Directory levels below each root. */
  maxDepth: 14,
  /** Files larger than this many bytes are skipped. */
  maxFileBytes: 65536,
  /** Excerpt lines kept per selected file. */
  maxSnippetLines: 6,
  /** Total characters for the AGENTS.md digest. */
  maxConstraintChars: 3500,
  /** Project instruction file, relative to the workspace root. */
  agentGuidelines: 'AGENTS.md',
  /** Roots to scan, relative to the workspace root. */
  roots: DEFAULT_ROOTS,
  /** Directory names to ignore. */
  ignoreDirs: DEFAULT_IGNORE_DIRS,
})

/** Numeric keys with their accepted inclusive bounds. */
const NUMERIC_BOUNDS = {
  maxChars: [1000, 200000],
  maxFiles: [1, 50],
  maxRelated: [0, 100],
  maxScanFiles: [50, 20000],
  maxDepth: [1, 40],
  maxFileBytes: [1024, 4 * 1024 * 1024],
  maxSnippetLines: [1, 40],
  maxConstraintChars: [0, 20000],
}

function pluginError(message) {
  return new Error(`schoolpoint-context-builder: ${message}`)
}

function stringList(value, key) {
  if (!Array.isArray(value)) throw pluginError(`${key} must be an array of non-empty strings`)
  const out = []
  for (const item of value) {
    if (typeof item !== 'string' || item.trim() === '') {
      throw pluginError(`${key} must be an array of non-empty strings`)
    }
    out.push(item.trim())
  }
  return out
}

/**
 * Merge the loader row's `config` over the defaults and reject invalid values.
 * @param {unknown} raw - the row `config` object (may be undefined).
 * @returns {{maxChars:number,maxFiles:number,maxRelated:number,maxScanFiles:number,maxDepth:number,maxFileBytes:number,maxSnippetLines:number,maxConstraintChars:number,agentGuidelines:string,roots:string[],ignoreDirs:string[]}}
 */
export function normalizeConfig(raw) {
  if (raw !== undefined && (raw === null || typeof raw !== 'object' || Array.isArray(raw))) {
    throw pluginError('config must be an object')
  }
  const source = raw ?? {}
  const config = { ...DEFAULT_CONFIG, roots: [...DEFAULT_ROOTS], ignoreDirs: [...DEFAULT_IGNORE_DIRS] }
  for (const [key, [min, max]] of Object.entries(NUMERIC_BOUNDS)) {
    const value = source[key]
    if (value === undefined) continue
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      throw pluginError(`${key} must be an integer between ${min} and ${max}`)
    }
    config[key] = value
  }
  if (source.agentGuidelines !== undefined) {
    if (typeof source.agentGuidelines !== 'string' || source.agentGuidelines.trim() === '') {
      throw pluginError('agentGuidelines must be a non-empty string')
    }
    config.agentGuidelines = source.agentGuidelines.trim()
  }
  if (source.roots !== undefined) config.roots = stringList(source.roots, 'roots')
  if (source.ignoreDirs !== undefined) config.ignoreDirs = stringList(source.ignoreDirs, 'ignoreDirs')
  return config
}
