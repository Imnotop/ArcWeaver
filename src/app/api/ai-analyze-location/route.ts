import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createOpenAIClient, callAIForJSON, extractJSON } from '@/lib/ai-utils';

// Move a character to a new location (shared logic)
async function moveCharacter(characterId: string, targetLocationId: string, worldId: string, sessionId: string) {
  const character = await db.character.findUnique({ where: { id: characterId } });
  if (!character) return;

  const oldLocChar = await db.locationCharacter.findFirst({
    where: { characterId },
    include: { location: { select: { name: true } } },
  });

  if (oldLocChar?.locationId === targetLocationId) return; // already there

  // Remove from old location
  if (oldLocChar) {
    await db.locationCharacter.delete({
      where: { locationId_characterId: { locationId: oldLocChar.locationId, characterId } },
    });
    const oldGroupChat = await db.chatSession.findFirst({
      where: { isGroupChat: true, groupChatLocationId: oldLocChar.locationId, worldId },
    });
    if (oldGroupChat) {
      await db.groupChatMember.deleteMany({ where: { sessionId: oldGroupChat.id, characterId } });
      await db.message.create({
        data: { sessionId: oldGroupChat.id, role: 'system', content: `${character.name} 离开了 ${oldLocChar.location.name}`, type: 'movement' },
      });
    }
  }

  // Add to new location
  const existing = await db.locationCharacter.findUnique({
    where: { locationId_characterId: { locationId: targetLocationId, characterId } },
  });
  if (!existing) {
    await db.locationCharacter.create({ data: { locationId: targetLocationId, characterId } });
  }

  // Add to new location's group chat
  const newGroupChat = await db.chatSession.findFirst({
    where: { isGroupChat: true, groupChatLocationId: targetLocationId, worldId },
  });
  if (newGroupChat) {
    const alreadyMember = await db.groupChatMember.findUnique({
      where: { sessionId_characterId: { sessionId: newGroupChat.id, characterId } },
    });
    if (!alreadyMember) {
      await db.groupChatMember.create({ data: { sessionId: newGroupChat.id, characterId } });
    }
    const newLoc = await db.location.findUnique({ where: { id: targetLocationId } });
    await db.message.create({
      data: { sessionId: newGroupChat.id, role: 'system', content: `${character.name} 来到了 ${newLoc?.name || '未知'}`, type: 'movement' },
    });
  }

  // System message in the current session
  const newLoc = await db.location.findUnique({ where: { id: targetLocationId } });
  const moveMsg = oldLocChar
    ? `${character.name} 从 ${oldLocChar.location.name} 移动到了 ${newLoc?.name || '未知'}`
    : `${character.name} 移动到了 ${newLoc?.name || '未知'}`;
  await db.message.create({
    data: { sessionId, role: 'system', content: moveMsg, type: 'movement' },
  });

  return { characterName: character.name, locationName: newLoc?.name || '未知', oldLocationName: oldLocChar?.location?.name };
}

// POST /api/ai-analyze-location
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, characterId, characterIds, worldId } = body;

    if (!sessionId || !worldId) {
      return NextResponse.json({ error: 'sessionId and worldId required' }, { status: 400 });
    }

    // Determine which characters to analyze and validate they belong to this world
    const rawIds: string[] = characterIds || (characterId ? [characterId] : []);
    if (rawIds.length === 0) return NextResponse.json({ moved: false });

    // Validate characters belong to this world
    const worldChars = await db.worldCharacter.findMany({
      where: { worldId, characterId: { in: rawIds } },
      select: { characterId: true },
    });
    const ids = worldChars.map(wc => wc.characterId);
    if (ids.length === 0) return NextResponse.json({ moved: false });

    // Get LLM config
    let llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    if (!llmConfig) llmConfig = await db.lLMConfig.findFirst();
    if (!llmConfig?.apiKey) return NextResponse.json({ moved: false });

    // Fetch messages: find the 3rd latest user message, then get everything after it (3 rounds)
    const allRecent = await db.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    // Find the 3rd latest user message index
    let userCount = 0;
    let thirdUserIdx = -1;
    for (let i = 0; i < allRecent.length; i++) {
      if (allRecent[i].role === 'user') {
        userCount++;
        if (userCount === 3) { thirdUserIdx = i; break; }
      }
    }
    // If fewer than 3 user messages, take all
    const startIdx = thirdUserIdx >= 0 ? thirdUserIdx : allRecent.length - 1;

    // Take from the start index to the end (chronological)
    const relevantMessages = allRecent.slice(0, startIdx + 1).reverse();
    if (relevantMessages.length < 2) return NextResponse.json({ moved: false });

    // Build conversation text — only include actual dialogue, filter out system/movement messages
    const dialogueMessages = relevantMessages.filter(m => m.role === 'user' || m.role === 'assistant');
    const conversationText = dialogueMessages.map(m => {
      if (m.role === 'user') return `[玩家] ${m.content}`;
      return m.content;
    }).join('\n');

    // Get all locations
    let locations = await db.location.findMany({ where: { worldId } });
    if (locations.length === 0) return NextResponse.json({ moved: false });
    const locNames = locations.map(l => l.name).join('、');

    // Get characters info
    const characters = await db.character.findMany({ where: { id: { in: ids } } });
    const charNames = characters.map(c => c.name).join('、');

    // Get current positions
    const currentPositions = await db.locationCharacter.findMany({
      where: { characterId: { in: ids } },
      include: { location: { select: { name: true } }, character: { select: { name: true } } },
    });
    const positionText = currentPositions.map(cp => `${cp.character.name} 在 ${cp.location.name}`).join('、') || '都还没有位置';

    const prompt = `分析以下对话，判断哪些角色移动了位置，以及是否提到了新地点。

已有位置: ${locNames}
角色: ${charNames}
当前位置: ${positionText}

对话:
${conversationText}

请返回JSON：
{
  "moves": [
    {"character_name": "角色名", "location": "目标位置名"}
  ],
  "new_locations": [
    {"name": "地点名", "description": "地点描述"}
  ]
}

移动规则（必须同时满足两个条件，缺一不可）：
1. 玩家明确发出了移动指令（如"去XX"、"我们去XX吧"、"出发去XX"）
2. 角色同意了并且看起来真的去了（如"好的走吧"、"到了！"、"我们到了"）
不算移动：只是提到地点没说要去、角色不同意、只是讨论、已在该位置、只是回忆某个地方
重要：只根据对话内容判断，不要推测或假设。如果没有明确的移动指令和确认，返回空moves数组。

新地点规则：
- 对话中明确出现的地点名称，不在已有位置列表中
- description 要根据对话上下文推断
- 抽象概念不算（如"远方"、"那里"）`;

    const client = createOpenAIClient(llmConfig);
    let aiContent = '';
    try {
      aiContent = await callAIForJSON(client, llmConfig, [
        { role: 'system', content: '只返回JSON。' },
        { role: 'user', content: prompt },
      ], { temperature: 0.1, maxTokens: 4096 });
    } catch (err) {
      return NextResponse.json({ moved: false, prompt, aiResponse: `AI调用失败: ${err instanceof Error ? err.message : String(err)}` });
    }

    let result;
    try { result = extractJSON(aiContent); } catch { return NextResponse.json({ moved: false, prompt, aiResponse: aiContent }); }

    // Create new locations if detected
    let createdLocations: string[] = [];
    if (result.new_locations && Array.isArray(result.new_locations)) {
      for (const loc of result.new_locations) {
        if (!loc || typeof loc !== 'object' || !loc.name) continue;
        const exists = locations.find(l => l.name === loc.name);
        if (!exists) {
          try {
            await db.location.create({ data: { worldId, name: loc.name, description: loc.description || '' } });
            createdLocations.push(loc.name);
          } catch (err) { console.error('[Location] Failed to create new location:', err); }
        }
      }
      if (createdLocations.length > 0) {
        locations = await db.location.findMany({ where: { worldId } });
      }
    }

    // Execute moves
    const moves = result.moves || [];
    const movedCharacters: Array<{ characterName: string; locationName: string }> = [];

    for (const move of moves) {
      if (!move.character_name || !move.location) continue;
      const character = characters.find(c => c.name === move.character_name);
      if (!character) continue;
      const targetLocation = locations.find(l => l.name === move.location);
      if (!targetLocation) continue;

      const moveResult = await moveCharacter(character.id, targetLocation.id, worldId, sessionId);
      if (moveResult) movedCharacters.push(moveResult);
    }

    // Update session locationId when characters move
    if (movedCharacters.length > 0) {
      const firstMove = moves[0];
      if (firstMove) {
        const loc = locations.find(l => l.name === firstMove.location);
        if (loc) {
          await db.chatSession.update({ where: { id: sessionId }, data: { locationId: loc.id } });
        }
      }
    }

    const moved = movedCharacters.length > 0;
    const locationSummary = movedCharacters.map(m => `${m.characterName}→${m.locationName}`).join('、');

    return NextResponse.json({
      moved,
      location: locationSummary || undefined,
      prompt,
      aiResponse: aiContent,
      newLocations: createdLocations,
    });
  } catch (error) {
    console.error('[AI-Analyze-Location] Error:', error);
    return NextResponse.json({ moved: false });
  }
}
