import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createOpenAIClient, callAIForJSON, extractJSON } from '@/lib/ai-utils';

// POST /api/ai-story-analysis — Analyze story progression from all conversations
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { worldId } = body;

    if (!worldId) return NextResponse.json({ error: 'worldId required' }, { status: 400 });

    let llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    if (!llmConfig) llmConfig = await db.lLMConfig.findFirst();
    if (!llmConfig?.apiKey) return NextResponse.json({ error: 'API Key 未配置' }, { status: 400 });

    const client = createOpenAIClient(llmConfig);
    const configParams = llmConfig.parameters ? JSON.parse(llmConfig.parameters) : {};

    // Get ALL conversations for this world (not just recent)
    const sessions = await db.chatSession.findMany({
      where: { worldId },
      include: { messages: { orderBy: { createdAt: 'asc' } }, character: { select: { name: true } } },
    });

    // Build full conversation text, sorted by time
    const allMessages: Array<{ time: Date; text: string }> = [];
    for (const s of sessions) {
      for (const m of s.messages) {
        if (m.role === 'system') continue;
        const label = m.role === 'user' ? '[玩家]' : `[${s.character?.name || '角色'}]`;
        allMessages.push({ time: m.createdAt, text: `${label} ${m.content}` });
      }
    }
    allMessages.sort((a, b) => a.time.getTime() - b.time.getTime());
    // Take last 100 messages for story analysis
    const conversationText = allMessages.slice(-100).map(m => m.text).join('\n');

    // Get existing story and characters
    const world = await db.worldBook.findUnique({
      where: { id: worldId },
      include: {
        worldCharacters: { include: { character: true } },
        stories: { include: { arcRecords: { include: { character: true } } } },
      },
    });
    if (!world) return NextResponse.json({ error: '世界不存在' }, { status: 404 });

    const existingStory = world.stories[0];
    const charNames = world.worldCharacters.map(wc => wc.character.name).join('、');
    const existingArcs = existingStory?.arcRecords.map(a => `${a.character.name}: ${a.arcDescription} [${a.currentStage}]`).join('\n') || '暂无';

    const prompt = `分析以下对话，梳理剧情进展和角色发展。

世界: ${world.name}
角色: ${charNames}

当前主线: ${existingStory?.mainPlot || '暂无'}
当前概要: ${existingStory?.synopsis || '暂无'}

已有角色弧线:
${existingArcs}

对话记录:
${conversationText}

请返回JSON：
{
  "main_plot": "更新后的主线剧情描述",
  "synopsis": "更新后的剧情概要",
  "new_events": [
    {"title": "事件标题", "description": "描述", "type": "main_plot|side_plot|character_development|world_event"}
  ],
  "character_arcs": [
    {"character_name": "角色名", "arc_description": "发展弧线描述", "current_stage": "当前阶段"}
  ],
  "side_plot_updates": [
    {"title": "支线标题", "status": "进行中|已完成|已放弃", "description": "描述"}
  ]
}

要求：
1. 基于对话中实际发生的事情，不要编造
2. 主线剧情要连贯发展
3. 每个角色都要有发展弧线
4. 事件按时间顺序排列`;

    let aiContent = '';
    try {
      aiContent = await callAIForJSON(client, llmConfig, [
        { role: 'system', content: '你是剧情分析专家。只返回JSON，不要markdown代码块。' },
        { role: 'user', content: prompt },
      ], { temperature: 0.3, maxTokens: Math.min(configParams.maxTokens ?? 4096, 4096) });
    } catch (err) {
      return NextResponse.json({ error: `AI调用失败: ${err instanceof Error ? err.message : String(err)}`, prompt });
    }

    let result;
    try { result = extractJSON(aiContent); } catch {
      return NextResponse.json({ error: 'AI返回格式错误', prompt, aiResponse: aiContent });
    }

    // Update or create story
    let storyId = existingStory?.id;
    if (storyId) {
      await db.story.update({
        where: { id: storyId },
        data: {
          mainPlot: result.main_plot || undefined,
          synopsis: result.synopsis || undefined,
        },
      });
    } else {
      const newStory = await db.story.create({
        data: { worldId, title: `${world.name} 剧情`, mainPlot: result.main_plot || '', synopsis: result.synopsis || '' },
      });
      storyId = newStory.id;
    }

    // Add events
    let eventCount = 0;
    if (result.new_events && storyId) {
      const story = await db.story.findUnique({ where: { id: storyId } });
      if (story) {
        const events = JSON.parse(story.events || '[]');
        for (const evt of result.new_events) {
          events.push({ ...evt, timestamp: new Date().toISOString() });
        }
        await db.story.update({ where: { id: storyId }, data: { events: JSON.stringify(events.slice(-50)) } });
        eventCount = result.new_events.length;
      }
    }

    // Update character arcs
    let arcCount = 0;
    if (result.character_arcs && storyId) {
      for (const arc of result.character_arcs) {
        const wc = world.worldCharacters.find(w => w.character.name === arc.character_name);
        if (!wc) continue;
        try {
          await db.characterArc.upsert({
            where: { storyId_characterId: { storyId, characterId: wc.characterId } },
            create: { storyId, characterId: wc.characterId, arcDescription: arc.arc_description || '', currentStage: arc.current_stage || '' },
            update: { arcDescription: arc.arc_description || '', currentStage: arc.current_stage || '' },
          });
          arcCount++;
        } catch (err) { console.error('[Story-Analysis] Failed to update character arc:', err); }
      }
    }

    return NextResponse.json({
      result: `剧情梳理完成：${eventCount}个事件，${arcCount}个角色弧线`,
      prompt,
      aiResponse: aiContent,
    });
  } catch (error) {
    console.error('[AI-Story-Analysis] Error:', error);
    return NextResponse.json({ error: '分析失败' });
  }
}
