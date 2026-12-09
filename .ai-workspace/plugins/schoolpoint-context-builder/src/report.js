/**
 * Deterministic text report rendered from the canonical structured value.
 *
 * The report is the model-facing part of a call; it states what was selected,
 * why, what was skipped, and where the context stops. It performs no I/O, so a
 * replay of a logged call renders identically.
 *
 * @module schoolpoint-context-builder/src/report
 */

function clip(value, max) {
  const text = String(value ?? '')
  if (text.length <= max) return text
  return `${text.slice(0, max - 1)}…`
}

/**
 * Render one context bundle as text.
 * @param {object} value - the validated canonical tool value.
 * @returns {string}
 */
export function renderReport(value) {
  const lines = []
  lines.push('# SchoolPoint context')
  lines.push('')
  lines.push(`Task: ${clip(value.task, 400)}`)
  lines.push('')

  if (value.areas.length > 0) {
    lines.push('## Affected areas')
    for (const area of value.areas) {
      const matches = area.matches.length > 0 ? ` — ${area.matches.slice(0, 5).join(', ')}` : ''
      lines.push(`- ${area.name}${matches}`)
    }
    lines.push('')
  }

  lines.push(`## Files (${value.files.length})`)
  if (value.files.length === 0) {
    lines.push('- none matched reliably; no file was guessed in')
  }
  for (const [index, file] of value.files.entries()) {
    lines.push('')
    lines.push(`### ${index + 1}. ${file.path} — score ${file.score}`)
    lines.push(`why: ${file.reason}`)
    for (const snippet of file.snippets) {
      lines.push(`L${snippet.line}: ${snippet.text}`)
    }
  }
  lines.push('')

  if (value.related.length > 0) {
    lines.push('## Related paths (not included)')
    for (const item of value.related) lines.push(`- ${item.path} (${item.kind})`)
    lines.push('')
  }

  if (value.constraints.length > 0) {
    lines.push('## Project constraints (AGENTS.md)')
    for (const section of value.constraints) {
      lines.push(`### ${section.heading}`)
      lines.push(section.text)
      lines.push('')
    }
  }

  lines.push('## Limits')
  lines.push(`- scanned ${value.limits.scannedFiles} files, opened ${value.limits.readFiles}, depth ${value.limits.maxDepth}, budget ${value.limits.maxChars} chars`)
  lines.push(`- skipped: ${value.limits.skipped}`)
  if (value.limits.redactions > 0) lines.push(`- redacted secret-shaped values: ${value.limits.redactions}`)
  if (value.limits.truncated) lines.push('- truncated to fit the character budget')
  lines.push('')

  if (value.warnings.length > 0) {
    lines.push('## Warnings')
    for (const warning of value.warnings) lines.push(`- ${warning}`)
    lines.push('')
  }

  const text = lines.join('\n').trimEnd()
  const budget = value.limits.maxChars
  if (budget > 0 && text.length > budget) {
    const cut = text.slice(0, Math.max(0, budget - 40)).trimEnd()
    return `${cut}\n... (report truncated to ${budget} chars)`
  }
  return text
}
