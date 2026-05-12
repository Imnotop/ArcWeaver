import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/stories
export async function GET() {
  try {
    const stories = await db.story.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { world: true, arcRecords: { include: { character: true } } }
    });
    return NextResponse.json(stories.map(s => ({
      ...s,
      worldId: s.worldId,
      arcRecords: s.arcRecords?.map((r: any) => ({ characterId: r.characterId })) || [],
      sidePlots: JSON.parse(s.sidePlots || '[]'),
      characterArcs: JSON.parse(s.characterArcs || '[]'),
      events: JSON.parse(s.events || '[]'),
    })));
  } catch (error) {
    console.error('Failed to list stories:', error);
    return NextResponse.json({ error: 'Failed to list stories' }, { status: 500 });
  }
}

// POST /api/stories
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const story = await db.story.create({
      data: {
        worldId: body.worldId,
        title: body.title,
        synopsis: body.synopsis || '',
        mainPlot: body.mainPlot || '',
        sidePlots: JSON.stringify(body.sidePlots || []),
        characterArcs: JSON.stringify(body.characterArcs || []),
        events: JSON.stringify(body.events || []),
      },
      include: { world: true }
    });
    return NextResponse.json({
      ...story,
      sidePlots: JSON.parse(story.sidePlots || '[]'),
      characterArcs: JSON.parse(story.characterArcs || '[]'),
      events: JSON.parse(story.events || '[]'),
    }, { status: 201 });
  } catch (error) {
    console.error('Failed to create story:', error);
    return NextResponse.json({ error: 'Failed to create story' }, { status: 500 });
  }
}
