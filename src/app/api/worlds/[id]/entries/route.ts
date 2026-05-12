import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/worlds/[id]/entries - Add entry
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const body = await request.json();
    const entry = await db.worldEntry.create({
      data: {
        worldId,
        key: body.key || '',
        content: body.content,
        type: body.type || 'rule',
        priority: body.priority || 0,
        enabled: body.enabled !== undefined ? body.enabled : true,
      }
    });
    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error('Failed to create entry:', error);
    return NextResponse.json({ error: 'Failed to create entry' }, { status: 500 });
  }
}
