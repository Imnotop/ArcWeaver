import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/worlds
export async function GET() {
  try {
    const worlds = await db.worldBook.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { entries: true, worldCharacters: true } } }
    });
    return NextResponse.json(worlds);
  } catch (error) {
    console.error('Failed to list worlds:', error);
    return NextResponse.json({ error: 'Failed to list worlds' }, { status: 500 });
  }
}

// POST /api/worlds
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const world = await db.worldBook.create({
      data: { name: body.name, description: body.description || '' }
    });
    return NextResponse.json(world, { status: 201 });
  } catch (error) {
    console.error('Failed to create world:', error);
    return NextResponse.json({ error: 'Failed to create world' }, { status: 500 });
  }
}
