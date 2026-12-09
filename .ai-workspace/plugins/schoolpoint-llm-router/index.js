/**
 * SchoolPoint LLM Router — Host plugin.
 *
 * Registers the virtual LLM route:
 *
 *   provider: `schoolpoint-router`
 *   model:    `schoolpoint-default`
 *
 * and physically routes every accepted request to OpenRouter
 * `openrouter/free` through a minimal OpenAI-compatible SSE client built on
 * `fetch`. No `@deepseek-ai/*` or pi-ai packages are imported.
 *
 * DeepSeek fallback, budget control, reservation and ledger are intentionally
 * not implemented in this file.
 *
 * @module schoolpoint-llm-router
 */

/** Cordis plugin name used by loader diagnostics. */
export const name = 'schoolpoint-llm-router'

/** Services this plugin needs; without them it stays inactive instead of throwing. */
export const inject = ['llm']

const VIRTUAL_PROVIDER = 'schoolpoint-router'
const VIRTUAL_MODEL = 'schoolpoint-default'

const DEFAULT_PRIMARY_BASE_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_PRIMARY_API_KEY_ENV = 'OPENROUTER_API_KEY'
const ALLOWED_PRIMARY_MODEL = 'openrouter/free'

const HARNESS_USER_AGENT = 'deepseek-harness/0.2.2-rc.3 (+https://github.com/deepseek-ai/deepseek-harness)'
const PRODUCT_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+(?:\/[!#$%&'*+.^_`|~0-9A-Za-z-]+)?$/

/**
 * Minimal retry policy for the virtual route. The spec requires that external
 * `dsh-llm-retry` is disabled for this route; `maxRetries: 0` is the confirmed
 * way to do that.
 */
function virtualRetryPolicy() {
  return {
    mode: 'normal',
    maxRetries: 0,
    retryableCodes: ['RATE_LIMIT'],
    initialDelayMs: 500,
    maxDelayMs: 10000,
    jitterRatio: 0.1,
  }
}

/** Normalize the loader row config against the spec defaults. */
function normalizeConfig(rawConfig) {
  const config = rawConfig ?? {}
  const primaryBaseURL = typeof config.primaryBaseURL === 'string' && config.primaryBaseURL.length > 0
    ? config.primaryBaseURL
    : DEFAULT_PRIMARY_BASE_URL
  const primaryApiKeyEnv = typeof config.primaryApiKeyEnv === 'string' && config.primaryApiKeyEnv.length > 0
    ? config.primaryApiKeyEnv
    : DEFAULT_PRIMARY_API_KEY_ENV
  const primaryModel = typeof config.primaryModel === 'string' && config.primaryModel.length > 0
    ? config.primaryModel
    : ALLOWED_PRIMARY_MODEL
  return { primaryBaseURL, primaryApiKeyEnv, primaryModel }
}

/** Build the equivalent of Harness `attributionHeaders()`. */
function userAgentHeader() {
  const suffix = process.env.DSH_USER_AGENT_SUFFIX
  if (suffix === undefined || suffix === '') return HARNESS_USER_AGENT
  if (!PRODUCT_TOKEN.test(suffix)) {
    throw new Error(`DSH_USER_AGENT_SUFFIX must be an RFC 9110 product token; got ${JSON.stringify(suffix)}`)
  }
  return `${HARNESS_USER_AGENT} ${suffix}`
}

/** Join text blocks of one Harness message; image blocks are unsupported here. */
function textContent(message) {
  let text = ''
  for (const block of message.content ?? []) {
    if (block.type === 'text') {
      text += block.text
    } else if (block.type === 'image') {
      throw new Error('SchoolPoint LLM Router: image content is not supported by the virtual model')
    }
  }
  return text
}

/** Escape a system-reminder payload so repository text cannot close the frame. */
function escapeReminder(text) {
  return text.replaceAll('</system-reminder>', '<\\/system-reminder>')
}

/** Convert one assistant message to the OpenAI wire form. */
function assistantMessage(message) {
  const textParts = []
  const toolCalls = []
  for (const block of message.content ?? []) {
    switch (block.type) {
      case 'text':
        textParts.push(block.text)
        break
      case 'reasoning':
        // Reasoning replay is not required for the text-only virtual model.
        break
      case 'tool-call':
        toolCalls.push({
          id: block.id,
          type: 'function',
          function: { name: block.name, arguments: block.arguments },
        })
        break
      case 'image':
        throw new Error('SchoolPoint LLM Router: image content is not supported by the virtual model')
      default:
        break
    }
  }
  return {
    role: 'assistant',
    content: textParts.join('') || null,
    ...toolCalls.length > 0 ? { tool_calls: toolCalls } : {},
  }
}

/**
 * Convert Harness `GenerateOptions.messages` to OpenAI chat messages.
 * Leading `system` history and `options.system` merge into one system message;
 * later `system`/`developer` text becomes a user-role `<system-reminder>`.
 */
function convertMessages(options) {
  const messages = []
  const systemTexts = []
  if (typeof options.system === 'string' && options.system.length > 0) systemTexts.push(options.system)

  let leading = true
  for (const message of options.messages ?? []) {
    if (leading && message.role === 'system') {
      const text = textContent(message)
      if (text.length > 0) systemTexts.push(text)
      continue
    }
    leading = false

    switch (message.role) {
      case 'system':
      case 'developer': {
        const text = textContent(message)
        if (text.length > 0) {
          messages.push({
            role: 'user',
            content: `<system-reminder>\n${escapeReminder(text)}\n</system-reminder>`,
          })
        }
        break
      }
      case 'user':
        messages.push({ role: 'user', content: textContent(message) })
        break
      case 'assistant':
        messages.push(assistantMessage(message))
        break
      case 'tool':
        messages.push({
          role: 'tool',
          tool_call_id: message.toolCallId,
          content: textContent(message) || '(no output)',
        })
        break
      default:
        break
    }
  }

  if (systemTexts.length > 0) messages.unshift({ role: 'system', content: systemTexts.join('\n\n') })
  return messages
}

/** Convert Harness tool schemas to OpenAI function tools. */
function convertTools(options) {
  return (options.tools ?? []).map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }))
}

/** Build the OpenAI-compatible chat.completions request body for OpenRouter. */
function buildRequestBody(options, primaryModel) {
  const body = {
    model: primaryModel,
    messages: convertMessages(options),
    stream: true,
    stream_options: { include_usage: true },
  }
  const tools = convertTools(options)
  if (tools.length > 0) body.tools = tools
  if (options.maxTokens !== undefined) body.max_completion_tokens = options.maxTokens
  if (options.temperature !== undefined) body.temperature = options.temperature
  return body
}

/** Build a terminal error finish chunk. */
function finishError(code, message) {
  return {
    type: 'finish',
    reason: { kind: 'error', failure: { code, message } },
  }
}

/** Map an OpenRouter HTTP status to a stable Harness failure code. */
function classifyHttpStatus(status) {
  if (status === 401 || status === 403) return 'AUTH'
  if (status === 402) return 'QUOTA'
  if (status === 429) return 'RATE_LIMIT'
  if (status === 400 || status === 413) return 'INVALID_REQUEST'
  if (status >= 500) return 'SERVER'
  return `HTTP_${status}`
}

/** Whether an upstream usage object carries at least one trustworthy token count. */
function hasUsageFields(rawUsage) {
  return typeof rawUsage === 'object'
    && rawUsage !== null
    && (Number.isFinite(rawUsage.prompt_tokens) || Number.isFinite(rawUsage.completion_tokens))
}

/** Map one OpenRouter usage chunk to the Harness `TokenUsage` vocabulary. */
function mapUsage(rawUsage) {
  const promptTokens = rawUsage.prompt_tokens || 0
  const cacheReadTokens = rawUsage.prompt_tokens_details?.cached_tokens
    ?? rawUsage.prompt_cache_hit_tokens
    ?? rawUsage.cached_tokens
    ?? 0
  const cacheWriteTokens = rawUsage.prompt_tokens_details?.cache_write_tokens || 0
  const input = Math.max(0, promptTokens - cacheReadTokens - cacheWriteTokens)
  const output = rawUsage.completion_tokens || 0
  const reasoning = rawUsage.completion_tokens_details?.reasoning_tokens || 0
  return {
    inputTokens: input,
    outputTokens: output,
    totalTokens: input + output + cacheReadTokens + cacheWriteTokens,
    ...cacheReadTokens > 0 ? { cacheReadTokens } : {},
    ...cacheWriteTokens > 0 ? { cacheWriteTokens } : {},
    ...reasoning > 0 ? { reasoningTokens: reasoning } : {},
  }
}

/**
 * Process an OpenAI-compatible SSE body and emit Harness `StreamChunk`s.
 * Emits `usage` before `finish` only when a trustworthy usage chunk arrived.
 */
async function* processSse(body, options, ctx, primaryModel) {
  const decoder = new TextDecoder()
  const reader = body.getReader()
  let buffer = ''

  const blocks = []
  const toolBlocksByIndex = new Map()
  const toolBlocksById = new Map()
  let finishReason
  let usage
  let upstreamModel

  const blockIndex = block => blocks.indexOf(block)

  const ensureTextBlock = () => {
    const existing = blocks.find(item => item.type === 'text')
    if (existing !== undefined) return { block: existing, started: false }
    const block = { type: 'text', text: '' }
    blocks.push(block)
    return { block, started: true }
  }

  const ensureReasoningBlock = () => {
    const existing = blocks.find(item => item.type === 'reasoning')
    if (existing !== undefined) return { block: existing, started: false }
    const block = { type: 'reasoning', text: '' }
    blocks.push(block)
    return { block, started: true }
  }

  const ensureToolCallBlock = (toolCall) => {
    const streamIndex = typeof toolCall.index === 'number' ? toolCall.index : undefined
    const id = typeof toolCall.id === 'string' ? toolCall.id : ''
    const name = toolCall.function?.name ?? ''
    let block = streamIndex !== undefined ? toolBlocksByIndex.get(streamIndex) : undefined
    if (block === undefined && id !== '') block = toolBlocksById.get(id)
    if (block === undefined) {
      block = { type: 'tool-call', id, name, arguments: '' }
      blocks.push(block)
      if (streamIndex !== undefined) toolBlocksByIndex.set(streamIndex, block)
      if (id !== '') toolBlocksById.set(id, block)
      return { block, started: true }
    }
    if (block.id === '' && id !== '') {
      block.id = id
      toolBlocksById.set(id, block)
    }
    if (block.name === '' && name !== '') block.name = name
    return { block, started: false }
  }

  /**
   * Handle one SSE `data:` line. Returns `{ done: true }` for `[DONE]`,
   * otherwise `{ done: false, chunks: [...] }`.
   */
  const handleLine = (line) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith('data:')) return { done: false, chunks: [] }
    const data = trimmed.slice(5).trim()
    if (data === '[DONE]') return { done: true, chunks: [] }
    if (data.length === 0) return { done: false, chunks: [] }
    const chunk = JSON.parse(data)
    if (typeof chunk !== 'object' || chunk === null) return { done: false, chunks: [] }

    const chunks = []
    if (typeof chunk.model === 'string' && chunk.model.length > 0) upstreamModel = chunk.model
    if (hasUsageFields(chunk.usage)) usage = mapUsage(chunk.usage)

    const choice = Array.isArray(chunk.choices) ? chunk.choices[0] : undefined
    if (choice === undefined) return { done: false, chunks }

    if (choice.finish_reason !== undefined && choice.finish_reason !== null) {
      finishReason = choice.finish_reason
    }
    if (hasUsageFields(choice.usage) && usage === undefined) {
      usage = mapUsage(choice.usage)
    }

    const delta = choice.delta
    if (delta === undefined || delta === null) return { done: false, chunks }

    if (typeof delta.content === 'string' && delta.content.length > 0) {
      const { block, started } = ensureTextBlock()
      if (started) chunks.push({ type: 'block-start', index: blockIndex(block), blockType: 'text' })
      block.text += delta.content
      chunks.push({ type: 'text-delta', index: blockIndex(block), text: delta.content })
      return { done: false, chunks }
    }

    const reasoningField = ['reasoning_content', 'reasoning', 'reasoning_text'].find(field => typeof delta[field] === 'string' && delta[field].length > 0)
    if (reasoningField !== undefined) {
      const { block, started } = ensureReasoningBlock()
      if (started) chunks.push({ type: 'block-start', index: blockIndex(block), blockType: 'reasoning' })
      block.text += delta[reasoningField]
      chunks.push({ type: 'reasoning-delta', index: blockIndex(block), text: delta[reasoningField] })
      return { done: false, chunks }
    }

    if (Array.isArray(delta.tool_calls)) {
      for (const toolCall of delta.tool_calls) {
        const { block, started } = ensureToolCallBlock(toolCall)
        if (started) chunks.push({ type: 'block-start', index: blockIndex(block), blockType: 'tool-call' })
        const argsDelta = toolCall.function?.arguments
        if (typeof argsDelta === 'string' && argsDelta.length > 0) {
          block.arguments += argsDelta
          chunks.push({
            type: 'tool-call-delta',
            index: blockIndex(block),
            id: block.id || '',
            ...block.name.length > 0 ? { name: block.name } : {},
            argumentsDelta: argsDelta,
          })
        }
      }
    }
    return { done: false, chunks }
  }

  const closeBlocks = function* () {
    for (const block of blocks) {
      yield {
        type: 'block-end',
        index: blockIndex(block),
        block: block.type === 'tool-call'
          ? { type: 'tool-call', id: block.id, name: block.name, arguments: block.arguments }
          : block.type === 'reasoning'
            ? { type: 'reasoning', text: block.text }
            : { type: 'text', text: block.text },
      }
    }
  }

  const finish = function* () {
    yield* closeBlocks()
    if (usage !== undefined) yield { type: 'usage', usage }
    if (upstreamModel !== undefined) {
      if (ctx.logger?.info !== undefined) {
        ctx.logger.info(`[schoolpoint-llm-router] upstream model for ${primaryModel}: ${upstreamModel}`)
      }
    }
    yield finishChunk(finishReason, blocks, usage)
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const result = handleLine(line)
      if (result.done) {
        yield* finish()
        return
      }
      for (const chunk of result.chunks) yield chunk
    }
  }

  // Stream ended without `[DONE]`. Try the final buffered line.
  const final = buffer.trim()
  if (final.startsWith('data:')) {
    const data = final.slice(5).trim()
    if (data !== '[DONE]' && data.length > 0) {
      try {
        const result = handleLine(final)
        for (const chunk of result.chunks) yield chunk
      } catch (_parseError) {
        // The final partial line was not a usable JSON event; finish below.
      }
    }
  }

  yield* finish()
}

/** Build the terminal finish chunk for a completed or truncated stream. */
function finishChunk(finishReason, blocks, usage) {
  if (finishReason === 'stop') {
    if (blocks.length === 0) {
      return finishError('EMPTY_RESPONSE', 'OpenRouter returned a completed response with no content')
    }
    return { type: 'finish', reason: { kind: 'stop' } }
  }
  if (finishReason === 'tool_calls') return { type: 'finish', reason: { kind: 'tool-calls' } }
  if (finishReason === 'length') return { type: 'finish', reason: { kind: 'max-tokens' } }
  if (finishReason !== undefined) {
    return finishError('UNKNOWN', `OpenRouter returned unsupported finish_reason: ${String(finishReason)}`)
  }
  // No explicit finish reason. A stream that produced content is a stop;
  // a stream without content is degenerate.
  if (blocks.length === 0) {
    return finishError('EMPTY_RESPONSE', 'OpenRouter stream ended without content and without finish_reason')
  }
  return { type: 'finish', reason: { kind: 'stop' } }
}

/** Create the virtual LLM adapter object. */
function createVirtualAdapter(ctx, config) {
  const resolveApiKey = async () => {
    const credentials = ctx.get('credentials')
    if (credentials !== undefined) {
      const resolved = await credentials.resolve(config.primaryApiKeyEnv)
      return resolved?.value
    }
    // Harness fallback when no credentials service is mounted: process env only.
    const value = process.env[config.primaryApiKeyEnv]
    return value !== undefined && value.length > 0 ? value : undefined
  }

  return {
    providerInfo(provider) {
      return { id: provider, name: 'SchoolPoint LLM Router' }
    },

    providerRetryPolicy(_provider) {
      return virtualRetryPolicy()
    },

    listModels(_provider) {
      return Promise.resolve([
        {
          id: VIRTUAL_MODEL,
          name: 'SchoolPoint Default',
          inputModalities: ['text'],
          contextWindow: 200000,
        },
      ])
    },

    async resolveModel(provider, model) {
      if (provider !== VIRTUAL_PROVIDER || model !== VIRTUAL_MODEL) {
        throw new Error(`SchoolPoint LLM Router: unknown virtual model ${provider}/${model}`)
      }
      return {
        provider,
        id: model,
        name: 'SchoolPoint Default',
        inputModalities: ['text'],
        context: { contextWindow: 200000 },
      }
    },

    async prepareCall(provider, model, _signal) {
      const resolved = await this.resolveModel(provider, model)
      return { model: resolved, stream: options => this.stream(options) }
    },

    async *stream(options) {
      if (options.provider !== VIRTUAL_PROVIDER || options.model !== VIRTUAL_MODEL) {
        yield finishError('INVALID_REQUEST', `SchoolPoint LLM Router: unknown virtual model ${options.provider}/${options.model}`)
        return
      }

      const apiKey = await resolveApiKey()
      if (apiKey === undefined || apiKey.length === 0) {
        yield finishError('MISSING_CREDENTIAL', `SchoolPoint LLM Router: no credential for OpenRouter route; configure ${config.primaryApiKeyEnv}`)
        return
      }

      let userAgent
      try {
        userAgent = userAgentHeader()
      } catch (error) {
        yield finishError('INVALID_REQUEST', error instanceof Error ? error.message : String(error))
        return
      }

      let body
      try {
        body = buildRequestBody(options, config.primaryModel)
      } catch (error) {
        yield finishError('INVALID_REQUEST', `SchoolPoint LLM Router: cannot build OpenRouter request: ${error instanceof Error ? error.message : String(error)}`)
        return
      }

      const headers = {
        'content-type': 'application/json',
        accept: 'text/event-stream',
        authorization: `Bearer ${apiKey}`,
        'user-agent': userAgent,
        ...options.sessionId === undefined ? {} : { 'x-session-id': String(options.sessionId) },
      }

      let response
      try {
        response = await fetch(`${config.primaryBaseURL.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: options.signal,
        })
      } catch (error) {
        if (options.signal?.aborted) {
          yield finishError('ABORTED', 'OpenRouter request aborted by caller')
        } else {
          yield finishError('TRANSPORT', `OpenRouter request failed: ${error instanceof Error ? error.message : String(error)}`)
        }
        return
      }

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        yield finishError(
          classifyHttpStatus(response.status),
          `OpenRouter HTTP ${response.status}${text.length > 0 ? `: ${text.slice(0, 512)}` : ''}`,
        )
        return
      }
      if (response.body === null) {
        yield finishError('EMPTY_RESPONSE', 'OpenRouter returned no response body')
        return
      }

      try {
        yield* processSse(response.body, options, ctx, config.primaryModel)
      } catch (error) {
        if (options.signal?.aborted) {
          yield finishError('ABORTED', 'OpenRouter stream aborted by caller')
        } else {
          yield finishError('TRANSPORT', `OpenRouter stream failed: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    },
  }
}

/**
 * Register the virtual adapter.
 * @param {object} ctx - Cordis plugin context providing the injected `llm` service.
 * @param {unknown} rawConfig - loader row config.
 */
export function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig)
  if (config.primaryModel !== ALLOWED_PRIMARY_MODEL) {
    throw new Error(`SchoolPoint LLM Router: only ${ALLOWED_PRIMARY_MODEL} is allowed as the primary OpenRouter model in this implementation`)
  }
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(config.primaryApiKeyEnv)) {
    throw new Error(`SchoolPoint LLM Router: primaryApiKeyEnv must be a POSIX shell identifier, got ${JSON.stringify(config.primaryApiKeyEnv)}`)
  }
  ctx.llm.registerAdapter([VIRTUAL_PROVIDER], createVirtualAdapter(ctx, config))
}
