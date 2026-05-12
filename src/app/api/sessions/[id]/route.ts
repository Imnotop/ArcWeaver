import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/sessions/[id]
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await db.chatSession.findUnique({
      where: { id },
      include: {
        character: true,
        world: { include: { entries: true, locations: { include: { locationChars: { include: { character: true } } } } } },
        messages: { orderBy: { createdAt: 'asc' } },
        groupMembers: { include: { character: true } },
      }
    });
    if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({
      ...session,
      tags: JSON.parse(session.tags || '[]'),
      memberCount: session.isGroupChat ? session.groupMembers.length : 0,
    });
  } catch (error) {
    console.error('Failed to get session:', error);
    return NextResponse.json({ error: 'Failed to get session' }, { status: 500 });
  }
}

// PUT /api/sessions/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const session = await db.chatSession.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.characterId !== undefined && { characterId: body.characterId }),
        ...(body.worldId !== undefined && { worldId: body.worldId }),
        ...(body.llmConfigId !== undefined && { llmConfigId: body.llmConfigId }),
        ...(body.promptTemplateId !== undefined && { promptTemplateId: body.promptTemplateId }),
        ...(body.autonomyLevel !== undefined && { autonomyLevel: body.autonomyLevel }),
        ...(body.tags !== undefined && { tags: JSON.stringify(body.tags) }),
        ...(body.notes !== undefined && { notes: body.notes }),
        ...(body.messageCount !== undefined && { messageCount: body.messageCount }),
        ...(body.totalTokens !== undefined && { totalTokens: body.totalTokens }),
      },
      include: { character: true, groupMembers: { include: { character: true } } }
    });
    return NextResponse.json({
      ...session,
      tags: JSON.parse(session.tags || '[]'),
      memberCount: session.isGroupChat ? session.groupMembers.length : 0,
    });
  } catch (error) {
    console.error('Failed to update session:', error);
    return NextResponse.json({ error: 'Failed to update session' }, { status: 500 });
  }
}

// DELETE /api/sessions/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.chatSession.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete session:', error);
    return NextResponse.json({ error: 'Failed to delete session' }, { status: 500 });
  }
}
