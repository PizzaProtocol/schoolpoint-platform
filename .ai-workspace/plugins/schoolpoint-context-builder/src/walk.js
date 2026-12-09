/**
 * Bounded workspace walk over the DSH filesystem service.
 *
 * Every access goes through `ctx.fs`, so the deployment's sandbox and path
 * rules apply; the walk additionally rejects any target the backend reports
 * outside the session workspace. Limits (roots, depth, file count, size) are
 * enforced before reading, so the plugin never opens the repository wholesale.
 *
 * Directory children are visited in relevance order: subtrees whose names match
 * the task terms are explored first, so a small scan budget lands on the module
 * the task is about rather than on alphabetical neighbours.
 *
 * @module schoolpoint-context-builder/src/walk
 */

import { areaOf, classifyFile, isIgnoredDir } from './files.js'
import { matchToken, splitWords } from './tokenize.js'

/**
 * @typedef {object} WorkspaceEntry
 * @property {string} rel - workspace-relative POSIX path.
 * @property {string} name - basename.
 * @property {string} abs - backend display path.
 * @property {unknown} target - resolved filesystem target.
 * @property {number} size - byte size when known.
 * @property {string} area - report area label.
 */

function normalizeRoot(root) {
  return String(root).replace(/\\/gu, '/').replace(/^\.\//u, '').replace(/\/+$/u, '')
}

function relevanceOf(name, tokens) {
  if (tokens.length === 0) return 0
  const words = splitWords(name)
  let score = 0
  for (const token of tokens) {
    if (words.some(word => matchToken(token, word))) score += 1
  }
  return score
}

/**
 * Walk the configured roots.
 * @param {object} options
 * @param {{resolve:Function, stat:Function, listDir:Function, processPath:Function, contains:Function}} options.fs
 * @param {string} options.cwd - session workspace root.
 * @param {unknown} options.cwdTarget - resolved workspace root target.
 * @param {ReturnType<import('./config.js').normalizeConfig>} options.config
 * @param {AbortSignal|undefined} options.signal
 * @param {string[]} [options.tokens] - task terms used to order subtrees.
 * @returns {Promise<{entries: WorkspaceEntry[], byRel: Map<string, WorkspaceEntry>, roots: string[], stats: object, warnings: string[]}>}
 */
export async function walkWorkspace({ fs, cwd, cwdTarget, config, signal, tokens = [] }) {
  const stats = {
    scanned: 0,
    skipped: 0,
    secretFiles: 0,
    unsupportedFiles: 0,
    largeFiles: 0,
    unreadableDirs: 0,
    depthLimited: false,
    truncated: false,
  }
  const warnings = []
  const entries = []
  const byRel = new Map()
  const seenTargets = new Set()
  const roots = []
  const missingRoots = []
  const perRootCap = Math.max(300, Math.floor(config.maxScanFiles / 2))
  const traversalCap = config.maxScanFiles * 4

  async function visit(target, relDir, depth, budget) {
    if (budget.used >= perRootCap || entries.length >= config.maxScanFiles) return
    const key = fs.processPath(target)
    if (seenTargets.has(key)) return
    seenTargets.add(key)

    let children
    try {
      children = await fs.listDir(target, signal)
    } catch {
      stats.unreadableDirs += 1
      return
    }
    children.sort((left, right) => {
      const delta = relevanceOf(right.name, tokens) - relevanceOf(left.name, tokens)
      return delta !== 0 ? delta : left.name.localeCompare(right.name)
    })

    for (const child of children) {
      if (budget.used >= perRootCap || entries.length >= config.maxScanFiles) return
      if (stats.scanned >= traversalCap) {
        stats.truncated = true
        return
      }
      if (signal?.aborted === true) throw new Error('schoolpoint-context-builder: aborted')
      const rel = relDir === '' ? child.name : `${relDir}/${child.name}`

      if (child.type === 'directory') {
        if (isIgnoredDir(child.name, config.ignoreDirs)) {
          stats.skipped += 1
          continue
        }
        if (depth + 1 > config.maxDepth) {
          stats.skipped += 1
          stats.depthLimited = true
          continue
        }
        await visit(child.target, rel, depth + 1, budget)
        continue
      }

      if (child.type !== 'file') {
        stats.skipped += 1
        continue
      }

      stats.scanned += 1
      const decision = classifyFile({ name: child.name, size: child.size ?? 0 }, config)
      if (!decision.ok) {
        stats.skipped += 1
        if (decision.reason === 'secret') stats.secretFiles += 1
        else if (decision.reason === 'too-large') stats.largeFiles += 1
        else stats.unsupportedFiles += 1
        continue
      }
      if (!fs.contains(cwdTarget, child.target)) {
        stats.skipped += 1
        warnings.push(`skipped a file that resolved outside the workspace: ${rel}`)
        continue
      }

      entries.push({
        rel,
        name: child.name,
        abs: fs.processPath(child.target),
        target: child.target,
        size: child.size ?? 0,
        area: areaOf(rel),
      })
      byRel.set(rel, entries[entries.length - 1])
      budget.used += 1
    }
  }

  for (const rawRoot of config.roots) {
    if (entries.length >= config.maxScanFiles) {
      stats.truncated = true
      break
    }
    const root = normalizeRoot(rawRoot)
    if (root === '' || root.split('/').includes('..')) {
      warnings.push(`skipped a root with an unsafe path: ${rawRoot}`)
      continue
    }
    let target
    try {
      target = await fs.resolve(root, { cwd, signal })
    } catch {
      missingRoots.push(root)
      continue
    }
    if (!fs.contains(cwdTarget, target)) {
      warnings.push(`root is outside the workspace: ${root}`)
      continue
    }
    let info
    try {
      info = await fs.stat(target, signal)
    } catch {
      info = undefined
    }
    if (info === undefined || info.type !== 'directory') {
      missingRoots.push(root)
      continue
    }
    roots.push(root)
    await visit(target, root, 0, { used: 0 })
  }

  if (missingRoots.length > 0) {
    const shown = missingRoots.slice(0, 3).join(', ')
    const rest = missingRoots.length > 3 ? ` (+${missingRoots.length - 3} more)` : ''
    warnings.push(`configured roots not found: ${shown}${rest}`)
  }
  if (entries.length >= config.maxScanFiles) {
    stats.truncated = true
    warnings.push(`scan stopped at the maxScanFiles limit of ${config.maxScanFiles}`)
  }
  if (stats.depthLimited) {
    warnings.push(`some directories were skipped at the maxDepth limit of ${config.maxDepth}`)
  }

  return { entries, byRel, roots, stats, warnings }
}
