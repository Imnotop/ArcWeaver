import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createOpenAIClient, callAIForJSON, extractJSON } from '@/lib/ai-utils';

// POST /api/ai-generate-form — One-click world/story generation
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { type, worldId } = body;

    let llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    if (!llmConfig) llmConfig = await db.lLMConfig.findFirst();
    if (!llmConfig?.apiKey) return NextResponse.json({ error: 'API Key 未配置' }, { status: 400 });

    const client = createOpenAIClient(llmConfig);
    const configParams = llmConfig.parameters ? JSON.parse(llmConfig.parameters) : {};

    if (type === 'world') {
      // One-click: create world + entries + locations + communication methods
      const prompt = `生成一个完整的角色扮演世界设定。

请返回JSON：
{
  "name": "世界名称",
  "description": "世界描述（100-200字）",
  "entries": [
    {"key": "触发词", "content": "条目内容（50-100字）", "type": "rule|character|location|item|event", "priority": 5}
  ],
  "locations": [
    {"name": "地点名", "description": "地点描述（包含位置、环境）"}
  ],
  "communication_methods": [
    {"name": "通信方式名", "description": "描述"}
  ]
}

要求：
1. 生成3-5条核心世界设定条目
2. 生成2-4个地点
3. 生成1-2种通信方式（如魔法传音、飞鸽传书等，根据世界观设定）
4. 内容要具体，有想象力`;

      let aiContent = '';
      try {
        aiContent = await callAIForJSON(client, llmConfig, [
          { role: 'system', content: '只返回JSON，不要markdown代码块。' },
          { role: 'user', content: prompt },
        ], { temperature: 0.7, maxTokens: Math.min(configParams.maxTokens ?? 4096, 4096) });
      } catch (err) {
        return NextResponse.json({ error: `AI调用失败: ${err instanceof Error ? err.message : String(err)}` });
      }

      let result;
      try { result = extractJSON(aiContent); } catch { return NextResponse.json({ error: 'AI返回格式错误' }); }

      // Create world
      const world = await db.worldBook.create({
        data: { name: result.name || '新世界', description: result.description || '' },
      });

      // Create entries
      let entryCount = 0;
      if (result.entries) {
        for (const e of result.entries) {
          try {
            await db.worldEntry.create({
              data: { worldId: world.id, key: e.key || '', content: e.content, type: e.type || 'rule', priority: e.priority ?? 5, enabled: true },
            });
            entryCount++;
          } catch (err) { console.error('[Generate] Failed to create entry:', err); }
        }
      }

      // Create locations
      let locCount = 0;
      if (result.locations) {
        for (const l of result.locations) {
          try {
            await db.location.create({ data: { worldId: world.id, name: l.name, description: l.description || '' } });
            locCount++;
          } catch (err) { console.error('[Generate] Failed to create location:', err); }
        }
      }

      // Create communication methods
      let commCount = 0;
      if (result.communication_methods) {
        for (const c of result.communication_methods) {
          try {
            await db.communicationMethod.create({ data: { worldId: world.id, name: c.name, description: c.description || '' } });
            commCount++;
          } catch (err) { console.error('[Generate] Failed to create comm method:', err); }
        }
      }

      return NextResponse.json({
        worldId: world.id,
        result: `创建完成：${world.name}，${entryCount}条条目，${locCount}个位置，${commCount}种通信方式`,
      });

    } else if (type === 'story') {
      // Generate story for an existing world
      if (!worldId) return NextResponse.json({ error: 'worldId required' }, { status: 400 });

      const world = await db.worldBook.findUnique({
        where: { id: worldId },
        include: { locations: true },
      });
      if (!world) return NextResponse.json({ error: '世界不存在' }, { status: 404 });

      const locNames = world.locations.map(l => l.name).join('、') || '暂无位置';

      // Get recent conversations
      const sessions = await db.chatSession.findMany({
        where: { worldId },
        include: { messages: { orderBy: { createdAt: 'desc' }, take: 15 }, character: { select: { name: true } } },
        orderBy: { updatedAt: 'desc' }, take: 5,
      });
      const convText = sessions.flatMap(s =>
        s.messages.reverse().map(m => m.role === 'user' ? `[玩家] ${m.content}` : `[${s.character?.name}] ${m.content}`)
      ).slice(-30).join('\n');

      const prompt = `为世界"${world.name}"生成完整剧情。

现有位置: ${locNames}

最近对话:
${convText || '暂无对话'}

请返回JSON：
{
  "title": "剧情标题",
  "synopsis": "剧情概要（50-100字）",
  "main_plot": "主线剧情（100-200字）",
  "side_plots": [
    {"title": "支线标题", "description": "描述", "status": "进行中"}
  ],
  "events": [
    {"title": "事件标题", "description": "描述（50-100字）", "type": "main_plot|side_plot|character_development|world_event"}
  ],
  "character_arcs": [
    {"character_name": "角色名", "arc_description": "发展弧线", "current_stage": "当前阶段"}
  ],
  "new_characters": [
    {"name": "角色名", "description": "描述", "personality": "性格", "backstory": "背景"}
  ]
}

要求：
1. 基于对话中实际发生的事情生成剧情
2. 必须创建全新的角色，不要使用世界中已有的角色。每个新角色都要有完整的name、description、personality、backstory设定
3. 每个新角色都要有发展弧线，character_arcs中的character_name必须对应new_characters中的角色名
4. 如果剧情需要，new_characters可以包含多个新角色`;

      let aiContent = '';
      try {
        aiContent = await callAIForJSON(client, llmConfig, [
          { role: 'system', content: '只返回JSON，不要markdown代码块。' },
          { role: 'user', content: prompt },
        ], { temperature: 0.5, maxTokens: Math.min(configParams.maxTokens ?? 4096, 4096) });
      } catch (err) {
        return NextResponse.json({ error: `AI调用失败: ${err instanceof Error ? err.message : String(err)}` });
      }

      let result;
      try { result = extractJSON(aiContent); } catch { return NextResponse.json({ error: 'AI返回格式错误' }); }

      // Create story
      const story = await db.story.create({
        data: {
          worldId,
          title: result.title || `${world.name} 剧情`,
          synopsis: result.synopsis || '',
          mainPlot: result.main_plot || '',
          sidePlots: JSON.stringify(result.side_plots || []),
          events: JSON.stringify(result.events || []),
        },
      });

      // Create new characters and add to world
      let newCharCount = 0;
      const createdChars: { name: string; id: string }[] = [];
      if (result.new_characters) {
        for (const nc of result.new_characters) {
          try {
            const newChar = await db.character.create({
              data: { name: nc.name, description: nc.description || '', personality: nc.personality || '', backstory: nc.backstory || '', tags: '[]' },
            });
            await db.worldCharacter.create({ data: { worldId, characterId: newChar.id } });
            createdChars.push({ name: newChar.name, id: newChar.id });
            newCharCount++;
          } catch (err) { console.error('[Generate] Failed to create new character:', err); }
        }
      }

      // Create character arcs matched against newly created characters
      let arcCount = 0;
      if (result.character_arcs) {
        for (const arc of result.character_arcs) {
          const matched = createdChars.find(c => c.name === arc.character_name);
          if (!matched) continue;
          try {
            await db.characterArc.create({
              data: { storyId: story.id, characterId: matched.id, arcDescription: arc.arc_description || '', currentStage: arc.current_stage || '' },
            });
            arcCount++;
          } catch (err) { console.error('[Generate] Failed to create character arc:', err); }
        }
      }

      return NextResponse.json({
        id: story.id,
        storyId: story.id,
        result: `生成完成：${story.title}，${result.side_plots?.length || 0}条支线，${result.events?.length || 0}个事件，${arcCount}个角色弧线，${newCharCount}个新角色`,
      });
    }

    return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
  } catch (error) {
    console.error('[AI-Generate-Form] Error:', error);
    return NextResponse.json({ error: '生成失败' });
  }
}
