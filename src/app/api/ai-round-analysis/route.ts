import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createOpenAIClient, callAIForJSON, extractJSON } from '@/lib/ai-utils';
import { normalizeRelType, getInverseType, getInverseLabel } from '@/lib/relationship-utils';

// POST /api/ai-round-analysis — Comprehensive analysis every 10 rounds
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, worldId, characterIds } = body;

    if (!worldId) return NextResponse.json({ error: 'worldId required' }, { status: 400 });

    // Get LLM config
    let llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    if (!llmConfig) llmConfig = await db.lLMConfig.findFirst();
    if (!llmConfig?.apiKey) return NextResponse.json({ error: 'API Key 未配置' }, { status: 400 });

    const client = createOpenAIClient(llmConfig);
    const configParams = llmConfig.parameters ? JSON.parse(llmConfig.parameters) : {};

    // Get player character name
    const playerChar = await db.character.findFirst({
      where: { OR: [{ tags: { contains: '"player"' } }, { name: '玩家' }] },
    });
    const playerCharName = playerChar?.name || '玩家';

    // Get all sessions for this world (1-on-1 + group chat)
    const sessions = await db.chatSession.findMany({
      where: { worldId },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 20 }, character: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
    });

    // Collect all messages with timestamps, then sort by time
    const allMessages: Array<{ time: Date; text: string }> = [];
    for (const s of sessions) {
      const prefix = s.isGroupChat ? '[群聊]' : '';
      for (const m of s.messages) {
        if (m.role === 'system') continue;
        const label = m.role === 'user' ? `${prefix}[玩家]` : `${prefix}[${s.character?.name || '角色'}]`;
        allMessages.push({ time: m.createdAt, text: `${label} ${m.content}` });
      }
    }
    // Sort by time ascending and take last 60
    allMessages.sort((a, b) => a.time.getTime() - b.time.getTime());
    const conversationText = allMessages.slice(-60).map(m => m.text).join('\n');

    // Get existing data for comparison
    const allWorldChars = await db.worldCharacter.findMany({
      where: { worldId },
      include: { character: { select: { id: true, name: true, description: true, personality: true, backstory: true } } },
    });
    // Filter by characterIds if provided (story-scoped analysis)
    const charIdFilter = Array.isArray(characterIds) && characterIds.length > 0 ? characterIds : null;
    const worldChars = charIdFilter
      ? allWorldChars.filter(wc => charIdFilter.includes(wc.characterId))
      : allWorldChars;
    const worldCharIds = worldChars.map(wc => wc.characterId);
    const existingCharNames = worldChars.map(wc => wc.character.name);

    const existingMemories = await db.characterMemory.findMany({
      where: { characterId: { in: worldCharIds } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const existingPlans = await db.characterPlan.findMany({
      where: { characterId: { in: worldCharIds } },
    });

    const existingRelsAll = await db.relationship.findMany({
      where: { worldId },
      include: { fromCharacter: { select: { name: true } }, toCharacter: { select: { name: true } } },
    });
    // Filter relationships to only include those involving the target characters
    const existingRels = charIdFilter
      ? existingRelsAll.filter(r => worldCharIds.includes(r.fromCharacterId) || worldCharIds.includes(r.toCharacterId))
      : existingRelsAll;

    const stories = await db.story.findMany({
      where: { worldId },
      include: { arcRecords: { include: { character: { select: { name: true } } } } },
    });

    const locations = await db.location.findMany({ where: { worldId } });

    // Build existing data summary for the prompt
    const charSummary = worldChars.map(wc => {
      const mems = existingMemories.filter(m => m.characterId === wc.characterId).slice(0, 3);
      const plans = existingPlans.filter(p => p.characterId === wc.characterId && p.status === 'active');
      return `${wc.character.name}: ${wc.character.description || '无描述'}\n  记忆: ${mems.map(m => m.content).join('; ') || '无'}\n  计划: ${plans.map(p => p.title).join('; ') || '无'}`;
    }).join('\n\n');

    const relSummary = existingRels.map(r =>
      `${r.fromCharacter.name} → ${r.toCharacter.name}: ${r.label || r.type} (紧密${r.strength}, 好感${r.sentiment}, 信任${r.trust})`
    ).join('\n');

    const storySummary = stories.map(s => `主线: ${s.mainPlot || '无'}\n概要: ${s.synopsis || '无'}`).join('\n') || '暂无剧情';

    const locNames = locations.map(l => l.name).join('、') || '暂无位置';

    const prompt = `你是一个专业的角色扮演世界分析师。请分析以下对话，提取所有有价值的信息。

=== 对话记录 ===
${conversationText}

=== 现有角色 ===
${charSummary}

=== 现有关系 ===
${relSummary || '暂无关系'}

=== 现有剧情 ===
${storySummary}

=== 现有位置 ===
${locNames}

请返回JSON：
{
  "character_updates": [
    {
      "name": "角色名",
      "new_memories": [
        {"type": "experience|event|encounter|discovery", "content": "经历内容30-80字", "importance": 1-10}
      ],
      "plan_updates": [
        {"action": "create|update|complete", "title": "计划标题", "description": "描述", "priority": 1-10, "status": "active|completed", "existing_title": "如果是update/complete，对应已有计划标题"}
      ]
    }
  ],
  "relationship_updates": [
    {
      "from": "角色A名",
      "to": "角色B名",
      "type": "friend|enemy|rival|ally|lover|family|mentor|student|acquaintance|colleague",
      "label": "A对B的关系标签",
      "reverse_label": "B对A的关系标签",
      "strength": 0-100,
      "sentiment": 0-100,
      "trust": 0-100,
      "reason": "依据"
    }
  ],
  "new_characters": [
    {"name": "角色名", "description": "描述", "personality": "性格"}
  ]
}

要求：
1. 经历记忆只添加新的，不要重复已有的
2. 计划可以创建新的或更新已有状态
3. 关系必须双向分析（A对B和B对A可能不同）
4. 只提取对话中明确提到的新角色
5. 剧情从对话中实际发生的事件提取，不要编造
6. 所有内容必须来自对话，不要脑补`;

    console.log('[Round-Analysis] Prompt length:', prompt.length, 'Chars:', worldChars.length);

    let aiContent = '';
    try {
      aiContent = await callAIForJSON(client, llmConfig, [
        { role: 'system', content: '你是角色扮演世界分析师。只返回JSON，不要markdown代码块。' },
        { role: 'user', content: prompt },
      ], { temperature: 0.3, maxTokens: Math.min(configParams.maxTokens ?? 8192, 8192) });
    } catch (err) {
      console.error('[Round-Analysis] AI call failed:', err);
      return NextResponse.json({ error: `AI调用失败: ${err instanceof Error ? err.message : String(err)}`, prompt });
    }

    console.log('[Round-Analysis] AI response length:', aiContent.length);

    let result;
    try {
      result = extractJSON(aiContent);
    } catch {
      // Try to recover truncated JSON by closing open brackets
      try {
        let fixed = aiContent.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        // Remove trailing incomplete entries
        const lastComplete = Math.max(fixed.lastIndexOf('},'), fixed.lastIndexOf('],'));
        if (lastComplete > 0) fixed = fixed.substring(0, lastComplete + 1);
        // Close open brackets
        const opens = (fixed.match(/\[/g) || []).length - (fixed.match(/\]/g) || []).length;
        const openBraces = (fixed.match(/\{/g) || []).length - (fixed.match(/\}/g) || []).length;
        for (let i = 0; i < opens; i++) fixed += ']';
        for (let i = 0; i < openBraces; i++) fixed += '}';
        result = extractJSON(fixed);
      } catch {
        console.error('[Round-Analysis] JSON parse failed:', aiContent.substring(0, 200));
        return NextResponse.json({ error: 'AI返回格式错误', prompt, aiResponse: aiContent });
      }
    }

    const summary: string[] = [];

    // ========== 1. Character Memories & Plans ==========
    if (result.character_updates) {
      for (const cu of result.character_updates) {
        const wc = worldChars.find(w => w.character.name === cu.name);
        if (!wc) continue;

        // Add memories (only add, never modify)
        if (cu.new_memories) {
          console.log('[Round-Analysis] Adding', cu.new_memories.length, 'memories for', cu.name);
          for (const mem of cu.new_memories) {
            try {
              await db.characterMemory.create({
                data: {
                  characterId: wc.characterId,
                  type: mem.type || 'experience',
                  content: mem.content,
                  importance: mem.importance ?? 5,
                },
              });
            } catch (err) { console.error('[Round-Analysis] Failed to create memory:', err); }
          }
          if (cu.new_memories.length > 0) summary.push(`${cu.name}: +${cu.new_memories.length}条记忆`);
        }

        // Plan updates
        if (cu.plan_updates) {
          for (const plan of cu.plan_updates) {
            try {
              if (plan.action === 'create' || !plan.existing_title) {
                await db.characterPlan.create({
                  data: {
                    characterId: wc.characterId,
                    title: plan.title || '未命名计划',
                    description: plan.description || '',
                    status: plan.status || 'active',
                    priority: plan.priority ?? 5,
                  },
                });
              } else {
                const existing = existingPlans.find(p => p.title === plan.existing_title && p.characterId === wc.characterId);
                if (existing) {
                  await db.characterPlan.update({
                    where: { id: existing.id },
                    data: {
                      status: plan.status || existing.status,
                      description: plan.description || existing.description,
                      priority: plan.priority ?? existing.priority,
                    },
                  });
                }
              }
            } catch (err) { console.error('[Round-Analysis] Failed to update plan:', err); }
          }
        }
      }
    }

    // ========== 2. Relationships ==========
    if (result.relationship_updates) {
      for (const rel of result.relationship_updates) {
        const fromChar = worldChars.find(w => w.character.name === rel.from);
        const toChar = worldChars.find(w => w.character.name === rel.to);
        if (!fromChar || !toChar || fromChar.characterId === toChar.characterId) continue;

        const normalizedType = normalizeRelType(rel.type);
        const strength = Math.max(0, Math.min(100, rel.strength ?? 50));
        const sentiment = Math.max(0, Math.min(100, rel.sentiment ?? 50));
        const trust = Math.max(0, Math.min(100, rel.trust ?? 50));

        try {
          // Forward relationship
          const existing = existingRels.find(r => r.fromCharacterId === fromChar.characterId && r.toCharacterId === toChar.characterId);
          const historyEntry = {
            timestamp: new Date().toISOString(),
            type: normalizedType,
            strengthChange: existing ? strength - existing.strength : strength - 50,
            sentimentChange: existing ? sentiment - existing.sentiment : sentiment - 50,
            trustChange: existing ? trust - existing.trust : trust - 50,
            reason: rel.reason,
          };
          const currentHistory = existing ? [...JSON.parse(existing.history || '[]'), historyEntry] : [historyEntry];

          await db.relationship.upsert({
            where: { fromCharacterId_toCharacterId_worldId: { fromCharacterId: fromChar.characterId, toCharacterId: toChar.characterId, worldId } },
            create: { fromCharacterId: fromChar.characterId, toCharacterId: toChar.characterId, type: normalizedType, label: rel.label || '', strength, sentiment, trust, worldId, history: JSON.stringify(currentHistory.slice(-50)) },
            update: { type: normalizedType, label: rel.label, strength, sentiment, trust, history: JSON.stringify(currentHistory.slice(-50)) },
          });

          // Reverse relationship
          const inverseType = getInverseType(normalizedType);
          const reverseLabel = rel.reverse_label || getInverseLabel(normalizedType, rel.label);
          const reverseExisting = existingRels.find(r => r.fromCharacterId === toChar.characterId && r.toCharacterId === fromChar.characterId);
          const reverseHistory = reverseExisting ? [...JSON.parse(reverseExisting.history || '[]'), { ...historyEntry, type: inverseType }] : [{ ...historyEntry, type: inverseType }];

          await db.relationship.upsert({
            where: { fromCharacterId_toCharacterId_worldId: { fromCharacterId: toChar.characterId, toCharacterId: fromChar.characterId, worldId } },
            create: { fromCharacterId: toChar.characterId, toCharacterId: fromChar.characterId, type: inverseType, label: reverseLabel, strength, sentiment, trust, worldId, history: JSON.stringify(reverseHistory.slice(-50)) },
            update: { type: inverseType, label: reverseLabel, strength, sentiment, trust, history: JSON.stringify(reverseHistory.slice(-50)) },
          });
        } catch (err) { console.error('[Round-Analysis] Failed to update relationship:', err); }
      }
      if (result.relationship_updates.length > 0) summary.push(`更新了${result.relationship_updates.length}条关系`);
    }

    // ========== 3. New Characters ==========
    if (result.new_characters) {
      for (const nc of result.new_characters) {
        if (!nc.name || existingCharNames.includes(nc.name)) continue;
        try {
          const newChar = await db.character.create({
            data: { name: nc.name, description: nc.description || '', personality: nc.personality || '', tags: '[]' },
          });
          await db.worldCharacter.create({
            data: { worldId, characterId: newChar.id, roleInWorld: '' },
          });
          summary.push(`新角色: ${nc.name}`);
        } catch (err) { console.error('[Round-Analysis] Failed to create new character:', err); }
      }
    }

    return NextResponse.json({
      result: summary.length > 0 ? `分析完成: ${summary.join('，')}` : '没有需要更新的内容',
      summary,
      prompt,
      aiResponse: aiContent,
    });
  } catch (error) {
    console.error('[AI-Round-Analysis] Error:', error);
    return NextResponse.json({ error: '分析失败' });
  }
}
