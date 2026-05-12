import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/worlds/[id]/locations
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const locations = await db.location.findMany({
      where: { worldId },
      include: { locationChars: { include: { character: { select: { id: true, name: true, avatar: true } } } } },
      orderBy: { createdAt: 'asc' },
    });
    return NextResponse.json(locations);
  } catch (error) {
    console.error('Failed to list locations:', error);
    return NextResponse.json({ error: 'Failed to list locations' }, { status: 500 });
  }
}

// POST /api/worlds/[id]/locations
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const body = await request.json();
    const location = await db.location.create({
      data: {
        worldId,
        name: body.name,
        description: body.description || '',
      },
    });
    return NextResponse.json(location, { status: 201 });
  } catch (error) {
    console.error('Failed to create location:', error);
    return NextResponse.json({ error: 'Failed to create location' }, { status: 500 });
  }
}
