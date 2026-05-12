import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/worlds/[id]/communication-methods
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const methods = await db.communicationMethod.findMany({
      where: { worldId },
      orderBy: { createdAt: 'asc' },
    });
    return NextResponse.json(methods);
  } catch (error) {
    console.error('Failed to list communication methods:', error);
    return NextResponse.json({ error: 'Failed to list' }, { status: 500 });
  }
}

// POST /api/worlds/[id]/communication-methods
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const body = await request.json();
    const method = await db.communicationMethod.create({
      data: { worldId, name: body.name, description: body.description || '' },
    });
    return NextResponse.json(method, { status: 201 });
  } catch (error) {
    console.error('Failed to create communication method:', error);
    return NextResponse.json({ error: 'Failed to create' }, { status: 500 });
  }
}
