import OpenAI from 'openai';

/**
 * Strip thinking/reasoning blocks from AI model responses.
 * Many models (Mimo, DeepSeek-R1, etc.) include thinking tags in their output
 * which can confuse JSON parsing. This function removes them.
 */
export function stripThinkingBlocks(text: string): string {
  let result = text;
  result = result.replace(/<think[^>]*>[\s\S]*?<\/think[^>]*>/gi, '');
  result = result.replace(/<thinking[^>]*>[\s\S]*?<\/thinking>/gi, '');
  result = result.replace(/<reasoning[^>]*>[\s\S]*?<\/reasoning>/gi, '');
  // Also strip raw thinking blocks (DeepSeek R1 style without tags)
  result = result.replace(/^[\s\S]*?<\/think>\s*/i, '');
  return result.trim();
}

/**
 * Provider base URL mapping for LLM providers
 */
export const PROVIDER_BASE_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  mimo: 'https://api.mimo.chat/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  local: 'http://localhost:11434/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  claude: 'https://api.anthropic.com/v1',
  kobold: 'http://localhost:5001/api/v1',
  novelai: 'https://api.novelai.net/v1',
};

/**
 * Create an OpenAI-compatible client from an LLM config.
 * Includes timeout settings for better reliability.
 */
export function createOpenAIClient(llmConfig: { provider: string; apiKey: string | null; baseUrl: string | null }) {
  const baseURL = llmConfig.baseUrl || PROVIDER_BASE_URLS[llmConfig.provider] || PROVIDER_BASE_URLS.openai;
  return new OpenAI({
    apiKey: llmConfig.apiKey || 'sk-placeholder',
    baseURL,
    timeout: 120_000, // 120s timeout for AI calls
    maxRetries: 0, // We handle retries ourselves for better control
  });
}

/**
 * Check if a provider supports response_format: { type: "json_object" }
 */
function supportsJSONResponseFormat(provider: string, baseUrl: string | null): boolean {
  const supportedProviders = ['openai', 'deepseek', 'qwen', 'gemini'];
  if (supportedProviders.includes(provider)) return true;
  if (baseUrl) {
    if (baseUrl.includes('openai.com') || baseUrl.includes('deepseek.com') || baseUrl.includes('dashscope') || baseUrl.includes('google')) {
      return true;
    }
  }
  return false;
}

/**
 * Test AI connection by making a minimal request.
 * Returns { success, error?, modelId, provider }
 */
export async function testAIConnection(
  client: OpenAI,
  llmConfig: { provider: string; apiKey: string | null; baseUrl: string | null; modelId: string }
): Promise<{ success: boolean; error?: string; modelId: string; provider: string }> {
  try {
    const response = await client.chat.completions.create({
      model: llmConfig.modelId,
      messages: [{ role: 'user', content: 'Hi' }],
      max_tokens: 5,
      stream: false,
    }, { signal: AbortSignal.timeout(15_000) }); // 15s timeout for test

    if (response.choices?.[0]?.message?.content !== undefined) {
      return { success: true, modelId: llmConfig.modelId, provider: llmConfig.provider };
    }
    return { success: false, error: 'AI 返回了空响应', modelId: llmConfig.modelId, provider: llmConfig.provider };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, error: errMsg.substring(0, 150), modelId: llmConfig.modelId, provider: llmConfig.provider };
  }
}

/**
 * Check if an error is transient (worth retrying).
 */
function isTransientError(errMsg: string): boolean {
  return (
    errMsg.includes('429') ||
    errMsg.includes('Rate limit') ||
    errMsg.includes('502') ||
    errMsg.includes('Bad Gateway') ||
    errMsg.includes('503') ||
    errMsg.includes('Service Unavailable') ||
    errMsg.includes('500') ||
    errMsg.includes('Internal Server Error') ||
    errMsg.includes('timeout') ||
    errMsg.includes('ETIMEDOUT') ||
    errMsg.includes('ECONNRESET') ||
    errMsg.includes('ECONNREFUSED') ||
    errMsg.includes('network') ||
    errMsg.includes('fetch failed') ||
    errMsg.includes('abort') ||
    errMsg.includes('Cancelled')
  );
}

/**
 * Call an AI model for a JSON-structured task (non-streaming).
 * Enhanced with:
 * - Longer timeout (120s)
 * - More retries (3 by default) with exponential backoff (2s, 4s, 8s)
 * - Better 502 error handling with longer wait
 * - Automatic response_format fallback
 * - Clear Chinese error messages
 */
export async function callAIForJSON(
  client: OpenAI,
  llmConfig: { provider: string; apiKey: string | null; baseUrl: string | null; modelId: string },
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
    maxRetries?: number;
  } = {}
): Promise<string> {
  const {
    temperature = 0.7,
    maxTokens = 4096,
    topP = 0.9,
    maxRetries = 3,
  } = options;

  const requestParams: OpenAI.ChatCompletionCreateParamsNonStreaming = {
    model: llmConfig.modelId,
    messages: messages as OpenAI.ChatCompletionMessageParam[],
    temperature,
    max_tokens: maxTokens,
    top_p: topP,
    stream: false,
  };

  // Add response_format for providers that support it
  if (supportsJSONResponseFormat(llmConfig.provider, llmConfig.baseUrl)) {
    requestParams.response_format = { type: 'json_object' };
  }

  console.log(`[callAIForJSON] Calling model: ${llmConfig.modelId}, provider: ${llmConfig.provider}, messages: ${messages.length}`);

  let completion: OpenAI.ChatCompletion;
  let lastError: string = '';
  let usedResponseFormat = true;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      completion = await client.chat.completions.create(requestParams);
      // Success - break out of retry loop
      break;
    } catch (apiError) {
      const errMsg = apiError instanceof Error ? apiError.message : String(apiError);
      lastError = errMsg;
      console.error(`[callAIForJSON] API call failed (attempt ${attempt + 1}/${maxRetries + 1}):`, errMsg);

      // Non-retriable errors - throw immediately
      if (errMsg.includes('401') || errMsg.includes('Unauthorized') || errMsg.includes('Incorrect API key')) {
        throw new Error('API Key 无效，请检查设置中的 API Key 是否正确');
      } else if (errMsg.includes('403') || errMsg.includes('Forbidden')) {
        throw new Error('API 访问被拒绝，请检查 API Key 权限');
      } else if (errMsg.includes('404') || errMsg.includes('model_not_found') || errMsg.includes('Model not found')) {
        throw new Error(`模型 "${llmConfig.modelId}" 不可用，请检查模型名称是否正确`);
      } else if (errMsg.includes('context_length_exceeded') || errMsg.includes('maxTokens') || errMsg.includes('too many tokens')) {
        throw new Error('对话内容过长，超出模型上下文限制，请减少对话内容后重试');
      } else if (errMsg.includes('content_management_policy') || errMsg.includes('content_filter')) {
        throw new Error('AI 内容审查拦截了响应，请修改提示内容后重试');
      } else if (errMsg.includes('response_format') && usedResponseFormat) {
        // Provider doesn't support response_format, retry without it
        console.log('[callAIForJSON] Provider does not support response_format, retrying without it');
        delete requestParams.response_format;
        usedResponseFormat = false;
        try {
          completion = await client.chat.completions.create(requestParams);
          break;
        } catch (retryError) {
          const retryMsg = retryError instanceof Error ? retryError.message : String(retryError);
          throw new Error(`AI调用失败: ${retryMsg.substring(0, 150)}`);
        }
      }

      // Transient errors - retry with aggressive backoff
      if (isTransientError(errMsg) && attempt < maxRetries) {
        // Use longer backoff for 502 errors specifically
        const is502 = errMsg.includes('502') || errMsg.includes('Bad Gateway');
        const baseDelay = is502 ? 3000 : 2000; // 3s base for 502, 2s for others
        const backoffMs = baseDelay * Math.pow(2, attempt); // 2s/3s, 4s/6s, 8s/12s
        console.log(`[callAIForJSON] ${is502 ? '502 error' : 'Transient error'}, retrying in ${backoffMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
        continue;
      }

      // Exhausted retries for specific error types
      if (errMsg.includes('429') || errMsg.includes('Rate limit') || errMsg.includes('quota')) {
        throw new Error('API 调用频率超限或额度不足，请稍后再试');
      }
      if (errMsg.includes('ENOTFOUND') || errMsg.includes('ECONNREFUSED')) {
        throw new Error('网络连接失败，请检查 Base URL 是否正确以及网络是否通畅');
      }
      if (errMsg.includes('timeout') || errMsg.includes('ETIMEDOUT')) {
        throw new Error('请求超时，AI 服务响应过慢，请稍后再试');
      }
      if (errMsg.includes('502') || errMsg.includes('Bad Gateway')) {
        throw new Error('AI 服务暂时不可用（502 Bad Gateway），请稍后再试。这通常意味着 AI 服务端正在重启或过载');
      }

      // Generic error after retries exhausted
      if (attempt >= maxRetries) {
        throw new Error(`AI调用失败（已重试${maxRetries}次）: ${errMsg.substring(0, 150)}`);
      }
    }
  }

  const aiContent = completion!.choices?.[0]?.message?.content || '';
  const finishReason = completion!.choices?.[0]?.finish_reason || '';
  const usage = completion!.usage;

  // Strip thinking blocks before processing
  const strippedContent = stripThinkingBlocks(aiContent);

  console.log(`[callAIForJSON] Response: content_length=${aiContent.length}, stripped_length=${strippedContent.length}, finish_reason=${finishReason}, usage=${JSON.stringify(usage)}`);

  // Check for empty response with diagnostic info
  if (!strippedContent.trim()) {
    if (finishReason === 'content_filter') {
      throw new Error('AI 响应被内容审查过滤，请修改提示内容后重试');
    } else if (finishReason === 'length') {
      throw new Error('AI 响应被截断（达到最大token限制），请增加 max_tokens 或减少输入内容后重试');
    } else if (finishReason === 'stop' || !finishReason) {
      throw new Error(`AI 返回了空内容（模型: ${llmConfig.modelId}）。请检查模型名称是否正确，以及该模型是否支持JSON输出`);
    } else {
      throw new Error(`AI 返回了空内容（finish_reason: ${finishReason}）。请检查模型配置`);
    }
  }

  return strippedContent;
}

/**
 * Robust JSON extraction from AI-generated text.
 * Tries 4 strategies: direct parse, code block, balanced braces, regex.
 */
export function extractJSON<T = unknown>(text: string): T {
  const trimmed = text.trim();

  if (!trimmed) {
    throw new Error('Empty response from AI');
  }

  // Strategy 1: Direct parse
  try {
    return JSON.parse(trimmed);
  } catch {
    // Continue
  }

  // Strategy 2: Markdown code blocks
  const codeBlockPatterns = [
    /```json\s*([\s\S]*)```/,
    /```\s*([\s\S]*)```/,
  ];

  for (const pattern of codeBlockPatterns) {
    const match = trimmed.match(pattern);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1].trim());
      } catch {
        // Continue
      }
    }
  }

  // Strategy 3: Balanced brace counting
  const jsonResult = findBalancedJSON(trimmed);
  if (jsonResult !== null) {
    try {
      return JSON.parse(jsonResult);
    } catch {
      // Continue
    }
  }

  // Strategy 4: Regex fallback
  const objectMatch = trimmed.match(/\{[\s\S]*\}/);
  if (objectMatch) {
    try {
      return JSON.parse(objectMatch[0]);
    } catch {
      // Continue
    }
  }

  const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    try {
      return JSON.parse(arrayMatch[0]);
    } catch {
      // Continue
    }
  }

  console.error('[extractJSON] All parsing strategies failed. Raw text (first 500 chars):', trimmed.substring(0, 500));
  throw new Error('无法解析AI返回的JSON内容');
}

/**
 * Find balanced JSON object or array using brace/bracket counting.
 */
function findBalancedJSON(text: string): string | null {
  const objectStart = text.indexOf('{');
  const arrayStart = text.indexOf('[');

  let startIdx: number;
  let openChar: string;
  let closeChar: string;

  if (objectStart === -1 && arrayStart === -1) {
    return null;
  } else if (objectStart === -1) {
    startIdx = arrayStart;
    openChar = '[';
    closeChar = ']';
  } else if (arrayStart === -1) {
    startIdx = objectStart;
    openChar = '{';
    closeChar = '}';
  } else {
    if (objectStart < arrayStart) {
      startIdx = objectStart;
      openChar = '{';
      closeChar = '}';
    } else {
      startIdx = arrayStart;
      openChar = '[';
      closeChar = ']';
    }
  }

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = startIdx; i < text.length; i++) {
    const ch = text[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (ch === '\\' && inString) {
      escape = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === openChar || ch === '{' || ch === '[') {
      depth++;
    } else if (ch === closeChar || ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) {
        return text.substring(startIdx, i + 1);
      }
    }
  }

  return text.substring(startIdx);
}
