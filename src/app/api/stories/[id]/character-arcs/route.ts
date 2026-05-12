import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/stories/[id]/character-arcs
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storyId } = await params;
    const body = await request.json();

    if (!body.characterId) {
      return NextResponse.json({ error: 'characterId is required' }, { status: 400 });
    }

    const arc = await db.characterArc.create({
      data: {
        storyId,
        characterId: body.characterId,
        arcDescription: body.arcDescription || '',
        currentStage: body.currentStage || '初始阶段',
        development: JSON.stringify([]),
      },
      include: { character: true },
    });

    return NextResponse.json(arc, { status: 201 });
  } catch (error) {
    console.error('Failed to create character arc:', error);
    return NextResponse.json({ error: 'Failed to create character arc' }, { status: 500 });
  }
}

// DELETE /api/stories/[id]/character-arcs?characterId=xxx
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storyId } = await params;
    const characterId = request.nextUrl.searchParams.get('characterId');

    if (!characterId) {
      return NextResponse.json({ error: 'characterId is required' }, { status: 400 });
    }

    await db.characterArc.delete({
      where: {
        storyId_characterId: { storyId, characterId },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete character arc:', error);
    return NextResponse.json({ error: 'Failed to delete character arc' }, { status: 500 });
  }
}
