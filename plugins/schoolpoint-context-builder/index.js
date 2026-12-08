/**
 * SchoolPoint Context Builder — Host half.
 *
 * Registers one read-only tool (`schoolpoint_context`) and one system-prompt
 * section that tells the agent to call it before exploring the workspace. The
 * bundle ships zero runtime imports: a profile-installed plugin cannot rely on
 * DSH's own packages being resolvable from its directory, and the tool contract
 * used here (a registry-ready `ToolDefinition` literal) is the same object
 * `ctx.tools.register` receives from `defineTool`.
 *
 * @module schoolpoint-context-builder
 */

import { normalizeConfig } from './src/config.js'
import { buildContext } from './src/engine.js'
import { renderReport } from './src/report.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'schoolpoint-context-builder'

/** Services this plugin needs; without them it stays inactive instead of throwing. */
export const inject = ['tools', 'fs', 'workingDirectory', 'systemPrompt']

const TOOL_NAME = 'schoolpoint_context'

const TOOL_DESCRIPTION = [
  'Assemble a compact, task-scoped context bundle from the SchoolPoint workspace before reading files.',
  'Returns the relevant paths with short excerpts, related import and type paths, and the applicable AGENTS.md rules,',
  'together with what was scanned, what was skipped, and whether the context could not be determined reliably.',
  'Read-only and bounded by a character budget; prefer it over a broad repository sweep.',
].join(' ')

const TOOL_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    task: {
      type: 'string',
      description: 'What the user wants implemented, fixed, or investigated, in the user\'s own words. Identifiers, paths, and Russian or English terms are all matched.',
    },
    paths: {
      type: 'array',
      items: { type: 'string' },
      description: 'Optional workspace-relative files or directories to prioritize. Must stay inside the session workspace.',
    },
    max_chars: {
      type: 'number',
      description: 'Optional report budget in characters (clamped to 2000-200000). Defaults to the plugin config.',
    },
  },
  required: ['task'],
}

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    task: { type: 'string' },
    areas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          matches: { type: 'array', items: { type: 'string' } },
        },
        required: ['name', 'matches'],
      },
    },
    files: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          path: { type: 'string' },
          score: { type: 'number' },
          reason: { type: 'string' },
          snippets: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                line: { type: 'integer' },
                text: { type: 'string' },
              },
              required: ['line', 'text'],
            },
          },
        },
        required: ['path', 'score', 'reason', 'snippets'],
      },
    },
    related: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          path: { type: 'string' },
          kind: { type: 'string' },
        },
        required: ['path', 'kind'],
      },
    },
    constraints: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          heading: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['heading', 'text'],
      },
    },
    limits: {
      type: 'object',
      additionalProperties: false,
      properties: {
        scannedFiles: { type: 'integer' },
        readFiles: { type: 'integer' },
        maxDepth: { type: 'integer' },
        maxChars: { type: 'integer' },
        chars: { type: 'integer' },
        truncated: { type: 'boolean' },
        redactions: { type: 'integer' },
        skipped: { type: 'string' },
      },
      required: ['scannedFiles', 'readFiles', 'maxDepth', 'maxChars', 'chars', 'truncated', 'redactions', 'skipped'],
    },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: ['task', 'areas', 'files', 'related', 'constraints', 'limits', 'warnings'],
}

function clampBudget(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('schoolpoint-context-builder: max_chars must be a finite number')
  }
  return Math.round(Math.min(Math.max(value, 2000), 200000))
}

/**
 * Register the tool and its prompt guidance.
 * @param {object} ctx - Cordis plugin context providing the injected services.
 * @param {unknown} rawConfig - the loader row's `config`.
 */
export function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig)

  ctx.systemPrompt.section({
    name: 'tool:schoolpoint_context',
    order: ctx.systemPrompt.getSectionOrder('TOOL_READ'),
    text: ({ scope }) => ctx.tools.get(TOOL_NAME, scope) === undefined
      ? ''
      : 'Before exploring the SchoolPoint workspace, call schoolpoint_context with the task text: it returns a size-limited set of relevant files with excerpts, related paths, and the applicable AGENTS.md rules. Start from its report and read a file directly only when the excerpt is insufficient.',
  })

  ctx.tools.register({
    name: TOOL_NAME,
    description: TOOL_DESCRIPTION,
    parameters: TOOL_PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: renderReport(value) }],
    },
    presentCall(args) {
      if (args === null || typeof args !== 'object') return undefined
      const task = args.task
      if (typeof task !== 'string' || task.trim() === '') return undefined
      const title = task.length > 80 ? `${task.slice(0, 79)}…` : task
      return { card: 'generic', title: `Build context: ${title}`, kind: 'read' }
    },
    async execute(args, exec) {
      const input = args ?? {}
      if (typeof input.task !== 'string' || input.task.trim() === '') {
        throw new Error('schoolpoint-context-builder: task must be a non-empty string')
      }
      const cwd = exec.agent === undefined
        ? undefined
        : await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      if (cwd === undefined) {
        throw new Error('schoolpoint-context-builder: no workspace directory is available for this session')
      }
      const effective = input.max_chars === undefined
        ? config
        : { ...config, maxChars: clampBudget(input.max_chars) }
      return buildContext({
        fs: ctx.fs,
        cwd,
        signal: exec.signal,
        task: input.task,
        paths: input.paths,
        config: effective,
      })
    },
  })
}
