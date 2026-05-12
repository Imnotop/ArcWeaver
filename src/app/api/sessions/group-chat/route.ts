import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/sessions/group-chat — Create or enter a location group chat (story-scoped)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { worldId, locationId, storyId } = body;

    if (!worldId || !locationId) {
      return NextResponse.json({ error: 'worldId and locationId required' }, { status: 400 });
    }

    const location = await db.location.findUnique({
      where: { id: locationId },
      include: { locationChars: { include: { character: { select: { id: true, name: true, tags: true } } } } },
    });
    if (!location) return NextResponse.json({ error: 'Location not found' }, { status: 404 });

    // Get story name for title
    let storyName = '';
    let storyCharIds: Set<string> | null = null;
    if (storyId) {
      const story = await db.story.findUnique({ where: { id: storyId } });
      storyName = story?.title || '';
      // Get characters in this story
      const arcs = await db.characterArc.findMany({ where: { storyId }, select: { characterId: true } });
      storyCharIds = new Set(arcs.map(a => a.characterId));
    }

    // Filter: only characters at this location AND in this story (if storyId provided)
    const eligibleChars = location.locationChars.filter(lc => {
      try { if (JSON.parse(lc.character.tags || '[]').includes('player')) return false; } catch { /* keep */ }
      if (storyCharIds && !storyCharIds.has(lc.characterId)) return false;
      return true;
    });

    const chatTitle = storyName ? `${storyName} - ${location.name}` : `${location.name} 群聊`;

    // Find existing group chat: match location + world + title (story-specific)
    let session = await db.chatSession.findFirst({
      where: { isGroupChat: true, groupChatLocationId: locationId, worldId, title: chatTitle },
      include: { groupMembers: true },
    });

    if (session) {
      // Sync members
      const currentCharIds = new Set(eligibleChars.map(lc => lc.characterId));
      const existingMemberIds = new Set(session.groupMembers.map(m => m.characterId));

      for (const charId of currentCharIds) {
        if (!existingMemberIds.has(charId)) {
          await db.groupChatMember.create({ data: { sessionId: session.id, characterId: charId } });
          const charName = eligibleChars.find(lc => lc.characterId === charId)?.character.name || '未知角色';
          await db.message.create({
            data: { sessionId: session.id, role: 'system', content: `${charName} 来到了 ${location.name}`, type: 'movement' },
          });
        }
      }

      for (const member of session.groupMembers) {
        if (!currentCharIds.has(member.characterId)) {
          const char = await db.character.findUnique({ where: { id: member.characterId } });
          await db.groupChatMember.delete({ where: { id: member.id } });
          await db.message.create({
            data: { sessionId: session.id, role: 'system', content: `${char?.name || '未知角色'} 离开了 ${location.name}`, type: 'movement' },
          });
        }
      }
    } else {
      session = await db.chatSession.create({
        data: {
          title: chatTitle,
          worldId,
          isGroupChat: true,
          groupChatLocationId: locationId,
          groupMembers: { create: eligibleChars.map(lc => ({ characterId: lc.characterId })) },
        },
        include: { groupMembers: true },
      });
    }

    const result = await db.chatSession.findUnique({
      where: { id: session.id },
      include: {
        character: true,
        groupMembers: { include: { character: true } },
        world: { include: { entries: true, locations: { include: { locationChars: { include: { character: true } } } } } },
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error('Failed to create/sync group chat:', error);
    return NextResponse.json({ error: 'Failed to create group chat' }, { status: 500 });
  }
}
