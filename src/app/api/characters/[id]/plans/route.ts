import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/characters/[id]/plans - Get all plans for a character
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const plans = await db.characterPlan.findMany({
      where: { characterId: id },
      orderBy: [
        { priority: 'desc' },
        { updatedAt: 'desc' },
      ],
    });
    return NextResponse.json(plans.map(p => ({
      ...p,
      relatedCharIds: JSON.parse(p.relatedCharIds || '[]'),
    })));
  } catch (error) {
    console.error('Failed to fetch plans:', error);
    return NextResponse.json({ error: 'Failed to fetch plans' }, { status: 500 });
  }
}

// POST /api/characters/[id]/plans - Create a new plan
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const plan = await db.characterPlan.create({
      data: {
        characterId: id,
        title: body.title,
        description: body.description || '',
        status: body.status || 'active',
        priority: body.priority ?? 5,
        deadline: body.deadline || '',
        relatedCharIds: JSON.stringify(body.relatedCharIds || []),
      }
    });
    return NextResponse.json({
      ...plan,
      relatedCharIds: JSON.parse(plan.relatedCharIds || '[]'),
    });
  } catch (error) {
    console.error('Failed to create plan:', error);
    return NextResponse.json({ error: 'Failed to create plan' }, { status: 500 });
  }
}

// PUT /api/characters/[id]/plans - Update a plan
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const { planId, ...data } = body;
    if (!planId) {
      return NextResponse.json({ error: 'planId is required' }, { status: 400 });
    }
    const updateData: Record<string, unknown> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.priority !== undefined) updateData.priority = data.priority;
    if (data.deadline !== undefined) updateData.deadline = data.deadline;
    if (data.relatedCharIds !== undefined) updateData.relatedCharIds = JSON.stringify(data.relatedCharIds);

    const plan = await db.characterPlan.update({
      where: { id: planId, characterId: id },
      data: updateData,
    });
    return NextResponse.json({
      ...plan,
      relatedCharIds: JSON.parse(plan.relatedCharIds || '[]'),
    });
  } catch (error) {
    console.error('Failed to update plan:', error);
    return NextResponse.json({ error: 'Failed to update plan' }, { status: 500 });
  }
}

// DELETE /api/characters/[id]/plans - Delete a plan
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const { searchParams } = new URL(request.url);
    const planId = searchParams.get('planId');
    if (!planId) {
      return NextResponse.json({ error: 'planId is required' }, { status: 400 });
    }
    await db.characterPlan.deleteMany({
      where: { id: planId, characterId: id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete plan:', error);
    return NextResponse.json({ error: 'Failed to delete plan' }, { status: 500 });
  }
}
