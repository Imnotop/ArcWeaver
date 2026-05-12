import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/relationships/graph - Get relationship graph data for visualization
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const worldId = searchParams.get('worldId');
    const characterIdsParam = searchParams.get('characterIds');

    const where: Record<string, unknown> = {};
    if (worldId) where.worldId = worldId;

    // Get all relationships in this world
    let relationships = await db.relationship.findMany({
      where,
      include: {
        fromCharacter: { select: { id: true, name: true, avatar: true, description: true } },
        toCharacter: { select: { id: true, name: true, avatar: true, description: true } },
      },
    });

    // Filter by character IDs if provided (for story-scoped view)
    if (characterIdsParam) {
      const ids = new Set(characterIdsParam.split(','));
      relationships = relationships.filter(r => ids.has(r.fromCharacterId) && ids.has(r.toCharacterId));
    }

    // Filter out self-relationships (fromCharacter === toCharacter)
    const filteredRelationships = relationships.filter(r => r.fromCharacterId !== r.toCharacterId);

    // Build unique nodes from relationships
    const nodeMap = new Map<string, { id: string; name: string; avatar: string | null; description: string | null }>();
    for (const rel of filteredRelationships) {
      if (!nodeMap.has(rel.fromCharacter.id)) {
        nodeMap.set(rel.fromCharacter.id, rel.fromCharacter);
      }
      if (!nodeMap.has(rel.toCharacter.id)) {
        nodeMap.set(rel.toCharacter.id, rel.toCharacter);
      }
    }

    // If no relationships, also include characters from the world
    if (nodeMap.size === 0 && worldId) {
      const ids = characterIdsParam ? new Set(characterIdsParam.split(',')) : null;
      const worldChars = await db.worldCharacter.findMany({
        where: { worldId },
        include: {
          character: { select: { id: true, name: true, avatar: true, description: true } },
        }
      });
      for (const wc of worldChars) {
        if (ids && !ids.has(wc.characterId)) continue;
        nodeMap.set(wc.character.id, wc.character);
      }
    }

    const nodes = Array.from(nodeMap.values());

    // Merge bidirectional relationships: for A→B and B→A, only keep one edge
    // Use a canonical key (sorted character IDs) to detect bidirectional pairs
    const edgeMap = new Map<string, {
      id: string,
      source: string,
      target: string,
      type: string,
      label: string,
      strength: number,
      sentiment: number,
      trust: number,
      notes: string,
      bidirectional: boolean,
    }>();

    for (const r of filteredRelationships) {
      const canonicalKey = [r.fromCharacterId, r.toCharacterId].sort().join('::');
      const existing = edgeMap.get(canonicalKey);

      if (existing) {
        // Already have one direction - mark as bidirectional and merge data
        existing.bidirectional = true;
        // Average the metrics for display
        existing.strength = Math.round((existing.strength + r.strength) / 2);
        existing.sentiment = Math.round((existing.sentiment + r.sentiment) / 2);
        existing.trust = Math.round((existing.trust + r.trust) / 2);
        // Keep the more descriptive label
        if (r.label && (!existing.label || existing.label === r.type)) {
          existing.label = r.label;
        }
      } else {
        edgeMap.set(canonicalKey, {
          id: r.id,
          source: r.fromCharacterId,
          target: r.toCharacterId,
          type: r.type,
          label: r.label || '',
          strength: r.strength,
          sentiment: r.sentiment,
          trust: r.trust,
          notes: r.notes || '',
          bidirectional: false,
        });
      }
    }

    const edges = Array.from(edgeMap.values());

    return NextResponse.json({ nodes, edges });
  } catch (error) {
    console.error('Failed to fetch graph data:', error);
    return NextResponse.json({ error: 'Failed to fetch graph data' }, { status: 500 });
  }
}
