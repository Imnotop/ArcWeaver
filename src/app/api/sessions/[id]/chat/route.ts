import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { buildPrompt } from '@/lib/prompt-engine';
import { createOpenAIClient } from '@/lib/ai-utils';

// POST /api/sessions/[id]/chat - Stream chat response using SSE
// Supports regeneration via { regenerate: true, msgId: "..." }
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const userMessage = body.message || '';
    const stream = body.stream !== false;
    const regenerate = body.regenerate === true;
    const regenerateMsgId = body.msgId || '';
    // Handle regeneration
    if (regenerate && regenerateMsgId) {
      const oldMessage = await db.message.findUnique({ where: { id: regenerateMsgId } });
      if (oldMessage && oldMessage.sessionId === sessionId && oldMessage.role === 'assistant') {
        await db.message.delete({ where: { id: regenerateMsgId } });
        await db.chatSession.update({
          where: { id: sessionId },
          data: { messageCount: { decrement: 1 } }
        });
      }
    }

    // Save user message (skip if regenerating)
    if (!regenerate && userMessage) {
      await db.message.create({
        data: {
          sessionId,
          role: 'user',
          content: userMessage,
          type: 'dialogue',
        }
      });
    }

    // Build prompt using prompt engine
    let promptMessage = userMessage;
    if (regenerate && !userMessage) {
      const lastUserMsg = await db.message.findFirst({
        where: { sessionId, role: 'user' },
        orderBy: { createdAt: 'desc' },
      });
      promptMessage = lastUserMsg?.content || '';
    }
    const { messages } = await buildPrompt(sessionId, promptMessage);

    // Get LLM config
    const session = await db.chatSession.findUnique({ where: { id: sessionId } });
    if (!session) {
      return new Response(JSON.stringify({ error: '会话不存在' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    let llmConfig = null;
    if (session?.llmConfigId) {
      llmConfig = await db.lLMConfig.findUnique({ where: { id: session.llmConfigId } });
    }
    if (!llmConfig) {
      llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    }

    if (!llmConfig?.apiKey) {
      return new Response(JSON.stringify({ error: 'API Key 未配置，请在设置页面配置 LLM 的 API Key' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Create OpenAI client with user's config
    const client = createOpenAIClient(llmConfig);
    const configParams = llmConfig.parameters ? JSON.parse(llmConfig.parameters) : {};

    const chatMessages = messages.map(m => ({ role: m.role as 'system' | 'user' | 'assistant', content: m.content }));

    const chatOptions: OpenAI.ChatCompletionCreateParamsStreaming = {
      model: llmConfig.modelId,
      messages: chatMessages as OpenAI.ChatCompletionMessageParam[],
      temperature: configParams.temperature ?? 0.8,
      max_tokens: Math.min(configParams.maxTokens ?? 2048, 16384),
      top_p: configParams.topP ?? 0.95,
      stream: true,
    };

    // Non-streaming mode
    if (!stream) {
      chatOptions.stream = false;
      const completion = await client.chat.completions.create(chatOptions as OpenAI.ChatCompletionCreateParamsNonStreaming);
      const assistantContent = completion.choices?.[0]?.message?.content || '';

      const msg = await db.message.create({
        data: {
          sessionId,
          role: 'assistant',
          characterId: session?.characterId || null,
          content: assistantContent,
          type: 'dialogue',
        }
      });

      await db.chatSession.update({
        where: { id: sessionId },
        data: {
          messageCount: { increment: 1 },
          totalTokens: { increment: completion.usage?.total_tokens || 0 },
        }
      });

      return new Response(JSON.stringify({ messageId: msg.id, content: assistantContent }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Streaming mode with SSE
    const encoder = new TextEncoder();
    let assistantContent = '';
    let promptTokens = 0;
    let completionTokens = 0;

    const readable = new ReadableStream({
      async start(controller) {
        try {
          // Send start event
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'start',
            sessionId,
            characterId: session?.characterId || null,
            regenerated: regenerate
          })}\n\n`));

          const streamResponse = await client.chat.completions.create(chatOptions);

          for await (const chunk of streamResponse) {
            const content = chunk.choices?.[0]?.delta?.content || '';

            if (content) {
              assistantContent += content;
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'chunk',
                content,
                role: 'assistant'
              })}\n\n`));
            }

            // Check for usage in final chunk
            if (chunk.usage) {
              promptTokens = chunk.usage.prompt_tokens;
              completionTokens = chunk.usage.completion_tokens;
            }
          }

          // Save assistant message
          if (assistantContent.trim()) {
            const msg = await db.message.create({
              data: {
                sessionId,
                role: 'assistant',
                characterId: session?.characterId || null,
                content: assistantContent,
                type: 'dialogue',
              }
            });

            await db.chatSession.update({
              where: { id: sessionId },
              data: {
                messageCount: { increment: 1 },
                totalTokens: { increment: promptTokens + completionTokens },
              }
            });

            // Send end event
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'end',
              messageId: msg.id,
              usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens }
            })}\n\n`));
          } else {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'error',
              content: 'AI 返回了空内容，请尝试重新发送'
            })}\n\n`));
          }

          controller.close();
        } catch (error) {
          console.error('Chat stream error:', error);

          // Provide user-friendly error messages
          let errorMsg = 'AI 返回内容时出错';
          const errMsg = error instanceof Error ? error.message : String(error);

          if (errMsg.includes('401') || errMsg.includes('Unauthorized') || errMsg.includes('Incorrect API key')) {
            errorMsg = 'API Key 无效，请检查设置中的 API Key 是否正确';
          } else if (errMsg.includes('429') || errMsg.includes('Rate limit') || errMsg.includes('quota')) {
            errorMsg = 'API 调用频率超限或额度不足，请稍后再试';
          } else if (errMsg.includes('403') || errMsg.includes('Forbidden')) {
            errorMsg = 'API 访问被拒绝，请检查 API Key 权限';
          } else if (errMsg.includes('404') || errMsg.includes('model')) {
            errorMsg = `模型 "${llmConfig?.modelId}" 不可用，请检查模型名称是否正确`;
          } else if (errMsg.includes('ENOTFOUND') || errMsg.includes('ECONNREFUSED') || errMsg.includes('network')) {
            errorMsg = '网络连接失败，请检查 Base URL 是否正确以及网络是否通畅';
          } else if (errMsg.includes('timeout')) {
            errorMsg = '请求超时，请稍后再试';
          } else if (errMsg) {
            errorMsg = `AI 错误: ${errMsg.substring(0, 100)}`;
          }

          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'error',
            content: errorMsg
          })}\n\n`));
          controller.close();
        }
      }
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      }
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return new Response(JSON.stringify({ error: 'Chat failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
