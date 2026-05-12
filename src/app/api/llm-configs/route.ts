import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET /api/llm-configs
export async function GET() {
  try {
    const configs = await db.lLMConfig.findMany({ orderBy: { name: 'asc' } });
    return NextResponse.json(configs.map(c => ({
      ...c,
      // Mask API key for security
      apiKey: c.apiKey ? '****' + c.apiKey.slice(-4) : '',
      parameters: JSON.parse(c.parameters || '{}'),
    })));
  } catch (error) {
    console.error('Failed to list LLM configs:', error);
    return NextResponse.json({ error: 'Failed to list LLM configs' }, { status: 500 });
  }
}

// POST /api/llm-configs
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const config = await db.$transaction(async (tx) => {
      // If setting as default, unset others — inside transaction to prevent race conditions
      if (body.isDefault) {
        await tx.lLMConfig.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      }
      return tx.lLMConfig.create({
        data: {
          name: body.name,
          provider: body.provider,
          modelId: body.modelId,
          apiKey: body.apiKey || '',
          baseUrl: body.baseUrl || '',
          parameters: JSON.stringify(body.parameters || {}),
          isDefault: body.isDefault || false,
        }
      });
    });
    return NextResponse.json({
      ...config,
      apiKey: config.apiKey ? '****' + config.apiKey.slice(-4) : '',
      parameters: JSON.parse(config.parameters || '{}')
    }, { status: 201 });
  } catch (error) {
    console.error('Failed to create LLM config:', error);
    return NextResponse.json({ error: 'Failed to create LLM config' }, { status: 500 });
  }
}
