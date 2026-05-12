import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/sessions
export async function GET() {
  try {
    const sessions = await db.chatSession.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        character: true,
        groupMembers: { include: { character: true } },
      }
    });
    const result = sessions.map(s => ({
      ...s,
      tags: JSON.parse(s.tags || '[]'),
      memberCount: s.isGroupChat ? s.groupMembers.length : 0,
    }));
    return NextResponse.json(result);
  } catch (error) {
    console.error('Failed to list sessions:', error);
    return NextResponse.json({ error: 'Failed to list sessions' }, { status: 500 });
  }
}

// POST /api/sessions
// If a session with the same characterId+worldId already exists, return it instead of creating a new one
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const characterId = body.characterId || null;
    const worldId = body.worldId || null;

    // Validate character belongs to this world
    if (characterId && worldId) {
      const worldChar = await db.worldCharacter.findUnique({
        where: { worldId_characterId: { worldId, characterId } },
      });
      if (!worldChar) {
        return NextResponse.json({ error: '角色不属于该世界' }, { status: 403 });
      }
    }

    // Check if an existing session with this character+world combo exists
    if (characterId) {
      const existing = await db.chatSession.findFirst({
        where: {
          characterId,
          ...(worldId ? { worldId } : { worldId: null }),
          isGroupChat: false, // Don't match group chat sessions
        },
        include: { character: true },
        orderBy: { updatedAt: 'desc' },
      });

      if (existing) {
        // Return existing session instead of creating a duplicate
        return NextResponse.json({
          ...existing,
          tags: JSON.parse(existing.tags || '[]'),
          _existing: true, // Flag to indicate this is an existing session
        });
      }
    }

    const session = await db.chatSession.create({
      data: {
        title: body.title || '新对话',
        characterId,
        worldId,
        llmConfigId: body.llmConfigId || '',
        promptTemplateId: body.promptTemplateId || '',
        autonomyLevel: body.autonomyLevel || 'medium',
        tags: JSON.stringify(body.tags || []),
        notes: body.notes || '',
      },
      include: { character: true }
    });
    return NextResponse.json({ ...session, tags: JSON.parse(session.tags || '[]') }, { status: 201 });
  } catch (error) {
    console.error('Failed to create session:', error);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 });
  }
}
