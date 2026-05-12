import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/characters/[id]/chronicle - Get single character's chronicle data
// Uses the same data format as the main chronicle API
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: characterId } = await params;

    const character = await db.character.findUnique({
      where: { id: characterId },
      include: {
        memories: { orderBy: [{ createdAt: 'desc' }] },
        plans: { orderBy: { priority: 'desc' } },
        relationshipsFrom: {
          include: { toCharacter: { select: { id: true, name: true, avatar: true } } }
        },
        relationshipsTo: {
          include: { fromCharacter: { select: { id: true, name: true, avatar: true } } }
        },
        chatSessions: {
          include: {
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
            _count: { select: { messages: true } },
            world: { select: { id: true, name: true } },
          },
          orderBy: { updatedAt: 'desc' },
        },
        characterArcs: {
          include: { story: { select: { id: true, title: true } } }
        },
      }
    });

    if (!character) {
      return NextResponse.json({ error: '角色不存在' }, { status: 404 });
    }

    // Build relationships (same as chronicle)
    // relationshipsFrom: this character → other (direction = "from")
    // relationshipsTo: other → this character (direction = "to")
    const allRels = [
      ...character.relationshipsFrom.map(r => ({
        id: r.id,
        characterId: r.toCharacter.id,
        characterName: r.toCharacter.name,
        type: r.type,
        label: r.label,
        strength: r.strength,
        sentiment: r.sentiment,
        trust: r.trust,
        history: r.history ? JSON.parse(r.history) : [],
        direction: 'from' as const, // this character → other
      })),
      ...character.relationshipsTo.map(r => ({
        id: r.id,
        characterId: r.fromCharacter.id,
        characterName: r.fromCharacter.name,
        type: r.type,
        label: r.label,
        strength: r.strength,
        sentiment: r.sentiment,
        trust: r.trust,
        history: r.history ? JSON.parse(r.history) : [],
        direction: 'to' as const, // other → this character
      })),
    ];

    // Build story arcs
    const arcs = character.characterArcs.map(a => ({
      storyId: a.story.id,
      storyTitle: a.story.title,
      arcDescription: a.arcDescription,
      currentStage: a.currentStage,
      development: JSON.parse(a.development || '[]'),
    }));

    // Build session summaries
    const sessions = character.chatSessions.map(s => ({
      id: s.id,
      title: s.title,
      worldName: s.world?.name || null,
      messageCount: s._count?.messages || 0,
      lastActivity: s.updatedAt,
      lastMessage: s.messages[0]?.content || null,
    }));

    const result = {
      id: character.id,
      name: character.name,
      avatar: character.avatar,
      description: character.description,
      personality: character.personality,
      backstory: character.backstory,
      worldId: character.chatSessions[0]?.worldId || null,
      memories: character.memories.map(m => ({
        id: m.id,
        type: m.type,
        content: m.content,
        location: m.location,
        importance: m.importance,
        context: m.context,
        createdAt: m.createdAt,
      })),
      plans: character.plans.map(p => ({
        id: p.id,
        title: p.title,
        description: p.description,
        status: p.status,
        priority: p.priority,
        deadline: p.deadline,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      relationships: allRels,
      arcs,
      sessions,
      sessionCount: character.chatSessions.length,
      totalMessages: character.chatSessions.reduce((sum, s) => sum + (s.messageCount || 0), 0),
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('Failed to fetch character chronicle:', error);
    return NextResponse.json({ error: 'Failed to fetch character data' }, { status: 500 });
  }
}
