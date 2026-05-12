import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/characters/[id]
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const character = await db.character.findUnique({ where: { id } });
    if (!character) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ ...character, tags: JSON.parse(character.tags || '[]') });
  } catch (error) {
    console.error('Failed to get character:', error);
    return NextResponse.json({ error: 'Failed to get character' }, { status: 500 });
  }
}

// PUT /api/characters/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const character = await db.character.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.avatar !== undefined && { avatar: body.avatar }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.personality !== undefined && { personality: body.personality }),
        ...(body.backstory !== undefined && { backstory: body.backstory }),
        ...(body.systemPrompt !== undefined && { systemPrompt: body.systemPrompt }),
        ...(body.voiceId !== undefined && { voiceId: body.voiceId }),
        ...(body.tags !== undefined && { tags: JSON.stringify(body.tags) }),
      }
    });
    return NextResponse.json({ ...character, tags: JSON.parse(character.tags || '[]') });
  } catch (error) {
    console.error('Failed to update character:', error);
    return NextResponse.json({ error: 'Failed to update character' }, { status: 500 });
  }
}

// DELETE /api/characters/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.character.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete character:', error);
    return NextResponse.json({ error: 'Failed to delete character' }, { status: 500 });
  }
}
