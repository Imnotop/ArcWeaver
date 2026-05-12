import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// PUT /api/relationships/[id] - Update a relationship
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const { type, label, strength, sentiment, trust, notes, historyEntry } = body;

    const existing = await db.relationship.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Relationship not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (type !== undefined) updateData.type = type;
    if (label !== undefined) updateData.label = label;
    if (strength !== undefined) updateData.strength = Math.max(0, Math.min(100, strength));
    if (sentiment !== undefined) updateData.sentiment = Math.max(0, Math.min(100, sentiment));
    if (trust !== undefined) updateData.trust = Math.max(0, Math.min(100, trust));
    if (notes !== undefined) updateData.notes = notes;

    // Append history entry
    if (historyEntry) {
      const currentHistory = JSON.parse(existing.history || '[]');
      currentHistory.push({
        ...historyEntry,
        timestamp: new Date().toISOString(),
      });
      // Keep only last 50 history entries
      updateData.history = JSON.stringify(currentHistory.slice(-50));
    }

    const updated = await db.relationship.update({
      where: { id },
      data: updateData,
      include: {
        fromCharacter: { select: { id: true, name: true, avatar: true } },
        toCharacter: { select: { id: true, name: true, avatar: true } },
      }
    });

    return NextResponse.json({ ...updated, history: JSON.parse(updated.history || '[]') });
  } catch (error) {
    console.error('Failed to update relationship:', error);
    return NextResponse.json({ error: 'Failed to update relationship' }, { status: 500 });
  }
}

// DELETE /api/relationships/[id] - Delete a relationship
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    await db.relationship.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete relationship:', error);
    return NextResponse.json({ error: 'Failed to delete relationship' }, { status: 500 });
  }
}
