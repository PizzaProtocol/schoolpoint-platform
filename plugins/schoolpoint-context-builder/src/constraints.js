/**
 * AGENTS.md digest: only the sections that govern the current task.
 *
 * The file is large and mostly workflow prose, so the digest keeps the four
 * always-applicable sections (workflow, security, change rules, hierarchy of
 * truth) plus any heading whose words match the task. Bodies are bounded, and
 * the caller applies the overall constraint budget.
 *
 * @module schoolpoint-context-builder/src/constraints
 */

import { matchToken, splitWords } from './tokenize.js'

const ALWAYS_INCLUDED = [
  'mandatory workflow',
  'critical security rules',
  'code change rules',
  'hierarchy of truth',
]

const MAX_SECTION_CHARS = 900
const MAX_SECTIONS = 6

function parseSections(text) {
  const lines = text.split(/\r?\n/u)
  const sections = []
  let current
  for (const line of lines) {
    const heading = /^##\s+(.+?)\s*$/u.exec(line)
    if (heading !== null) {
      current = { heading: heading[1], body: [] }
      sections.push(current)
      continue
    }
    if (current !== undefined) current.body.push(line)
  }
  return sections
    .map(section => ({ heading: section.heading, body: section.body.join('\n').trim() }))
    .filter(section => section.body !== '')
}

function trimBody(body, budget) {
  const text = body.trim()
  if (text.length <= budget) return text
  const cut = text.slice(0, Math.max(0, budget - 1))
  const lastBreak = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '))
  const keep = lastBreak > budget * 0.5 ? cut.slice(0, lastBreak) : cut
  return `${keep.trimEnd()}…`
}

/**
 * Read and select the applicable project-instruction sections.
 * @param {object} options
 * @param {object} options.fs
 * @param {AbortSignal|undefined} options.signal
 * @param {ReturnType<import('./config.js').normalizeConfig>} options.config
 * @param {string} options.cwd
 * @param {unknown} options.cwdTarget
 * @param {string[]} options.tokens
 * @param {string[]} options.warnings - mutated list.
 * @returns {Promise<Array<{heading: string, text: string}>>}
 */
export async function readConstraints({ fs, signal, config, cwd, cwdTarget, tokens, warnings }) {
  const label = config.agentGuidelines
  let target
  try {
    target = await fs.resolve(label, { cwd, signal })
  } catch {
    warnings.push(`project instructions not found: ${label}`)
    return []
  }
  if (!fs.contains(cwdTarget, target)) {
    warnings.push(`project instructions resolve outside the workspace: ${label}`)
    return []
  }
  let info
  try {
    info = await fs.stat(target, signal)
  } catch {
    info = undefined
  }
  if (info === undefined || info.type !== 'file') {
    warnings.push(`project instructions not found: ${label}`)
    return []
  }
  let text
  try {
    text = await fs.readText(target, signal)
  } catch {
    warnings.push(`project instructions could not be read: ${label}`)
    return []
  }

  const sections = parseSections(text)
  if (sections.length === 0) {
    return [{ heading: `${label} (excerpt)`, text: trimBody(text, config.maxConstraintChars) }]
  }

  const chosen = []
  const used = new Set()
  for (const wanted of ALWAYS_INCLUDED) {
    const section = sections.find(candidate => candidate.heading.toLowerCase() === wanted)
    if (section !== undefined) {
      chosen.push(section)
      used.add(section.heading)
    }
  }
  for (const section of sections) {
    if (chosen.length >= MAX_SECTIONS) break
    if (used.has(section.heading)) continue
    const words = splitWords(section.heading)
    const relevant = words.some(word => tokens.some(token => matchToken(token, word)))
    if (!relevant) continue
    chosen.push(section)
    used.add(section.heading)
  }

  const out = []
  let usedChars = 0
  for (const section of chosen) {
    if (usedChars >= config.maxConstraintChars) break
    const budget = Math.min(MAX_SECTION_CHARS, config.maxConstraintChars - usedChars)
    const body = trimBody(section.body, budget)
    if (body === '') continue
    out.push({ heading: section.heading, text: body })
    usedChars += body.length + section.heading.length
  }
  return out
}
