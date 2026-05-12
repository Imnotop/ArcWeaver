import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/sessions/[id]/messages
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const messages = await db.message.findMany({
      where: { sessionId: id },
      orderBy: { createdAt: 'asc' },
      include: { character: true }
    });
    return NextResponse.json(messages);
  } catch (error) {
    console.error('Failed to get messages:', error);
    return NextResponse.json({ error: 'Failed to get messages' }, { status: 500 });
  }
}

// POST /api/sessions/[id]/messages - Save a message
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const body = await request.json();
    const message = await db.message.create({
      data: {
        sessionId,
        role: body.role || 'user',
        characterId: body.characterId || null,
        content: body.content,
        type: body.type || 'dialogue',
        ttsAudioUrl: body.ttsAudioUrl || '',
        parentId: body.parentId || '',
      }
    });
    // Update session message count
    await db.chatSession.update({
      where: { id: sessionId },
      data: { messageCount: { increment: 1 } }
    });
    return NextResponse.json(message, { status: 201 });
  } catch (error) {
    console.error('Failed to create message:', error);
    return NextResponse.json({ error: 'Failed to create message' }, { status: 500 });
  }
}
