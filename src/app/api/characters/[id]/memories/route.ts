import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/characters/[id]/memories - Get all memories for a character
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const memories = await db.characterMemory.findMany({
      where: { characterId: id },
      orderBy: [
        { importance: 'desc' },
        { createdAt: 'desc' },
      ],
    });
    return NextResponse.json(memories.map(m => ({
      ...m,
      relatedCharIds: JSON.parse(m.relatedCharIds || '[]'),
    })));
  } catch (error) {
    console.error('Failed to fetch memories:', error);
    return NextResponse.json({ error: 'Failed to fetch memories' }, { status: 500 });
  }
}

// POST /api/characters/[id]/memories - Create a new memory
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const memory = await db.characterMemory.create({
      data: {
        characterId: id,
        type: body.type || 'experience',
        content: body.content,
        location: body.location || '',
        importance: body.importance ?? 5,
        relatedCharIds: JSON.stringify(body.relatedCharIds || []),
        context: body.context || '',
      }
    });
    return NextResponse.json({
      ...memory,
      relatedCharIds: JSON.parse(memory.relatedCharIds || '[]'),
    });
  } catch (error) {
    console.error('Failed to create memory:', error);
    return NextResponse.json({ error: 'Failed to create memory' }, { status: 500 });
  }
}

// DELETE /api/characters/[id]/memories - Delete a memory by query param
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const { searchParams } = new URL(request.url);
    const memoryId = searchParams.get('memoryId');
    if (!memoryId) {
      return NextResponse.json({ error: 'memoryId is required' }, { status: 400 });
    }
    await db.characterMemory.deleteMany({
      where: { id: memoryId, characterId: id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete memory:', error);
    return NextResponse.json({ error: 'Failed to delete memory' }, { status: 500 });
  }
}
