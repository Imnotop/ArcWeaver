import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/relationships - Get all relationships, optionally filtered by worldId or characterId
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const worldId = searchParams.get('worldId');
    const characterId = searchParams.get('characterId');

    const where: Record<string, unknown> = {};
    if (worldId) where.worldId = worldId;
    if (characterId) {
      where.OR = [
        { fromCharacterId: characterId },
        { toCharacterId: characterId },
      ];
    }

    const relationships = await db.relationship.findMany({
      where,
      include: {
        fromCharacter: { select: { id: true, name: true, avatar: true } },
        toCharacter: { select: { id: true, name: true, avatar: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json(relationships.map(r => ({
      ...r,
      history: JSON.parse(r.history || '[]'),
    })));
  } catch (error) {
    console.error('Failed to fetch relationships:', error);
    return NextResponse.json({ error: 'Failed to fetch relationships' }, { status: 500 });
  }
}

// POST /api/relationships - Create or update a relationship
// Uses upsert via the unique compound index to prevent race conditions
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { fromCharacterId, toCharacterId, targetName, type, label, strength, sentiment, trust, worldId, notes } = body;

    let resolvedToCharacterId = toCharacterId;

    // Support targetName lookup if toCharacterId not provided
    if (!resolvedToCharacterId && targetName) {
      const targetChar = await db.character.findFirst({ where: { name: targetName } });
      if (targetChar) {
        resolvedToCharacterId = targetChar.id;
      } else {
        return NextResponse.json({ error: `找不到角色 "${targetName}"` }, { status: 404 });
      }
    }

    if (!fromCharacterId || !resolvedToCharacterId) {
      return NextResponse.json({ error: 'fromCharacterId and toCharacterId (or targetName) are required' }, { status: 400 });
    }

    const effectiveWorldId = worldId || '';

    // Use upsert on the unique compound index to prevent race-condition duplicates
    const relationship = await db.relationship.upsert({
      where: {
        fromCharacterId_toCharacterId_worldId: {
          fromCharacterId,
          toCharacterId: resolvedToCharacterId,
          worldId: effectiveWorldId,
        }
      },
      update: {
        type: type || undefined,
        label: label !== undefined ? label : undefined,
        strength: strength !== undefined ? strength : undefined,
        sentiment: sentiment !== undefined ? sentiment : undefined,
        trust: trust !== undefined ? trust : undefined,
        notes: notes !== undefined ? notes : undefined,
      },
      create: {
        fromCharacterId,
        toCharacterId: resolvedToCharacterId,
        type: type || 'acquaintance',
        label: label || '',
        strength: strength ?? 50,
        sentiment: sentiment ?? 50,
        trust: trust ?? 50,
        worldId: effectiveWorldId,
        notes: notes || '',
      },
      include: {
        fromCharacter: { select: { id: true, name: true, avatar: true } },
        toCharacter: { select: { id: true, name: true, avatar: true } },
      }
    });

    return NextResponse.json({ ...relationship, history: JSON.parse(relationship.history || '[]') });
  } catch (error) {
    console.error('Failed to create relationship:', error);
    return NextResponse.json({ error: 'Failed to create relationship' }, { status: 500 });
  }
}
