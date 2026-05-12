import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/stories/[id]
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const story = await db.story.findUnique({
      where: { id },
      include: { world: true, arcRecords: { include: { character: true } } }
    });
    if (!story) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({
      ...story,
      sidePlots: JSON.parse(story.sidePlots || '[]'),
      characterArcs: JSON.parse(story.characterArcs || '[]'),
      events: JSON.parse(story.events || '[]'),
    });
  } catch (error) {
    console.error('Failed to get story:', error);
    return NextResponse.json({ error: 'Failed to get story' }, { status: 500 });
  }
}

// PUT /api/stories/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const story = await db.story.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.synopsis !== undefined && { synopsis: body.synopsis }),
        ...(body.mainPlot !== undefined && { mainPlot: body.mainPlot }),
        ...(body.sidePlots !== undefined && { sidePlots: JSON.stringify(body.sidePlots) }),
        ...(body.characterArcs !== undefined && { characterArcs: JSON.stringify(body.characterArcs) }),
        ...(body.events !== undefined && { events: JSON.stringify(body.events) }),
      }
    });
    return NextResponse.json({
      ...story,
      sidePlots: JSON.parse(story.sidePlots || '[]'),
      characterArcs: JSON.parse(story.characterArcs || '[]'),
      events: JSON.parse(story.events || '[]'),
    });
  } catch (error) {
    console.error('Failed to update story:', error);
    return NextResponse.json({ error: 'Failed to update story' }, { status: 500 });
  }
}

// DELETE /api/stories/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.story.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete story:', error);
    return NextResponse.json({ error: 'Failed to delete story' }, { status: 500 });
  }
}
