/**
 * File admission rules: which workspace files may be read at all.
 *
 * The policy is a whitelist (text-ish source and documentation files) plus two
 * hard exclusions: secret-bearing files and build/dependency directories. A
 * whitelist keeps binaries, media, and lock files out without maintaining a
 * blacklist for every artifact type.
 *
 * @module schoolpoint-context-builder/src/files
 */

/** Extensions admitted for reading. */
export const TEXT_EXT = new Set([
  'java', 'kt', 'kts', 'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs',
  'json', 'md', 'markdown', 'sql', 'yml', 'yaml', 'xml',
  'html', 'css', 'scss', 'less', 'properties', 'gradle',
  'sh', 'bash', 'ps1', 'bat', 'cmd', 'py', 'txt', 'toml',
  'ini', 'conf', 'graphql', 'gql', 'csv',
])

/** Exact file names never read, even when their extension is admitted. */
const EXCLUDED_NAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'npm-shrinkwrap.json',
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  '.DS_Store',
])

/** Names that always carry credentials or runtime secrets. */
const SECRET_NAMES = new Set([
  '.env',
  '.npmrc',
  '.pypirc',
  '.netrc',
  '.pgpass',
])

const SECRET_NAME_PATTERNS = [
  /^\.env(?:\.|$)/iu,
  /^id_(?:rsa|dsa|ecdsa|ed25519)(?:\.|$)/iu,
  /^application(?:-[^/]+)?\.(?:ya?ml|properties)$/iu,
  /^(?:docker-)?compose(?:\.[^/]+)?\.ya?ml$/iu,
  /(?:^|[-_.])credentials?\.(?:json|ya?ml|properties|txt|xml)$/iu,
  /(?:^|[-_.])secrets?\.(?:json|ya?ml|properties|txt|xml)$/iu,
]

/** Extensions that are always secret material. */
const SECRET_EXT = new Set(['pem', 'key', 'p12', 'pfx', 'jks', 'keystore', 'der', 'gpg', 'kdbx'])

/**
 * Whether a basename names credential material and must never be read.
 * @param {string} name - file basename.
 * @returns {boolean}
 */
export function isSecretFile(name) {
  const lower = name.toLowerCase()
  if (SECRET_NAMES.has(lower)) return true
  if (SECRET_NAME_PATTERNS.some(pattern => pattern.test(name))) return true
  const dot = lower.lastIndexOf('.')
  if (dot > 0 && SECRET_EXT.has(lower.slice(dot + 1))) return true
  return false
}

/**
 * Whether a directory name is excluded from the walk.
 * @param {string} name
 * @param {readonly string[]} ignoreDirs
 * @returns {boolean}
 */
export function isIgnoredDir(name, ignoreDirs) {
  if (ignoreDirs.includes(name)) return true
  return name.startsWith('.git')
}

/**
 * Decide whether a walked file may be read.
 * @param {{name: string, size: number}} entry
 * @param {{maxFileBytes: number}} config
 * @returns {{ok: true} | {ok: false, reason: 'secret'|'unsupported'|'too-large'}}
 */
export function classifyFile(entry, config) {
  const name = entry.name
  if (isSecretFile(name)) return { ok: false, reason: 'secret' }
  const lower = name.toLowerCase()
  if (EXCLUDED_NAMES.has(lower) || lower.endsWith('.min.js') || lower.endsWith('.map')) {
    return { ok: false, reason: 'unsupported' }
  }
  const dot = lower.lastIndexOf('.')
  if (dot <= 0) return { ok: false, reason: 'unsupported' }
  if (!TEXT_EXT.has(lower.slice(dot + 1))) return { ok: false, reason: 'unsupported' }
  if (entry.size > config.maxFileBytes) return { ok: false, reason: 'too-large' }
  return { ok: true }
}

/**
 * Area label used in the report, derived from a workspace-relative path.
 * @param {string} rel - POSIX-style relative path.
 * @returns {string}
 */
export function areaOf(rel) {
  const parts = rel.split('/')
  if (parts.includes('db') && parts.includes('migration')) return 'db/migration'
  if (parts[0] === 'backend') {
    const anchor = parts.indexOf('schoolpoint')
    if (anchor >= 0 && parts[anchor + 1] !== undefined) return `backend/${parts[anchor + 1]}`
    return 'backend'
  }
  if (parts[0] === 'frontend') {
    const anchor = parts.indexOf('features')
    if (anchor >= 0 && parts[anchor + 1] !== undefined) return `frontend/${parts[anchor + 1]}`
    return 'frontend'
  }
  if (parts[0] === 'docs') return parts[1] === 'ai' ? 'docs/ai' : 'docs'
  return parts[0] ?? 'workspace'
}
