import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/worlds/[id]
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const world = await db.worldBook.findUnique({
      where: { id },
      include: {
        entries: { orderBy: { priority: 'desc' } },
        worldCharacters: { include: { character: true } },
      }
    });
    if (!world) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(world);
  } catch (error) {
    console.error('Failed to get world:', error);
    return NextResponse.json({ error: 'Failed to get world' }, { status: 500 });
  }
}

// PUT /api/worlds/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const world = await db.worldBook.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
      }
    });
    return NextResponse.json(world);
  } catch (error) {
    console.error('Failed to update world:', error);
    return NextResponse.json({ error: 'Failed to update world' }, { status: 500 });
  }
}

// DELETE /api/worlds/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.worldBook.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete world:', error);
    return NextResponse.json({ error: 'Failed to delete world' }, { status: 500 });
  }
}
