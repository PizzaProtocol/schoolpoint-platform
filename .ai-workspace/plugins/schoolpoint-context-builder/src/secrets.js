/**
 * Secret redaction for everything the plugin puts into a report.
 *
 * Redaction is a safety net, not the primary control: files that exist to hold
 * credentials are excluded before they are read (see `files.js`). This module
 * covers secrets embedded in otherwise ordinary source or documentation.
 *
 * @module schoolpoint-context-builder/src/secrets
 */

const PRIVATE_KEY = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gu
const AWS_KEY = /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/gu
const GITHUB_TOKEN = /\bgh[pousr]_[A-Za-z0-9]{20,}\b/gu
const SLACK_TOKEN = /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/gu
const OPENAI_STYLE_KEY = /\bsk-[A-Za-z0-9_-]{20,}\b/gu
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/gu
const ASSIGNMENT = /((?:api[_-]?key|apikey|secret(?:_key)?|token|access[_-]?token|refresh[_-]?token|password|passwd|pwd|authorization|bearer|private[_-]?key)\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s"',;]{4,})/giu

const REPLACEMENT = '[REDACTED]'

const RULES = [
  [PRIVATE_KEY, `-----BEGIN PRIVATE KEY-----\n${REPLACEMENT}\n-----END PRIVATE KEY-----`],
  [AWS_KEY, REPLACEMENT],
  [GITHUB_TOKEN, REPLACEMENT],
  [SLACK_TOKEN, REPLACEMENT],
  [OPENAI_STYLE_KEY, REPLACEMENT],
  [JWT, REPLACEMENT],
]

/**
 * Mask credential-shaped substrings in one text fragment.
 * @param {string} text
 * @returns {{text: string, redactions: number}}
 */
export function redact(text) {
  let output = String(text)
  let redactions = 0
  for (const [pattern, replacement] of RULES) {
    output = output.replace(pattern, () => {
      redactions += 1
      return replacement
    })
  }
  output = output.replace(ASSIGNMENT, (_match, prefix) => {
    redactions += 1
    return `${prefix}${REPLACEMENT}`
  })
  return { text: output, redactions }
}
