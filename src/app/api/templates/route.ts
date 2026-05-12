import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/templates
export async function GET() {
  try {
    const templates = await db.promptTemplate.findMany({ orderBy: { name: 'asc' } });
    return NextResponse.json(templates.map(t => ({
      ...t,
      jailbreakRules: JSON.parse(t.jailbreakRules || '[]'),
      variables: JSON.parse(t.variables || '{}'),
    })));
  } catch (error) {
    console.error('Failed to list templates:', error);
    return NextResponse.json({ error: 'Failed to list templates' }, { status: 500 });
  }
}

// POST /api/templates
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const template = await db.promptTemplate.create({
      data: {
        name: body.name,
        description: body.description || '',
        systemTemplate: body.systemTemplate || '',
        userTemplate: body.userTemplate || '',
        jailbreakRules: JSON.stringify(body.jailbreakRules || []),
        variables: JSON.stringify(body.variables || {}),
      }
    });
    return NextResponse.json({
      ...template,
      jailbreakRules: JSON.parse(template.jailbreakRules || '[]'),
      variables: JSON.parse(template.variables || '{}'),
    }, { status: 201 });
  } catch (error) {
    console.error('Failed to create template:', error);
    return NextResponse.json({ error: 'Failed to create template' }, { status: 500 });
  }
}
