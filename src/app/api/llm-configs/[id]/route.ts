import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// PUT /api/llm-configs/[id]
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Build update data, protecting apiKey from masked value overwrite
    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) updateData.name = body.name;
    if (body.provider !== undefined) updateData.provider = body.provider;
    if (body.modelId !== undefined) updateData.modelId = body.modelId;
    if (body.baseUrl !== undefined) updateData.baseUrl = body.baseUrl;
    if (body.parameters !== undefined) updateData.parameters = JSON.stringify(body.parameters);
    if (body.isDefault !== undefined) updateData.isDefault = body.isDefault;

    // Handle apiKey separately: don't overwrite with masked value
    if (body.apiKey !== undefined) {
      if (body.apiKey.startsWith('****')) {
        // Masked value - skip update, keep existing key
      } else if (body.apiKey === '') {
        // Explicitly clearing
        updateData.apiKey = '';
      } else {
        // New valid key
        updateData.apiKey = body.apiKey;
      }
    }

    const config = await db.$transaction(async (tx) => {
      // If setting as default, unset others — inside transaction to prevent race conditions
      if (body.isDefault) {
        await tx.lLMConfig.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      }
      return tx.lLMConfig.update({
        where: { id },
        data: updateData,
      });
    });

    return NextResponse.json({
      ...config,
      apiKey: config.apiKey ? '****' + config.apiKey.slice(-4) : '',
      parameters: JSON.parse(config.parameters || '{}')
    });
  } catch (error) {
    console.error('Failed to update LLM config:', error);
    return NextResponse.json({ error: 'Failed to update LLM config' }, { status: 500 });
  }
}

// DELETE /api/llm-configs/[id]
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await db.lLMConfig.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete LLM config:', error);
    return NextResponse.json({ error: 'Failed to delete LLM config' }, { status: 500 });
  }
}
