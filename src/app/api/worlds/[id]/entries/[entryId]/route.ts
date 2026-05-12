import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// PUT /api/worlds/[id]/entries/[entryId]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; entryId: string }> }
) {
  try {
    const { entryId } = await params;
    const body = await request.json();
    const entry = await db.worldEntry.update({
      where: { id: entryId },
      data: {
        ...(body.key !== undefined && { key: body.key }),
        ...(body.content !== undefined && { content: body.content }),
        ...(body.type !== undefined && { type: body.type }),
        ...(body.priority !== undefined && { priority: body.priority }),
        ...(body.enabled !== undefined && { enabled: body.enabled }),
      }
    });
    return NextResponse.json(entry);
  } catch (error) {
    console.error('Failed to update entry:', error);
    return NextResponse.json({ error: 'Failed to update entry' }, { status: 500 });
  }
}

// DELETE /api/worlds/[id]/entries/[entryId]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; entryId: string }> }
) {
  try {
    const { entryId } = await params;
    await db.worldEntry.delete({ where: { id: entryId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete entry:', error);
    return NextResponse.json({ error: 'Failed to delete entry' }, { status: 500 });
  }
}
