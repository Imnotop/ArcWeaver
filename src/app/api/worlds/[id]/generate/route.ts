import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createOpenAIClient, callAIForJSON, extractJSON } from '@/lib/ai-utils';

// POST /api/worlds/[id]/generate — AI generate world entries
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const world = await db.worldBook.findUnique({
      where: { id: worldId },
      include: {
        entries: true,
        worldCharacters: { include: { character: true } },
        locations: true,
      },
    });
    if (!world) return NextResponse.json({ error: 'World not found' }, { status: 404 });

    let llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    if (!llmConfig) llmConfig = await db.lLMConfig.findFirst();
    if (!llmConfig?.apiKey) return NextResponse.json({ error: 'API Key 未配置' }, { status: 400 });

    const client = createOpenAIClient(llmConfig);
    const configParams = llmConfig.parameters ? JSON.parse(llmConfig.parameters) : {};

    const charNames = world.worldCharacters.map(wc => wc.character.name).join('、') || '暂无角色';
    const locNames = world.locations.map(l => l.name).join('、') || '暂无位置';
    const existingEntries = world.entries.map(e => `[${e.type}] ${e.key || '无触发词'}: ${e.content.substring(0, 50)}`).join('\n') || '暂无条目';

    const prompt = `为世界"${world.name}"生成世界书条目。

世界描述: ${world.description || '暂无'}
角色: ${charNames}
位置: ${locNames}
已有条目:
${existingEntries}

请返回JSON：
{
  "entries": [
    {
      "key": "触发关键词（逗号分隔）",
      "content": "条目内容（50-150字）",
      "type": "rule|character|location|item|event",
      "priority": 0-10
    }
  ]
}

要求：
1. 生成3-5条有价值的世界书条目
2. 不要和已有条目重复
3. 可以补充世界规则、物品描述、地点信息等
4. 内容要具体，不要太笼统`;

    let aiContent = '';
    try {
      aiContent = await callAIForJSON(client, llmConfig, [
        { role: 'system', content: '你是世界观创作专家。只返回JSON，不要markdown代码块。' },
        { role: 'user', content: prompt },
      ], { temperature: 0.5, maxTokens: Math.min(configParams.maxTokens ?? 4096, 4096) });
    } catch (err) {
      return NextResponse.json({ error: `AI调用失败: ${err instanceof Error ? err.message : String(err)}` });
    }

    let result;
    try { result = extractJSON(aiContent); } catch {
      return NextResponse.json({ error: 'AI返回格式错误', aiResponse: aiContent });
    }

    let created = 0;
    if (result.entries) {
      for (const entry of result.entries) {
        try {
          await db.worldEntry.create({
            data: {
              worldId,
              key: entry.key || '',
              content: entry.content,
              type: entry.type || 'rule',
              priority: entry.priority ?? 5,
              enabled: true,
            },
          });
          created++;
        } catch (err) { console.error('[World-Generate] Failed to create entry:', err); }
      }
    }

    return NextResponse.json({
      result: `生成完成：添加了 ${created} 条世界书条目`,
      aiResponse: aiContent,
    });
  } catch (error) {
    console.error('[World-Generate] Error:', error);
    return NextResponse.json({ error: '生成失败' });
  }
}
