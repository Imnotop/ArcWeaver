import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/sessions/[id]/move — Move character to a location
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const { characterId, locationId } = body;

    if (!characterId || !locationId) {
      return NextResponse.json({ error: 'characterId and locationId required' }, { status: 400 });
    }

    const session = await db.chatSession.findUnique({ where: { id: sessionId } });
    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

    const character = await db.character.findUnique({ where: { id: characterId } });
    const location = await db.location.findUnique({ where: { id: locationId } });
    if (!character || !location) return NextResponse.json({ error: 'Character or location not found' }, { status: 404 });

    // Find old location
    const oldLocChar = await db.locationCharacter.findFirst({ where: { characterId } });
    const oldLocation = oldLocChar
      ? await db.location.findUnique({ where: { id: oldLocChar.locationId } })
      : null;

    // Skip if already at this location
    if (oldLocChar?.locationId === locationId) {
      return NextResponse.json({ success: true, moved: false, location: location.name });
    }

    // Find which stories this character belongs to (used for group chat isolation)
    const charArcs = await db.characterArc.findMany({
      where: { characterId },
      select: { storyId: true, story: { select: { title: true } } },
    });

    // Remove from old location
    if (oldLocChar) {
      await db.locationCharacter.delete({
        where: { locationId_characterId: { locationId: oldLocChar.locationId, characterId } },
      });

      // Remove from old location's story-specific group chats
      for (const arc of charArcs) {
        const oldChatTitle = `${arc.story.title} - ${oldLocation?.name || ''}`;
        const oldGroupChat = await db.chatSession.findFirst({
          where: { isGroupChat: true, groupChatLocationId: oldLocChar.locationId, worldId: session.worldId || undefined, title: oldChatTitle },
        });
        if (oldGroupChat) {
          await db.groupChatMember.deleteMany({
            where: { sessionId: oldGroupChat.id, characterId },
          });
          await db.message.create({
            data: {
              sessionId: oldGroupChat.id,
              role: 'system',
              content: `${character.name} 离开了 ${oldLocation?.name || '未知位置'}`,
              type: 'movement',
            },
          });
        }
      }
    }

    // Add to new location
    const existing = await db.locationCharacter.findUnique({
      where: { locationId_characterId: { locationId, characterId } },
    });
    if (!existing) {
      await db.locationCharacter.create({ data: { locationId, characterId } });
    }

    // Update session locationId
    await db.chatSession.update({
      where: { id: sessionId },
      data: { locationId },
    });

    // Add to matching story-specific group chats at new location
    for (const arc of charArcs) {
      const chatTitle = `${arc.story.title} - ${location.name}`;
      const groupChat = await db.chatSession.findFirst({
        where: { isGroupChat: true, groupChatLocationId: locationId, worldId: session.worldId || undefined, title: chatTitle },
      });
      if (!groupChat) continue;

      const alreadyMember = await db.groupChatMember.findUnique({
        where: { sessionId_characterId: { sessionId: groupChat.id, characterId } },
      });
      if (!alreadyMember) {
        await db.groupChatMember.create({
          data: { sessionId: groupChat.id, characterId },
        });
      }
      await db.message.create({
        data: {
          sessionId: groupChat.id,
          role: 'system',
          content: `${character.name} 来到了 ${location.name}`,
          type: 'movement',
        },
      });
    }

    // Create system message in the 1-on-1 session
    const moveMsg = oldLocation
      ? `${character.name} 从 ${oldLocation.name} 移动到了 ${location.name}`
      : `${character.name} 移动到了 ${location.name}`;
    await db.message.create({
      data: {
        sessionId,
        role: 'system',
        content: moveMsg,
        type: 'movement',
      },
    });

    return NextResponse.json({ success: true, moved: true, location: location.name, oldLocation: oldLocation?.name });
  } catch (error) {
    console.error('Failed to move character:', error);
    return NextResponse.json({ error: 'Failed to move character' }, { status: 500 });
  }
}
