import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/sessions/communication-chat — Create a communication group chat
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { worldId, communicationMethodId, title } = body;

    if (!worldId || !communicationMethodId) {
      return NextResponse.json({ error: 'worldId and communicationMethodId required' }, { status: 400 });
    }

    const method = await db.communicationMethod.findUnique({ where: { id: communicationMethodId } });
    if (!method) return NextResponse.json({ error: 'Communication method not found' }, { status: 404 });
    if (method.worldId !== worldId) return NextResponse.json({ error: 'Communication method does not belong to this world' }, { status: 403 });

    const session = await db.chatSession.create({
      data: {
        title: title || `${method.name} 群聊`,
        worldId,
        isGroupChat: true,
        communicationMethodId,
      },
      include: { groupMembers: { include: { character: true } } },
    });

    return NextResponse.json(session, { status: 201 });
  } catch (error) {
    console.error('Failed to create communication chat:', error);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}
