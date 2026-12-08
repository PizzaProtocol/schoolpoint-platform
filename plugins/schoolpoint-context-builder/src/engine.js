/**
 * Context assembly: the single entry point behind the `schoolpoint_context` tool.
 *
 * The pipeline is deliberately linear and bounded:
 * analyze task → walk configured roots → rank paths → open a shortlist →
 * select files → collect related paths → digest AGENTS.md → redact → fit budget.
 *
 * When no file matches reliably, the bundle reports that instead of guessing;
 * a guessed dependency would be worse than an explicit "not determined".
 *
 * @module schoolpoint-context-builder/src/engine
 */

import { normalizeConfig } from './config.js'
import { areaOf, classifyFile } from './files.js'
import { readConstraints } from './constraints.js'
import { findRelated } from './relations.js'
import { renderReport } from './report.js'
import { rankByPath, selectFiles } from './score.js'
import { redact } from './secrets.js'
import { identifiers, tokenize } from './tokenize.js'
import { walkWorkspace } from './walk.js'

const MAX_TASK_ANALYSIS_CHARS = 8000
const MAX_WARNINGS = 12

/**
 * Validate and normalize the optional explicit focus paths.
 * @param {unknown} paths
 * @returns {string[]}
 */
export function normalizeFocusPaths(paths) {
  if (paths === undefined) return []
  if (!Array.isArray(paths)) throw new Error('schoolpoint-context-builder: paths must be an array of strings')
  const out = []
  for (const value of paths) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new Error('schoolpoint-context-builder: every paths entry must be a non-empty string')
    }
    const normalized = value.trim().replace(/\\/gu, '/').replace(/^\.\//u, '').replace(/\/+$/u, '')
    if (normalized === '' || normalized.startsWith('/') || /^[A-Za-z]:/u.test(normalized) || normalized.split('/').includes('..')) {
      throw new Error(`schoolpoint-context-builder: paths entry must stay inside the workspace: ${value}`)
    }
    out.push(normalized)
  }
  return out
}

function buildReason(item) {
  const parts = []
  const focus = item.matched.filter(token => token.startsWith('focus:')).map(token => token.slice(6))
  const terms = item.matched.filter(token => !token.startsWith('focus:'))
  if (focus.length > 0) parts.push(`explicit focus: ${focus[0]}`)
  if (terms.length > 0) parts.push(`terms: ${terms.slice(0, 6).join(', ')}`)
  parts.push(`area: ${item.entry.area}`)
  return parts.join('; ')
}

async function addFocusFiles({ fs, signal, cwd, cwdTarget, config, focusPaths, walk, warnings }) {
  for (const focus of focusPaths) {
    if (walk.byRel.has(focus)) continue
    let target
    try {
      target = await fs.resolve(focus, { cwd, signal })
    } catch {
      warnings.push(`focus path not found: ${focus}`)
      continue
    }
    if (!fs.contains(cwdTarget, target)) {
      warnings.push(`focus path is outside the workspace: ${focus}`)
      continue
    }
    const info = await fs.stat(target, signal)
    if (info === undefined || info.type !== 'file') {
      warnings.push(`focus path is not a file: ${focus}`)
      continue
    }
    const name = focus.split('/').pop() ?? focus
    const decision = classifyFile({ name, size: info.size ?? 0 }, config)
    if (!decision.ok) {
      warnings.push(`focus path excluded (${decision.reason}): ${focus}`)
      continue
    }
    const entry = { rel: focus, name, abs: fs.processPath(target), target, size: info.size ?? 0, area: areaOf(focus) }
    walk.entries.push(entry)
    walk.byRel.set(focus, entry)
  }
}

function fitBudget(value, maxChars) {
  value.limits.maxChars = maxChars
  let text = renderReport(value)
  let dropped = 0
  while (text.length > maxChars && value.files.length > 0) {
    value.files.pop()
    dropped += 1
    text = renderReport(value)
  }
  while (text.length > maxChars && value.related.length > 0) {
    value.related.pop()
    text = renderReport(value)
  }
  while (text.length > maxChars && value.constraints.length > 0) {
    value.constraints.pop()
    text = renderReport(value)
  }
  return { text, dropped }
}

function summarizeSkipped(stats) {
  const details = []
  if (stats.secretFiles > 0) details.push(`${stats.secretFiles} secret-like`)
  if (stats.unsupportedFiles > 0) details.push(`${stats.unsupportedFiles} unsupported`)
  if (stats.largeFiles > 0) details.push(`${stats.largeFiles} too large`)
  const suffix = details.length > 0 ? ` (${details.join(', ')})` : ''
  return `${stats.skipped} skipped${suffix}`
}

/**
 * Build one bounded context bundle.
 * @param {object} options
 * @param {object} options.fs - DSH filesystem service (`ctx.fs`).
 * @param {string} options.cwd - session workspace root.
 * @param {AbortSignal|undefined} options.signal
 * @param {string} options.task - the user's task text.
 * @param {unknown} [options.paths] - optional explicit workspace-relative focus paths.
 * @param {unknown} [options.config] - plugin config (defaults apply).
 * @returns {Promise<object>} the canonical value matching the tool output schema.
 */
export async function buildContext({ fs, cwd, signal, task, paths, config: rawConfig }) {
  const config = normalizeConfig(rawConfig)
  const warnings = []

  const cleanTask = typeof task === 'string' ? task.trim() : ''
  if (cleanTask === '') throw new Error('schoolpoint-context-builder: task must be a non-empty string')
  const analysisTask = cleanTask.slice(0, MAX_TASK_ANALYSIS_CHARS)
  if (cleanTask.length > MAX_TASK_ANALYSIS_CHARS) {
    warnings.push(`task was truncated to ${MAX_TASK_ANALYSIS_CHARS} characters for analysis`)
  }

  const tokens = tokenize(analysisTask)
  const ids = identifiers(analysisTask)
  const focusPaths = normalizeFocusPaths(paths)
  if (tokens.length === 0 && focusPaths.length === 0) {
    warnings.push('the task contains no searchable terms; only project constraints are reported')
  }

  let cwdTarget
  try {
    cwdTarget = await fs.resolve(cwd, { cwd, signal })
  } catch {
    throw new Error(`schoolpoint-context-builder: cannot resolve the workspace directory: ${cwd}`)
  }

  const walk = await walkWorkspace({ fs, cwd, cwdTarget, config, signal, tokens })
  warnings.push(...walk.warnings)
  await addFocusFiles({ fs, signal, cwd, cwdTarget, config, focusPaths, walk, warnings })

  const stats = { readFiles: 0, unreadableFiles: 0, largeFiles: 0, unsupportedFiles: 0 }
  let selected = []
  if (walk.entries.length > 0 && (tokens.length > 0 || focusPaths.length > 0)) {
    const ranked = rankByPath({ entries: walk.entries, tokens, identifiers: ids, focusPaths })
    selected = await selectFiles({ fs, signal, config, ranked, tokens, identifiers: ids, stats })
  }
  if (walk.entries.length === 0) {
    warnings.push('the workspace scan found no readable files in the configured roots')
  } else if (selected.length === 0 && (tokens.length > 0 || focusPaths.length > 0)) {
    warnings.push('no file matched the task terms reliably; no file was guessed in')
  }

  let redactions = 0
  const files = selected.map((item) => {
    const snippets = item.snippets.map((snippet) => {
      const result = redact(snippet.text)
      redactions += result.redactions
      return { line: snippet.line, text: result.text }
    })
    return { path: item.entry.rel, score: Math.round(item.score), reason: buildReason(item), snippets }
  })

  const related = findRelated({ selected, byRel: walk.byRel, config })

  const constraints = (await readConstraints({ fs, signal, config, cwd, cwdTarget, tokens, warnings }))
    .map((section) => {
      const result = redact(section.text)
      redactions += result.redactions
      return { heading: section.heading, text: result.text }
    })

  const areaMap = new Map()
  for (const item of selected) {
    const area = item.entry.area
    const record = areaMap.get(area) ?? { name: area, count: 0, matches: new Set() }
    record.count += 1
    for (const match of item.matched) {
      if (!match.startsWith('focus:')) record.matches.add(match)
    }
    areaMap.set(area, record)
  }
  const areas = [...areaMap.values()]
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))
    .slice(0, 6)
    .map(record => ({ name: record.name, matches: [...record.matches].slice(0, 5) }))

  const value = {
    task: cleanTask.slice(0, 300),
    areas,
    files,
    related,
    constraints,
    limits: {
      scannedFiles: walk.stats.scanned,
      readFiles: stats.readFiles,
      maxDepth: config.maxDepth,
      maxChars: config.maxChars,
      chars: 0,
      truncated: walk.stats.truncated,
      redactions,
      skipped: summarizeSkipped(walk.stats),
    },
    warnings: [...new Set(warnings)].slice(0, MAX_WARNINGS),
  }

  const fitted = fitBudget(value, config.maxChars)
  const text = fitted.text
  const truncated = value.limits.truncated || fitted.dropped > 0 || text.includes('report truncated to')
  value.limits.truncated = truncated
  value.limits.chars = text.length
  return value
}
