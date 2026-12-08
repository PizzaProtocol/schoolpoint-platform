/**
 * Related files: local imports and referenced types, reported as paths only.
 *
 * This is bounded symbol-level adjacency, not a full dependency graph: for
 * JavaScript/TypeScript it follows relative imports, for Java it follows
 * project imports and referenced class names, and everything is resolved
 * against the files already admitted by the walk.
 *
 * @module schoolpoint-context-builder/src/relations
 */

import { posix } from 'node:path'

const JS_LIKE = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])
const JS_IMPORT = /(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/gu
const JAVA_IMPORT = /^\s*import\s+(?:static\s+)?([\w.]+)\s*;/gmu
const JAVA_TYPE_USE = /\b[A-Z][A-Za-z0-9_]{2,}\b/gu
const PROJECT_PACKAGE_PREFIX = 'ru.ildar.schoolpoint'

function extensionOf(rel) {
  const dot = rel.lastIndexOf('.')
  return dot < 0 ? '' : rel.slice(dot)
}

function resolveJsSpec(fromRel, spec, byRel) {
  const base = posix.normalize(posix.join(posix.dirname(fromRel), spec))
  if (base.startsWith('..')) return undefined
  const candidates = [
    base,
    `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}.mjs`, `${base}.cjs`, `${base}.json`,
    `${base}/index.ts`, `${base}/index.tsx`, `${base}/index.js`,
  ]
  for (const candidate of candidates) {
    const entry = byRel.get(candidate)
    if (entry !== undefined) return entry
  }
  return undefined
}

/**
 * Collect related entries for the selected files.
 * @param {object} options
 * @param {Array<{entry: import('./walk.js').WorkspaceEntry, content: string}>} options.selected
 * @param {Map<string, import('./walk.js').WorkspaceEntry>} options.byRel
 * @param {ReturnType<import('./config.js').normalizeConfig>} options.config
 * @returns {Array<{path: string, kind: 'import'|'type'}>}
 */
export function findRelated({ selected, byRel, config }) {
  if (config.maxRelated === 0) return []

  const byBase = new Map()
  for (const entry of byRel.values()) {
    const key = entry.name.toLowerCase()
    if (!byBase.has(key)) byBase.set(key, entry)
  }

  const selectedRels = new Set(selected.map(item => item.entry.rel))
  const related = new Map()

  const add = (entry, kind) => {
    if (entry === undefined || related.size >= config.maxRelated) return
    if (selectedRels.has(entry.rel) || related.has(entry.rel)) return
    related.set(entry.rel, { path: entry.rel, kind })
  }

  for (const item of selected) {
    if (related.size >= config.maxRelated) break
    const rel = item.entry.rel

    if (JS_LIKE.has(extensionOf(rel))) {
      for (const match of item.content.matchAll(JS_IMPORT)) {
        if (related.size >= config.maxRelated) break
        add(resolveJsSpec(rel, match[1], byRel), 'import')
      }
    }

    if (rel.endsWith('.java')) {
      for (const match of item.content.matchAll(JAVA_IMPORT)) {
        if (related.size >= config.maxRelated) break
        const fqn = match[1]
        if (!fqn.startsWith(PROJECT_PACKAGE_PREFIX)) continue
        const simple = fqn.slice(fqn.lastIndexOf('.') + 1)
        add(byBase.get(`${simple.toLowerCase()}.java`), 'import')
      }
      for (const match of item.content.matchAll(JAVA_TYPE_USE)) {
        if (related.size >= config.maxRelated) break
        const simple = match[0]
        add(byBase.get(`${simple.toLowerCase()}.java`), 'type')
      }
    }
  }

  return [...related.values()]
}
