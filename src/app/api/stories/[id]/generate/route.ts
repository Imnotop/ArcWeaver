import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createOpenAIClient, callAIForJSON, extractJSON } from '@/lib/ai-utils';

// POST /api/stories/[id]/generate — AI generate story content
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storyId } = await params;
    const story = await db.story.findUnique({
      where: { id: storyId },
      include: { world: { include: { worldCharacters: { include: { character: true } } } } },
    });
    if (!story) return NextResponse.json({ error: 'Story not found' }, { status: 404 });

    let llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    if (!llmConfig) llmConfig = await db.lLMConfig.findFirst();
    if (!llmConfig?.apiKey) return NextResponse.json({ error: 'API Key 未配置' }, { status: 400 });

    const client = createOpenAIClient(llmConfig);
    const configParams = llmConfig.parameters ? JSON.parse(llmConfig.parameters) : {};

    const charNames = story.world.worldCharacters.map(wc => wc.character.name).join('、') || '暂无角色';

    // Get recent conversations for context
    const sessions = await db.chatSession.findMany({
      where: { worldId: story.worldId },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 10 }, character: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' }, take: 3,
    });
    const convText = sessions.flatMap(s =>
      s.messages.reverse().map(m => m.role === 'user' ? `[玩家] ${m.content}` : `[${s.character?.name}] ${m.content}`)
    ).slice(-20).join('\n');

    const prompt = `为以下世界生成剧情内容。

世界: ${story.world.name}
角色: ${charNames}
当前主线: ${story.mainPlot || '暂无'}
当前概要: ${story.synopsis || '暂无'}

最近对话:
${convText || '暂无对话'}

请返回JSON：
{
  "main_plot": "主线剧情描述（100-200字）",
  "synopsis": "剧情概要（50-100字）",
  "side_plots": [
    {"title": "支线标题", "description": "支线描述", "status": "进行中"}
  ],
  "events": [
    {"title": "事件标题", "description": "事件描述（50-100字）", "type": "main_plot|side_plot|character_development|world_event"}
  ],
  "character_arcs": [
    {"character_name": "角色名", "arc_description": "角色发展弧线描述", "current_stage": "当前阶段"}
  ]
}

要求：
1. 基于对话中实际发生的事情来生成
2. 主线剧情要连贯，不要和已有剧情矛盾
3. 支线剧情可以适当发挥
4. 事件必须是对话中实际发生的`;

    let aiContent = '';
    try {
      aiContent = await callAIForJSON(client, llmConfig, [
        { role: 'system', content: '你是剧情创作专家。只返回JSON，不要markdown代码块。' },
        { role: 'user', content: prompt },
      ], { temperature: 0.5, maxTokens: Math.min(configParams.maxTokens ?? 4096, 4096) });
    } catch (err) {
      return NextResponse.json({ error: `AI调用失败: ${err instanceof Error ? err.message : String(err)}` });
    }

    let result;
    try { result = extractJSON(aiContent); } catch {
      return NextResponse.json({ error: 'AI返回格式错误', aiResponse: aiContent });
    }

    // Update story
    await db.story.update({
      where: { id: storyId },
      data: {
        mainPlot: result.main_plot || story.mainPlot,
        synopsis: result.synopsis || story.synopsis,
        sidePlots: result.side_plots ? JSON.stringify(result.side_plots) : story.sidePlots,
        events: result.events ? JSON.stringify(result.events) : story.events,
      },
    });

    // Create character arcs
    let arcsCount = 0;
    if (result.character_arcs) {
      for (const arc of result.character_arcs) {
        const wc = story.world.worldCharacters.find(w => w.character.name === arc.character_name);
        if (!wc) continue;
        try {
          await db.characterArc.upsert({
            where: { storyId_characterId: { storyId, characterId: wc.characterId } },
            create: { storyId, characterId: wc.characterId, arcDescription: arc.arc_description || '', currentStage: arc.current_stage || '' },
            update: { arcDescription: arc.arc_description || '', currentStage: arc.current_stage || '' },
          });
          arcsCount++;
        } catch (err) { console.error('[Story-Generate] Failed to update character arc:', err); }
      }
    }

    return NextResponse.json({
      result: `生成完成：更新主线剧情，${result.events?.length || 0}个事件，${arcsCount}个角色弧线`,
      aiResponse: aiContent,
    });
  } catch (error) {
    console.error('[Story-Generate] Error:', error);
    return NextResponse.json({ error: '生成失败' });
  }
}
