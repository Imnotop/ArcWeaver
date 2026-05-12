import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/chronicle - Get chronicle/overview data
// Combines world book, stories, character memories, and conversations
export async function GET() {
  try {
    // Get all worlds with their data
    const worlds = await db.worldBook.findMany({
      include: {
        entries: { where: { enabled: true }, orderBy: { priority: 'desc' } },
        worldCharacters: { include: { character: true } },
        stories: {
          include: {
            arcRecords: { include: { character: true } },
          }
        },
      }
    });

    // Get all characters
    const characters = await db.character.findMany({
      include: {
        memories: { orderBy: [{ createdAt: 'desc' }] },
        plans: { where: { status: 'active' }, orderBy: { priority: 'desc' } },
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

    // Get all chat sessions with message counts
    const sessions = await db.chatSession.findMany({
      include: {
        character: { select: { id: true, name: true, avatar: true } },
        world: { select: { id: true, name: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Get all stories with full data
    const stories = await db.story.findMany({
      include: {
        world: { select: { id: true, name: true } },
        arcRecords: { include: { character: { select: { id: true, name: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Build chronicle data
    const chronicle = {
      worlds: worlds.map(w => ({
        id: w.id,
        name: w.name,
        description: w.description,
        entryCount: w.entries.length,
        entries: w.entries.map(e => ({
          id: e.id,
          key: e.key,
          content: e.content,
          type: e.type,
        })),
        characterCount: w.worldCharacters.length,
        characters: w.worldCharacters.map(wc => ({
          id: wc.character.id,
          name: wc.character.name,
          roleInWorld: wc.roleInWorld,
       })),
        stories: w.stories.map(s => ({
          id: s.id,
          title: s.title,
          synopsis: s.synopsis,
          mainPlot: s.mainPlot,
          sidePlots: JSON.parse(s.sidePlots || '[]'),
          events: JSON.parse(s.events || '[]'),
          arcRecords: s.arcRecords.map(a => ({
            characterId: a.characterId,
            characterName: a.character?.name,
            arcDescription: a.arcDescription,
            currentStage: a.currentStage,
          })),
        })),
      })),

      characters: characters.map(c => {
        // Build conversation summary
        const sessionSummaries = c.chatSessions.map(s => ({
          id: s.id,
          title: s.title,
          worldName: s.world?.name || null,
          messageCount: s._count?.messages || 0,
          lastActivity: s.updatedAt,
          lastMessage: s.messages[0]?.content || null,
        }));

        // Build relationships
        const allRels = [
          ...c.relationshipsFrom.map(r => ({
            id: r.id,
            characterId: r.toCharacter.id,
            characterName: r.toCharacter.name,
            type: r.type,
            label: r.label,
            strength: r.strength,
            sentiment: r.sentiment,
            trust: r.trust,
          })),
          ...c.relationshipsTo.map(r => ({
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

        // Build story arcs
        const arcs = c.characterArcs.map(a => ({
          storyId: a.story.id,
          storyTitle: a.story.title,
          arcDescription: a.arcDescription,
          currentStage: a.currentStage,
          development: JSON.parse(a.development || '[]'),
        }));

        return {
          id: c.id,
          name: c.name,
          avatar: c.avatar,
          description: c.description,
          personality: c.personality,
          backstory: c.backstory,
          memoryCount: c.memories.length,
          memories: c.memories.slice(0, 20).map(m => ({
            id: m.id,
            type: m.type,
            content: m.content,
            location: m.location,
            importance: m.importance,
            context: m.context,
            createdAt: m.createdAt,
          })),
          activePlans: c.plans.map(p => ({
            id: p.id,
            title: p.title,
            description: p.description,
            priority: p.priority,
          })),
          relationships: allRels,
          sessionCount: c.chatSessions.length,
          totalMessages: c.chatSessions.reduce((sum, s) => sum + (s._count?.messages || 0), 0),
          sessions: sessionSummaries,
          arcs,
        };
      }),

      sessions: sessions.map(s => ({
        id: s.id,
        title: s.title,
        characterId: s.character?.id,
        characterName: s.character?.name,
        worldId: s.world?.id,
        worldName: s.world?.name,
        messageCount: s._count?.messages || 0,
        totalTokens: s.totalTokens,
        updatedAt: s.updatedAt,
        createdAt: s.createdAt,
      })),

      stories: stories.map(s => ({
        id: s.id,
        title: s.title,
        synopsis: s.synopsis,
        mainPlot: s.mainPlot,
        sidePlots: JSON.parse(s.sidePlots || '[]'),
        events: JSON.parse(s.events || '[]'),
        worldName: s.world?.name,
        arcRecords: s.arcRecords.map(a => ({
          characterId: a.characterId,
          characterName: a.character?.name,
          arcDescription: a.arcDescription,
          currentStage: a.currentStage,
        })),
        updatedAt: s.updatedAt,
      })),
    };

    return NextResponse.json(chronicle);
  } catch (error) {
    console.error('Failed to fetch chronicle data:', error);
    return NextResponse.json({ error: 'Failed to fetch chronicle data' }, { status: 500 });
  }
}
