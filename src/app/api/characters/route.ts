import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/characters - List all characters
export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams.get('search') || '';
    const tag = request.nextUrl.searchParams.get('tag') || '';

    const characters = await db.character.findMany({
      where: {
        ...(search ? { name: { contains: search } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });

    let filtered = characters;
    if (tag) {
      filtered = characters.filter(c => {
        try {
          const tags: string[] = JSON.parse(c.tags || '[]');
          return tags.includes(tag);
        } catch { return false; }
      });
    }

    const result = filtered.map(c => ({
      ...c,
      tags: JSON.parse(c.tags || '[]'),
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Failed to list characters:', error);
    return NextResponse.json({ error: 'Failed to list characters' }, { status: 500 });
  }
}

// POST /api/characters - Create character
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const character = await db.character.create({
      data: {
        name: body.name,
        avatar: body.avatar || null,
        description: body.description || '',
        personality: body.personality || '',
        backstory: body.backstory || '',
        systemPrompt: body.systemPrompt || '',
        voiceId: body.voiceId || '',
        tags: JSON.stringify(body.tags || []),
      }
    });
    return NextResponse.json({ ...character, tags: JSON.parse(character.tags || '[]') }, { status: 201 });
  } catch (error) {
    console.error('Failed to create character:', error);
    return NextResponse.json({ error: 'Failed to create character' }, { status: 500 });
  }
}
