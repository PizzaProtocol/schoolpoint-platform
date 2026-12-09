/**
 * Candidate ranking: path relevance first, then bounded content inspection.
 *
 * Path scoring is cheap and runs over the whole (already bounded) walk. Only a
 * shortlist is opened, and inclusion still requires a real term hit in the
 * content or a strong path signal, so unrelated files are not guessed in.
 *
 * @module schoolpoint-context-builder/src/score
 */

import { matchToken, splitWords } from './tokenize.js'

const MAX_SNIPPET_CHARS = 400

function basenameWords(entry) {
  const dot = entry.name.lastIndexOf('.')
  return new Set(splitWords(dot > 0 ? entry.name.slice(0, dot) : entry.name))
}

function clip(text) {
  const normalized = text.replace(/\t/gu, '  ').trimEnd()
  if (normalized.length <= MAX_SNIPPET_CHARS) return normalized
  return `${normalized.slice(0, MAX_SNIPPET_CHARS - 3)}...`
}

function lineMatches(line, tokens, identifiers) {
  const lower = line.toLowerCase()
  for (const token of tokens) {
    if (token.length >= 3 && lower.includes(token)) return true
  }
  for (const identifier of identifiers) {
    if (lower.includes(identifier.toLowerCase())) return true
  }
  return false
}

function extractSnippets(content, tokens, identifiers, limit) {
  const lines = content.split(/\r?\n/u)
  const snippets = []
  for (let index = 0; index < lines.length && snippets.length < limit; index += 1) {
    const line = lines[index]
    if (line.trim() === '') continue
    if (!lineMatches(line, tokens, identifiers)) continue
    snippets.push({ line: index + 1, text: clip(line) })
  }
  if (snippets.length === 0) {
    for (let index = 0; index < lines.length && snippets.length < Math.min(3, limit); index += 1) {
      if (lines[index].trim() === '') continue
      snippets.push({ line: index + 1, text: clip(lines[index]) })
    }
  }
  return snippets
}

/**
 * Score every walked entry by its path against the task terms.
 * @param {object} options
 * @param {import('./walk.js').WorkspaceEntry[]} options.entries
 * @param {string[]} options.tokens
 * @param {string[]} options.identifiers
 * @param {string[]} options.focusPaths - normalized workspace-relative prefixes.
 * @returns {Array<{entry: import('./walk.js').WorkspaceEntry, score: number, matched: string[]}>}
 */
export function rankByPath({ entries, tokens, identifiers, focusPaths }) {
  const ranked = []
  for (const entry of entries) {
    const words = new Set(splitWords(entry.rel))
    const base = basenameWords(entry)
    let score = 0
    const matched = new Set()

    for (const token of tokens) {
      if (base.has(token)) {
        score += 6
        matched.add(token)
        continue
      }
      for (const word of words) {
        if (!matchToken(token, word)) continue
        score += word === token ? 4 : 1
        matched.add(token)
        break
      }
    }

    for (const identifier of identifiers) {
      const lower = identifier.toLowerCase()
      if (base.has(lower)) {
        score += 8
        matched.add(lower)
      } else if (words.has(lower)) {
        score += 4
        matched.add(lower)
      }
    }

    for (const focus of focusPaths) {
      if (entry.rel === focus || entry.rel.startsWith(`${focus}/`)) {
        score += 50
        matched.add(`focus:${focus}`)
      }
    }

    if (score > 0) ranked.push({ entry, score, matched: [...matched] })
  }
  ranked.sort((left, right) => right.score - left.score || left.entry.rel.localeCompare(right.entry.rel))
  return ranked
}

/**
 * Open a bounded shortlist, re-score by content, and keep the best files.
 * @param {object} options
 * @param {object} options.fs
 * @param {AbortSignal|undefined} options.signal
 * @param {ReturnType<import('./config.js').normalizeConfig>} options.config
 * @param {Array<{entry: import('./walk.js').WorkspaceEntry, score: number, matched: string[]}>} options.ranked
 * @param {string[]} options.tokens
 * @param {string[]} options.identifiers
 * @param {object} options.stats - mutated counters (`readFiles`, `unreadableFiles`, `largeFiles`).
 * @returns {Promise<Array<{entry: import('./walk.js').WorkspaceEntry, score: number, matched: string[], content: string, snippets: Array<{line:number,text:string}>}>>}
 */
export async function selectFiles({ fs, signal, config, ranked, tokens, identifiers, stats }) {
  const shortlist = ranked.slice(0, Math.max(config.maxFiles * 5, 30))
  const selected = []

  for (const candidate of shortlist) {
    if (signal?.aborted === true) throw new Error('schoolpoint-context-builder: aborted')
    let info
    try {
      info = await fs.stat(candidate.entry.target, signal)
    } catch {
      continue
    }
    if (info === undefined || info.type !== 'file') continue
    if (info.size !== undefined && info.size > config.maxFileBytes) {
      stats.largeFiles += 1
      continue
    }

    let content
    try {
      content = await fs.readText(candidate.entry.target, signal)
    } catch {
      stats.unreadableFiles += 1
      continue
    }
    stats.readFiles += 1
    if (content.includes('\u0000')) {
      stats.unsupportedFiles += 1
      continue
    }

    const lower = content.toLowerCase()
    let contentHits = 0
    for (const token of tokens) {
      if (token.length >= 3 && lower.includes(token)) contentHits += 1
    }
    for (const identifier of identifiers) {
      if (lower.includes(identifier.toLowerCase())) contentHits += 1
    }

    if (contentHits === 0 && candidate.score < 6) continue

    selected.push({
      entry: candidate.entry,
      score: candidate.score + Math.min(contentHits, 6) * 4,
      matched: candidate.matched,
      content,
      snippets: extractSnippets(content, tokens, identifiers, config.maxSnippetLines),
    })
  }

  selected.sort((left, right) => right.score - left.score || left.entry.rel.localeCompare(right.entry.rel))
  return selected.slice(0, config.maxFiles)
}
