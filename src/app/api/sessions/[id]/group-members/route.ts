import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/sessions/[id]/group-members — Add a member to group chat (world-validated)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const { characterId } = body;

    if (!characterId) return NextResponse.json({ error: 'characterId required' }, { status: 400 });

    // Get session to find worldId
    const session = await db.chatSession.findUnique({ where: { id: sessionId }, select: { worldId: true } });
    if (!session?.worldId) return NextResponse.json({ error: 'Session has no world' }, { status: 400 });

    // Validate character belongs to this world
    const worldChar = await db.worldCharacter.findUnique({
      where: { worldId_characterId: { worldId: session.worldId, characterId } },
    });
    if (!worldChar) return NextResponse.json({ error: 'Character does not belong to this world' }, { status: 403 });

    const existing = await db.groupChatMember.findUnique({
      where: { sessionId_characterId: { sessionId, characterId } },
    });
    if (existing) return NextResponse.json({ success: true, alreadyMember: true });

    await db.groupChatMember.create({
      data: { sessionId, characterId },
    });

    const character = await db.character.findUnique({ where: { id: characterId } });
    if (character) {
      await db.message.create({
        data: {
          sessionId,
          role: 'system',
          content: `${character.name} 加入了群聊`,
          type: 'event',
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to add group member:', error);
    return NextResponse.json({ error: 'Failed to add member' }, { status: 500 });
  }
}

// DELETE /api/sessions/[id]/group-members — Remove a member from group chat
// Uses query parameter ?characterId=xxx instead of request body for Windows/proxy compatibility
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    // Use query parameter instead of body — many proxies/CDNs strip DELETE body
    const { searchParams } = new URL(request.url);
    const characterId = searchParams.get('characterId');

    if (!characterId) return NextResponse.json({ error: 'characterId query parameter required' }, { status: 400 });

    const character = await db.character.findUnique({ where: { id: characterId } });

    await db.groupChatMember.deleteMany({
      where: { sessionId, characterId },
    });

    if (character) {
      await db.message.create({
        data: {
          sessionId,
          role: 'system',
          content: `${character.name} 退出了群聊`,
          type: 'event',
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to remove group member:', error);
    return NextResponse.json({ error: 'Failed to remove member' }, { status: 500 });
  }
}
