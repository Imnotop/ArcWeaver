import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// PUT /api/communication-methods/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const method = await db.communicationMethod.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
      },
    });
    return NextResponse.json(method);
  } catch (error) {
    console.error('Failed to update communication method:', error);
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
  }
}

// DELETE /api/communication-methods/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.communicationMethod.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete communication method:', error);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
