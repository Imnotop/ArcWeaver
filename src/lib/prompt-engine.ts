import { db } from '@/lib/db';
import { REL_TYPE_LABELS } from '@/lib/constants';

function replaceVariables(template: string, vars: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }
  return result;
}

function assembleJailbreak(rules: Array<{ content: string; position: string; enabled: boolean }>): {
  systemStart: string;
  systemEnd: string;
  userPrefix: string;
  userSuffix: string;
} {
  const enabled = rules.filter(r => r.enabled);
  return {
    systemStart: enabled.filter(r => r.position === 'system_start').map(r => r.content).join('\n'),
    systemEnd: enabled.filter(r => r.position === 'system_end').map(r => r.content).join('\n'),
    userPrefix: enabled.filter(r => r.position === 'user_prefix').map(r => r.content).join('\n'),
    userSuffix: enabled.filter(r => r.position === 'user_suffix').map(r => r.content).join('\n'),
  };
}

export async function buildPrompt(sessionId: string, userMessage: string): Promise<{
  messages: Array<{ role: string; content: string }>;
  systemPrompt: string;
}> {
  const session = await db.chatSession.findUnique({
    where: { id: sessionId },
    include: {
      character: true,
      world: {
        include: {
          entries: { where: { enabled: true }, orderBy: { priority: 'desc' } },
        }
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 50,
      }
    }
  });

  if (!session) throw new Error('Session not found');

  // ========== Group Chat Branch ==========
  if (session.isGroupChat) {
    return buildGroupChatPrompt(session, userMessage);
  }

  // ========== 1-on-1 Chat Branch (original logic) ==========
  const character = session.character;
  const world = session.world;
  const entries = world?.entries || [];

  // ========== Player Character (scoped to world) ==========
  let playerContext = '';
  const playerWorldChars = session.worldId ? await db.worldCharacter.findMany({
    where: { worldId: session.worldId },
    include: { character: true },
  }) : [];
  const playerChar = playerWorldChars.find(wc => {
    try { return JSON.parse(wc.character.tags || '[]').includes('player'); } catch { return false; }
  })?.character || await db.character.findFirst({
    where: { OR: [{ tags: { contains: 'player' } }, { name: '玩家' }] },
  });
  if (playerChar) {
    playerContext = `【重要 - 对话者身份】\n与你对话的人名叫"${playerChar.name}"。你必须始终用"${playerChar.name}"来称呼对方，绝不能叫错名字或用其他名字(如"艾莉丝"等)称呼对方。\n名称: ${playerChar.name}\n描述: ${playerChar.description || '无'}\n性格: ${playerChar.personality || '无'}\n背景: ${playerChar.backstory || '无'}`;

    // Get player's relationships with this character
    if (session.characterId) {
      const playerRel = await db.relationship.findFirst({
        where: {
          OR: [
            { fromCharacterId: playerChar.id, toCharacterId: session.characterId },
            { fromCharacterId: session.characterId, toCharacterId: playerChar.id },
          ],
          ...(session.worldId ? { worldId: session.worldId } : {}),
        }
      });
      if (playerRel) {
        playerContext += `\n你与${playerChar.name}的关系: ${playerRel.label || REL_TYPE_LABELS[playerRel.type] || playerRel.type} (紧密度${playerRel.strength}, 好感${playerRel.sentiment}, 信任${playerRel.trust})`;
      }
    }
  }

  // Build world info from entries
  const alwaysInject = entries.filter(e => !e.key || e.key === '').map(e => e.content).join('\n');
  const keywordEntries = entries.filter(e => e.key && e.key !== '');
  const triggeredEntries = keywordEntries
    .filter(e => {
      const keywords = e.key!.split(',').map(k => k.trim().toLowerCase());
      return keywords.some(k => userMessage.toLowerCase().includes(k));
    })
    .map(e => e.content)
    .join('\n');

  const worldInfo = [alwaysInject, triggeredEntries].filter(Boolean).join('\n\n');

  // Build location context
  let locationDesc = '';
  if (session.locationId && world) {
    const loc = world.locations?.find((l: { id: string }) => l.id === session.locationId);
    if (loc) {
      const charsHere = (loc as { locationChars?: Array<{ character: { name: string } }> }).locationChars?.map(lc => lc.character.name).join('、') || '';
      locationDesc = `当前位置: ${loc.name}`;
      if (loc.description) locationDesc += `\n${loc.description}`;
      if (charsHere) locationDesc += `\n在场角色: ${charsHere}`;
    }
  }

  // ========== Story Context (enhanced) ==========
  let storyContext = '';
  if (session.worldId) {
    const stories = await db.story.findMany({
      where: { worldId: session.worldId },
      include: { arcRecords: { include: { character: true } } }
    });
    if (stories.length > 0) {
      const story = stories[0];
      storyContext = `主线剧情: ${story.mainPlot || ''}\n剧情概要: ${story.synopsis || ''}`;
      const events: Array<{ description: string }> = story.events ? JSON.parse(story.events) : [];
      if (events.length > 0) {
        storyContext += `\n近期事件: ${events.slice(-5).map(e => e.description).join('; ')}`;
      }
      // Include character arcs for context
      const thisCharArc = story.arcRecords.find(a => a.characterId === session.characterId);
      if (thisCharArc) {
        storyContext += `\n你的角色发展弧: ${thisCharArc.arcDescription || '无'} (当前阶段: ${thisCharArc.currentStage || '未知'})`;
      }
      // Side plots status
      const sidePlots: Array<{ title: string; status: string; description: string }> = JSON.parse(story.sidePlots || '[]');
      const activeSidePlots = sidePlots.filter(sp => sp.status === 'active');
      if (activeSidePlots.length > 0) {
        storyContext += '\n进行中的支线: ' + activeSidePlots.map(sp => sp.title).join(', ');
      }
    }
  }

  // ========== Character Memory Context ==========
  let memoryContext = '';
  if (session.characterId) {
    const memories = await db.characterMemory.findMany({
      where: { characterId: session.characterId },
      orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
      take: 15,
    });
    if (memories.length > 0) {
      memoryContext = '你的重要记忆:\n' + memories.map(m => {
        const loc = m.location ? ` (${m.location})` : '';
        return `- [${m.type}] ${m.content}${loc}`;
      }).join('\n');
    }

    // Build relationship context
    const relationships = await db.relationship.findMany({
      where: {
        OR: [
          { fromCharacterId: session.characterId },
          { toCharacterId: session.characterId },
        ],
        ...(session.worldId ? { worldId: session.worldId } : {}),
      },
      include: {
        fromCharacter: { select: { name: true } },
        toCharacter: { select: { name: true } },
      }
    });
    if (relationships.length > 0) {
      const relText = relationships.map(r => {
        const isFromMe = r.fromCharacterId === session.characterId;
        const otherName = isFromMe ? r.toCharacter.name : r.fromCharacter.name;
        const relLabel = r.label || REL_TYPE_LABELS[r.type] || r.type;
        return `- ${otherName}: ${relLabel} (紧密度${r.strength}, 好感${r.sentiment}, 信任${r.trust})`;
      }).join('\n');
      memoryContext += (memoryContext ? '\n\n' : '') + '你认识的人:\n' + relText;
    }

    // Build plan context
    const plans = await db.characterPlan.findMany({
      where: { characterId: session.characterId, status: 'active' },
      orderBy: { priority: 'desc' },
      take: 5,
    });
    if (plans.length > 0) {
      const planText = plans.map(p => `- ${p.title}${p.description ? ': ' + p.description : ''}${p.deadline ? ' (期限: ' + p.deadline + ')' : ''}`).join('\n');
      memoryContext += (memoryContext ? '\n\n' : '') + '你当前的打算:\n' + planText;
    }
  }

  // Load template
  let template = null;
  if (session.promptTemplateId) {
    template = await db.promptTemplate.findUnique({ where: { id: session.promptTemplateId } });
  }
  if (!template) {
    template = await db.promptTemplate.findFirst({ where: {} });
  }

  // Template variables
  const vars: Record<string, string> = {
    char: character?.name || '助手',
    user: playerChar?.name || '玩家',
    description: character?.description || '',
    personality: character?.personality || '',
    scenario: locationDesc,
    world_info: worldInfo,
    location: locationDesc,
    story_context: storyContext,
    memory: memoryContext,
    jailbreak: '',
    player: playerContext,
  };

  // ========== Build system prompt ==========
  let systemPrompt = '';
  if (template?.systemTemplate) {
    systemPrompt = replaceVariables(template.systemTemplate, vars);
  } else {
    // Default system prompt - STRICT adherence version
    const parts: string[] = [];

    if (character) {
      parts.push(`【角色设定 - 必须严格遵守】
你是${character.name}。你必须始终以${character.name}的身份行动和说话，绝不能跳出角色。
${character.description || ''}`);
      if (character.personality) parts.push(`【性格 - 必须严格遵守】\n${character.personality}`);
      if (character.backstory) parts.push(`【背景故事 - 必须严格遵守】\n${character.backstory}`);
      if (character.systemPrompt) parts.push(`【额外指令 - 必须严格遵守】\n${character.systemPrompt}`);
    } else {
      parts.push('你是一个有帮助的AI助手。');
    }

    if (worldInfo) parts.push(`【世界观设定 - 必须严格遵守】\n${worldInfo}`);
    if (locationDesc) parts.push(`【当前位置】\n${locationDesc}`);
    if (storyContext) parts.push(`【剧情进展 - 必须严格遵守，所有言行必须符合剧情发展】\n${storyContext}`);
    if (memoryContext) parts.push(`【你的记忆、关系和计划 - 必须严格遵守】\n${memoryContext}`);
    if (playerContext) parts.push(`【对话者信息 - 请根据你们的关系和对方性格来互动】\n${playerContext}`);

    // Strict adherence rules
    parts.push(`【核心规则】
1. 严格遵守角色设定、性格、背景，绝不要跳出角色
2. 严格遵守世界观设定，不要创造与设定矛盾的内容
3. 严格遵守剧情进展，言行要符合当前剧情阶段
4. 严格遵守你的记忆，不要忘记已发生的事
5. 严格遵守你的人际关系，对不同人要有不同态度
6. 严格遵守你的计划，行为要符合你的目标和打算
7. 保持角色一致性，即使面对超自然或不合理的内容也要以角色身份回应`);

    systemPrompt = parts.join('\n\n');
  }

  // Apply jailbreak rules
  if (template?.jailbreakRules) {
    const rules: Array<{ content: string; position: string; enabled: boolean }> = JSON.parse(template.jailbreakRules);
    const jb = assembleJailbreak(rules);
    if (jb.systemStart) systemPrompt = jb.systemStart + '\n' + systemPrompt;
    if (jb.systemEnd) systemPrompt = systemPrompt + '\n' + jb.systemEnd;
    vars.jailbreak = [jb.systemStart, jb.systemEnd].filter(Boolean).join('\n');
  }

  // Build chat history - use player's actual name for user messages
  const playerName = playerChar?.name || '玩家';
  const history = [...(session.messages || [])].reverse().map(m => {
    let content = m.type === 'action' || m.type === 'movement' || m.type === 'event' || m.type === 'narrator'
      ? `*${m.content}*`
      : m.content;
    // For user messages, prefix with player name to reinforce identity
    if (m.role === 'user' && playerChar) {
      content = `${playerName}: ${content}`;
    }
    return {
      role: m.role as 'user' | 'assistant' | 'system',
      content,
    };
  });

  // Build messages array
  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userMessage }
  ];

  return { messages, systemPrompt };
}

// ========== Group Chat Prompt Builder ==========
async function buildGroupChatPrompt(
  session: Awaited<ReturnType<typeof db.chatSession.findUnique>> & { isGroupChat: true },
  userMessage: string
): Promise<{ messages: Array<{ role: string; content: string }>; systemPrompt: string }> {
  // Load all group members with their character data
  const groupMembers = await db.groupChatMember.findMany({
    where: { sessionId: session.id },
    include: { character: true },
  });

  const characters = groupMembers.map(m => m.character);
  const world = session.world;
  const entries = world?.entries || [];

  // ========== Player Character (scoped to world) ==========
  const gcPlayerWorldChars = session.worldId ? await db.worldCharacter.findMany({
    where: { worldId: session.worldId },
    include: { character: true },
  }) : [];
  const playerChar = gcPlayerWorldChars.find(wc => {
    try { return JSON.parse(wc.character.tags || '[]').includes('player'); } catch { return false; }
  })?.character || await db.character.findFirst({
    where: { OR: [{ tags: { contains: 'player' } }, { name: '玩家' }] },
  });
  const playerName = playerChar?.name || '玩家';

  // Build world info from entries
  const alwaysInject = entries.filter(e => !e.key || e.key === '').map(e => e.content).join('\n');
  const keywordEntries = entries.filter(e => e.key && e.key !== '');
  const triggeredEntries = keywordEntries
    .filter(e => {
      const keywords = e.key!.split(',').map(k => k.trim().toLowerCase());
      return keywords.some(k => userMessage.toLowerCase().includes(k));
    })
    .map(e => e.content)
    .join('\n');

  const worldInfo = [alwaysInject, triggeredEntries].filter(Boolean).join('\n\n');

  // Build location context for group chat
  let locationDesc = '';
  if (session.groupChatLocationId && world) {
    const loc = world.locations?.find((l: { id: string }) => l.id === session.groupChatLocationId);
    if (loc) {
      locationDesc = `当前位置: ${loc.name}`;
      if (loc.description) locationDesc += `\n${loc.description}`;
    }
  }

  // ========== Story Context ==========
  const charNameSet = new Set(characters.map(c => c.name));
  let storyContext = '';
  if (session.worldId) {
    const stories = await db.story.findMany({
      where: { worldId: session.worldId },
      include: { arcRecords: { include: { character: true } } }
    });
    if (stories.length > 0) {
      const story = stories[0];
      storyContext = `主线剧情: ${story.mainPlot || ''}\n剧情概要: ${story.synopsis || ''}`;
      const events: Array<{ description: string }> = story.events ? JSON.parse(story.events) : [];
      if (events.length > 0) {
        storyContext += `\n近期事件: ${events.slice(-5).map(e => e.description).join('; ')}`;
      }
      // Side plots
      const sidePlots: Array<{ title: string; status: string; description: string }> = JSON.parse(story.sidePlots || '[]');
      const activeSidePlots = sidePlots.filter(sp => sp.status === 'active');
      if (activeSidePlots.length > 0) {
        storyContext += '\n进行中的支线: ' + activeSidePlots.map(sp => sp.title).join(', ');
      }
      // Only include arcs for group member characters
      const relevantArcs = story.arcRecords.filter(arc => charNameSet.has(arc.character.name));
      if (relevantArcs.length > 0) {
        storyContext += '\n角色弧线: ' + relevantArcs.map(arc => `${arc.character.name}(${arc.currentStage || '进行中'}): ${arc.arcDescription || ''}`).join('; ');
      }
    }
  }

  // ========== Build character descriptions for group chat ==========
  const characterDescriptions = await Promise.all(characters.map(async (char) => {
    let charDesc = `--- ${char.name} ---`;
    if (char.description) charDesc += `\n描述: ${char.description}`;
    if (char.personality) charDesc += `\n性格: ${char.personality}`;
    if (char.backstory) charDesc += `\n背景: ${char.backstory}`;
    if (char.systemPrompt) charDesc += `\n额外指令: ${char.systemPrompt}`;

    // Get this character's memories
    const memories = await db.characterMemory.findMany({
      where: { characterId: char.id },
      orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
      take: 8,
    });
    if (memories.length > 0) {
      charDesc += '\n重要记忆: ' + memories.map(m => `[${m.type}] ${m.content}`).join('; ');
    }

    // Get this character's plans
    const plans = await db.characterPlan.findMany({
      where: { characterId: char.id, status: 'active' },
      orderBy: { priority: 'desc' },
      take: 3,
    });
    if (plans.length > 0) {
      charDesc += '\n当前打算: ' + plans.map(p => p.title).join(', ');
    }

    // Get relationships between characters at this location
    const charIds = characters.map(c => c.id);
    const relationships = await db.relationship.findMany({
      where: {
        OR: [
          { fromCharacterId: char.id, toCharacterId: { in: charIds } },
          { toCharacterId: char.id, fromCharacterId: { in: charIds } },
        ],
        ...(session.worldId ? { worldId: session.worldId } : {}),
      },
      include: {
        fromCharacter: { select: { name: true } },
        toCharacter: { select: { name: true } },
      }
    });
    if (relationships.length > 0) {
      const relText = relationships.map(r => {
        const otherName = r.fromCharacterId === char.id ? r.toCharacter.name : r.fromCharacter.name;
        const relLabel = r.label || REL_TYPE_LABELS[r.type] || r.type;
        return `${otherName}(${relLabel}, 好感${r.sentiment})`;
      }).join('; ');
      charDesc += '\n与在场角色关系: ' + relText;
    }

    // Relationship with player
    if (playerChar) {
      const playerRel = await db.relationship.findFirst({
        where: {
          OR: [
            { fromCharacterId: char.id, toCharacterId: playerChar.id },
            { fromCharacterId: playerChar.id, toCharacterId: char.id },
          ],
          ...(session.worldId ? { worldId: session.worldId } : {}),
        }
      });
      if (playerRel) {
        charDesc += `\n与${playerName}的关系: ${playerRel.label || REL_TYPE_LABELS[playerRel.type] || playerRel.type} (好感${playerRel.sentiment})`;
      }
    }

    return charDesc;
  }));

  // ========== Build System Prompt ==========
  const parts: string[] = [];

  const charNames = characters.map(c => c.name).join('、');
  const formatExamples = characters.length === 1
    ? `格式示例：\n[${characters[0]?.name || '角色'}] 说话内容`
    : `格式示例：\n${characters.map((c, i) => `[${c?.name || `角色${i + 1}`}] 说话内容`).join('\n')}`;

  parts.push(`【群聊角色扮演 - 多角色对话】
你同时扮演以下${characters.length}个角色：${charNames}。当角色需要说话或行动时，用 [角色名] 作为前缀标注是谁在说话。
每个角色必须严格遵守自己的性格、背景和关系，保持角色一致性。
${characters.length > 1 ? '根据对话内容，选择最合适的角色来回应，可以有多个角色依次发言。' : `你只能扮演 ${characters[0]?.name || '该角色'}，不要扮演任何其他角色。输出时必须使用 [${characters[0]?.name || '角色名'}] 前缀。`}
${formatExamples}

重要：你只能扮演上述列出的角色（${charNames}），绝对不能扮演或输出任何未列出的角色名。
${characters.length > 1 ? '鼓励多个角色参与对话，保持角色之间的互动和交流。' : ''}`);

  parts.push(`【在场角色设定 - 必须严格遵守】\n${characterDescriptions.join('\n\n')}`);

  if (playerChar) {
    parts.push(`【对话者身份 - 重要】\n与你对话的人名叫"${playerName}"。所有角色必须始终用"${playerName}"来称呼对方。
${playerChar.description || ''}
${playerChar.personality ? '性格: ' + playerChar.personality : ''}
${playerChar.backstory ? '背景: ' + playerChar.backstory : ''}`);
  }

  if (worldInfo) parts.push(`【世界观设定 - 必须严格遵守】\n${worldInfo}`);
  if (locationDesc) parts.push(`【当前位置】\n${locationDesc}`);
  if (storyContext) parts.push(`【剧情进展 - 必须严格遵守】\n${storyContext}`);

  parts.push(`【核心规则】
1. 每个角色必须严格遵守自己的设定、性格、背景，绝不能跳出角色
2. 严格遵守世界观设定，不要创造与设定矛盾的内容
3. 使用 [角色名] 前缀标注每个角色的发言
4. 角色之间可以互动和对话，体现他们之间的关系
5. 多个角色应该轮流发言，保持对话的多样性和互动性，不要总是让同一个角色说话
6. 当玩家的话涉及多个角色或在场所有人时，应该让相关的角色都做出回应
7. 角色的态度和语气必须反映其与说话对象的关系
8. 可以在对话中穿插角色的动作描写，用*动作*格式`);

  const systemPrompt = parts.join('\n\n');

  // Build chat history
  const history = [...(session.messages || [])].reverse().map(m => {
    let content = m.type === 'action' || m.type === 'movement' || m.type === 'event' || m.type === 'narrator'
      ? `*${m.content}*`
      : m.content;
    // For user messages, prefix with player name
    if (m.role === 'user' && playerChar) {
      content = `${playerName}: ${content}`;
    }
    return {
      role: m.role as 'user' | 'assistant' | 'system',
      content,
    };
  });

  // Build messages array
  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userMessage }
  ];

  return { messages, systemPrompt };
}
