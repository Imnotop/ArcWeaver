import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/player-character - Get current player character
export async function GET() {
  try {
    const player = await db.character.findFirst({
      where: { tags: { contains: '"player"' } },
      include: {
        memories: { orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }], take: 20 },
        plans: { where: { status: 'active' }, orderBy: { priority: 'desc' } },
        relationshipsFrom: { include: { toCharacter: { select: { id: true, name: true, avatar: true } } } },
        relationshipsTo: { include: { fromCharacter: { select: { id: true, name: true, avatar: true } } } },
        characterArcs: { include: { story: { select: { id: true, title: true } } } },
        worldCharacters: { include: { world: { select: { id: true, name: true } } } },
      }
    });

    if (!player) {
      return NextResponse.json(null);
    }

    // Build relationships from both directions
    const relationships = [
      ...player.relationshipsFrom.map(r => ({
        id: r.id,
        characterId: r.toCharacter.id,
        characterName: r.toCharacter.name,
        type: r.type,
        label: r.label,
        strength: r.strength,
        sentiment: r.sentiment,
        trust: r.trust,
      })),
      ...player.relationshipsTo.map(r => ({
        id: r.id,
        characterId: r.fromCharacter.id,
        characterName: r.fromCharacter.name,
        type: r.type,
        label: r.label,
        strength: r.strength,
        sentiment: r.sentiment,
        trust: r.trust,
      })),
    ];

    return NextResponse.json({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      description: player.description,
      personality: player.personality,
      backstory: player.backstory,
      systemPrompt: player.systemPrompt,
      tags: JSON.parse(player.tags || '[]'),
      memories: player.memories.map(m => ({
        id: m.id,
        type: m.type,
        content: m.content,
        location: m.location,
        importance: m.importance,
        createdAt: m.createdAt,
      })),
      plans: player.plans.map(p => ({
        id: p.id,
        title: p.title,
        description: p.description,
        status: p.status,
        priority: p.priority,
      })),
      relationships,
      arcs: player.characterArcs.map(a => ({
        storyId: a.story.id,
        storyTitle: a.story.title,
        arcDescription: a.arcDescription,
        currentStage: a.currentStage,
      })),
      worlds: player.worldCharacters.map(wc => ({
        worldId: wc.world.id,
        worldName: wc.world.name,
        roleInWorld: wc.roleInWorld,
      })),
    });
  } catch (error) {
    console.error('Failed to get player character:', error);
    return NextResponse.json({ error: 'Failed to get player character' }, { status: 500 });
  }
}

// POST /api/player-character - Create or update player character
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, description, personality, backstory, systemPrompt, worldId, roleInWorld } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: '名称不能为空' }, { status: 400 });
    }

    // Check if player character already exists
    const existing = await db.character.findFirst({
      where: { tags: { contains: '"player"' } }
    });

    let player;
    if (existing) {
      // Update existing player
      player = await db.character.update({
        where: { id: existing.id },
        data: {
          name: name.trim(),
          description: description || existing.description,
          personality: personality || existing.personality,
          backstory: backstory || existing.backstory,
          systemPrompt: systemPrompt || existing.systemPrompt,
        }
      });
    } else {
      // Create new player
      player = await db.character.create({
        data: {
          name: name.trim(),
          description: description || '',
          personality: personality || '',
          backstory: backstory || '',
          systemPrompt: systemPrompt || '',
          tags: JSON.stringify(['player']),
        }
      });
    }

    // Add to world if specified
    if (worldId && player) {
      const existingLink = await db.worldCharacter.findUnique({
        where: { worldId_characterId: { worldId, characterId: player.id } }
      });
      if (!existingLink) {
        await db.worldCharacter.create({
          data: {
            worldId,
            characterId: player.id,
            roleInWorld: roleInWorld || '主角',
          }
        });
      } else if (roleInWorld) {
        await db.worldCharacter.update({
          where: { worldId_characterId: { worldId, characterId: player.id } },
          data: { roleInWorld }
        });
      }
    }

    return NextResponse.json({
      id: player.id,
      name: player.name,
      description: player.description,
      personality: player.personality,
      backstory: player.backstory,
      tags: JSON.parse(player.tags || '[]'),
    });
  } catch (error) {
    console.error('Failed to save player character:', error);
    return NextResponse.json({ error: 'Failed to save player character' }, { status: 500 });
  }
}

// DELETE /api/player-character - Remove player character from a world
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const worldId = searchParams.get('worldId');

    const player = await db.character.findFirst({
      where: { tags: { contains: '"player"' } }
    });

    if (!player) {
      return NextResponse.json({ error: '玩家角色不存在' }, { status: 404 });
    }

    if (worldId) {
      // Just remove from world
      await db.worldCharacter.deleteMany({
        where: { worldId, characterId: player.id }
      });
      return NextResponse.json({ success: true, action: 'removed_from_world' });
    }

    // Delete entirely
    await db.character.delete({ where: { id: player.id } });
    return NextResponse.json({ success: true, action: 'deleted' });
  } catch (error) {
    console.error('Failed to delete player character:', error);
    return NextResponse.json({ error: 'Failed to delete player character' }, { status: 500 });
  }
}
