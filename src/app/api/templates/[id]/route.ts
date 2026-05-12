import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// PUT /api/templates/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const template = await db.promptTemplate.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.systemTemplate !== undefined && { systemTemplate: body.systemTemplate }),
        ...(body.userTemplate !== undefined && { userTemplate: body.userTemplate }),
        ...(body.jailbreakRules !== undefined && { jailbreakRules: JSON.stringify(body.jailbreakRules) }),
        ...(body.variables !== undefined && { variables: JSON.stringify(body.variables) }),
      }
    });
    return NextResponse.json({
      ...template,
      jailbreakRules: JSON.parse(template.jailbreakRules || '[]'),
      variables: JSON.parse(template.variables || '{}'),
    });
  } catch (error) {
    console.error('Failed to update template:', error);
    return NextResponse.json({ error: 'Failed to update template' }, { status: 500 });
  }
}

// DELETE /api/templates/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.promptTemplate.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete template:', error);
    return NextResponse.json({ error: 'Failed to delete template' }, { status: 500 });
  }
}
