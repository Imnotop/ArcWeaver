import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/worlds/[id]/characters - List characters in a world
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const worldChars = await db.worldCharacter.findMany({
      where: { worldId },
      include: {
        character: {
          select: {
            id: true,
            name: true,
            avatar: true,
            description: true,
            personality: true,
            tags: true,
          }
        }
      }
    });
    const result = worldChars.map(wc => ({
      id: wc.character.id,
      name: wc.character.name,
      avatar: wc.character.avatar,
      description: wc.character.description,
      personality: wc.character.personality,
      tags: JSON.parse(wc.character.tags || '[]'),
      roleInWorld: wc.roleInWorld,
    }));
    return NextResponse.json(result);
  } catch (error) {
    console.error('Failed to list world characters:', error);
    return NextResponse.json({ error: 'Failed to list world characters' }, { status: 500 });
  }
}

// POST /api/worlds/[id]/characters - Add character to world
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    const body = await request.json();
    const wc = await db.worldCharacter.create({
      data: {
        worldId,
        characterId: body.characterId,
        roleInWorld: body.roleInWorld || '',
      }
    });
    return NextResponse.json(wc, { status: 201 });
  } catch (error) {
    console.error('Failed to add character to world:', error);
    return NextResponse.json({ error: 'Failed to add character to world' }, { status: 500 });
  }
}

// DELETE /api/worlds/[id]/characters - Remove character from world
// Uses query parameter ?characterId=xxx instead of request body for Windows/proxy compatibility
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: worldId } = await params;
    // Use query parameter instead of body — many proxies/CDNs strip DELETE body
    const { searchParams } = new URL(request.url);
    const characterId = searchParams.get('characterId');

    if (!characterId) return NextResponse.json({ error: 'characterId query parameter required' }, { status: 400 });

    await db.worldCharacter.delete({
      where: {
        worldId_characterId: {
          worldId,
          characterId,
        }
      }
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to remove character from world:', error);
    return NextResponse.json({ error: 'Failed to remove character from world' }, { status: 500 });
  }
}
