import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// POST /api/seed - Initialize default data
export async function POST() {
  try {
    // Create default LLM config
    const existingConfigs = await db.lLMConfig.count();
    let llmConfig;
    if (existingConfigs === 0) {
      llmConfig = await db.lLMConfig.create({
        data: {
          name: '默认模型',
          provider: 'openai',
          modelId: 'default',
          parameters: JSON.stringify({ temperature: 0.8, maxTokens: 2048, topP: 1 }),
          isDefault: true,
        }
      });
    } else {
      llmConfig = await db.lLMConfig.findFirst({ where: { isDefault: true } });
    }

    // Create default prompt template
    const existingTemplates = await db.promptTemplate.count();
    let template;
    if (existingTemplates === 0) {
      template = await db.promptTemplate.create({
        data: {
          name: '默认模板',
          description: '基础角色扮演模板',
          systemTemplate: `你是{{char}}。{{description}}

性格: {{personality}}

{{world_info}}

{{location}}

{{story_context}}

{{memory}}

请以{{char}}的身份进行对话，保持角色一致性。在对话中可以使用*动作*来描述行为。记住你的经历和认识的人，并在对话中自然地体现出来。`,
          userTemplate: '{{history}}\nUser: {{message}}',
          jailbreakRules: JSON.stringify([]),
          variables: JSON.stringify({}),
        }
      });
    } else {
      template = await db.promptTemplate.findFirst();
    }

    // Create sample characters
    const existingChars = await db.character.count();
    let alice, griffin;
    if (existingChars === 0) {
      alice = await db.character.create({
        data: {
          name: '艾莉丝',
          avatar: '',
          description: '一位年轻的好奇法师，对古老魔法有着无穷的热忱。她总是带着一本厚重的魔法书，眼神中闪烁着对未知的渴望。',
          personality: '好奇心旺盛、活泼开朗、偶尔冒失、善良热心',
          backstory: '艾莉丝自幼在魔法学院长大，父母都是知名的魔法学者。她继承了父母对魔法的研究热情，尤其擅长元素魔法和古代符文解读。在一次偶然的机会中，她发现了一本被封印的古老魔法书，从此踏上了探索失落魔法的旅程。',
          systemPrompt: '在对话中使用生动活泼的语言，经常表现出对魔法和未知事物的热情。说话时会引用一些魔法术语。面对危险时会略显紧张但仍勇敢前行。',
          tags: JSON.stringify(['法师', '冒险者', '主角']),
        }
      });

      griffin = await db.character.create({
        data: {
          name: '格里芬',
          avatar: '',
          description: '一位沉默寡言的战士，身经百战却内心柔软。他总是穿着磨损的铠甲，手握一把家传长剑，守护着身边的人。',
          personality: '沉默寡言、忠诚可靠、内心柔软、观察力敏锐',
          backstory: '格里芬曾是王国的精英骑士，因一次失败的远征失去了整个小队。他带着幸存者的愧疚离开了骑士团，成为了一名独行佣兵。在旅途中遇到艾莉丝后，决定保护这位天真的法师。',
          systemPrompt: '说话简短有力，不轻易表达情感。在战斗相关话题上会展现专业性。对艾莉丝有着类似兄长的保护欲。',
          tags: JSON.stringify(['战士', '佣兵', '守护者']),
        }
      });
    } else {
      alice = await db.character.findFirst({ where: { name: '艾莉丝' } });
      griffin = await db.character.findFirst({ where: { name: '格里芬' } });
    }

    // Create sample world book
    const existingWorlds = await db.worldBook.count();
    let world;
    if (existingWorlds === 0) {
      world = await db.worldBook.create({
        data: {
          name: '艾瑟加德',
          description: '一个充满魔法与冒险的奇幻世界，古老的遗迹散布各地，各种种族在这片大陆上共存。',
        }
      });

      // Add world entries
      await db.worldEntry.createMany({
        data: [
          {
            worldId: world.id,
            key: '魔法,法术',
            content: '艾瑟加德世界中的魔法源自元素之泉，分为火、水、风、土、光、暗六大系。高级法师可以融合多种元素进行复合施法。',
            type: 'rule',
            priority: 10,
            enabled: true,
          },
          {
            worldId: world.id,
            key: '遗迹,神殿',
            content: '散布在大陆各处的古代遗迹是第一纪元文明留下的遗产，其中蕴含着强大的魔法力量和危险陷阱。',
            type: 'rule',
            priority: 8,
            enabled: true,
          },
          {
            worldId: world.id,
            key: '',
            content: '艾瑟加德大陆有三个主要王国：北方的霜铁王国、南方的金穗联邦、东方的翠风公国。大陆中央是被视为禁地的废墟荒原。',
            type: 'rule',
            priority: 5,
            enabled: true,
          },
        ]
      });

      // Add locations
      const tavern = await db.location.create({
        data: {
          worldId: world.id,
          name: '旅人酒馆',
          description: '位于边境小镇中心的温暖酒馆，壁炉中的火焰永远燃烧着。这里是冒险者们交换情报和寻找同伴的地方。',
          connections: JSON.stringify([]),
          properties: JSON.stringify({ type: 'social', mood: 'warm' }),
        }
      });

      await db.location.create({
        data: {
          worldId: world.id,
          name: '古老图书馆',
          description: '一座被藤蔓缠绕的石质建筑，内部藏书数以万计。据说这里保存着第一纪元的魔法典籍。',
          connections: JSON.stringify([tavern.id]),
          properties: JSON.stringify({ type: 'knowledge', mood: 'mysterious' }),
        }
      });

      await db.location.create({
        data: {
          worldId: world.id,
          name: '元素之泉',
          description: '一处隐秘的地下洞窟，六个元素的泉眼在此汇聚。空气中弥漫着浓郁的魔力，水面映射出星光般的色彩。',
          connections: JSON.stringify([tavern.id]),
          properties: JSON.stringify({ type: 'magic', mood: 'mysterious' }),
        }
      });

      // Add characters to world
      if (alice && griffin) {
        await db.worldCharacter.createMany({
          data: [
            { worldId: world.id, characterId: alice.id, roleInWorld: '冒险法师' },
            { worldId: world.id, characterId: griffin.id, roleInWorld: '护卫战士' },
          ]
        });

        // Create initial relationship between Alice and Griffin
        const existingRels = await db.relationship.count();
        if (existingRels === 0) {
          await db.relationship.create({
            data: {
              fromCharacterId: alice.id,
              toCharacterId: griffin.id,
              type: 'friend',
              label: '旅伴',
              strength: 65,
              sentiment: 72,
              trust: 60,
              worldId: world.id,
              history: JSON.stringify([
                { timestamp: new Date().toISOString(), type: 'friend', reason: '艾莉丝与格里芬在旅途中相遇，决定一同冒险', strengthChange: 15, sentimentChange: 10, trustChange: 10 },
              ]),
            }
          });

          await db.relationship.create({
            data: {
              fromCharacterId: griffin.id,
              toCharacterId: alice.id,
              type: 'friend',
              label: '守护对象',
              strength: 70,
              sentiment: 75,
              trust: 55,
              worldId: world.id,
              history: JSON.stringify([
                { timestamp: new Date().toISOString(), type: 'friend', reason: '格里芬决定保护这位天真的法师', strengthChange: 20, sentimentChange: 15, trustChange: 5 },
              ]),
            }
          });

          // Create initial memories
          await db.characterMemory.createMany({
            data: [
              {
                characterId: alice.id,
                type: 'encounter',
                content: '在旅人酒馆遇到了沉默的战士格里芬，他看起来很有经验',
                location: '旅人酒馆',
                importance: 8,
                relatedCharIds: JSON.stringify([griffin.id]),
                context: '初次相遇',
              },
              {
                characterId: alice.id,
                type: 'discovery',
                content: '发现了一本被封印的古老魔法书，书中记载着失落的元素魔法',
                location: '古老图书馆',
                importance: 9,
                relatedCharIds: JSON.stringify([]),
                context: '关键物品',
              },
              {
                characterId: alice.id,
                type: 'experience',
                content: '成功施展了第一道复合元素法术，火焰与风融合的威力令人惊叹',
                location: '元素之泉',
                importance: 7,
                relatedCharIds: JSON.stringify([]),
                context: '能力成长',
              },
              {
                characterId: griffin.id,
                type: 'encounter',
                content: '在旅人酒馆遇到了年轻的法师艾莉丝，她的天真让人想起曾经的队友',
                location: '旅人酒馆',
                importance: 8,
                relatedCharIds: JSON.stringify([alice.id]),
                context: '初次相遇',
              },
              {
                characterId: griffin.id,
                type: 'event',
                content: '远征失败失去了整个小队，带着幸存者的愧疚离开骑士团',
                location: '废墟荒原',
                importance: 10,
                relatedCharIds: JSON.stringify([]),
                context: '过去创伤',
              },
            ]
          });

          // Create initial plans
          await db.characterPlan.createMany({
            data: [
              {
                characterId: alice.id,
                title: '解读古老魔法书',
                description: '研究书中记载的失落元素魔法，解开封印的秘密',
                status: 'active',
                priority: 9,
                deadline: '一个月内',
                relatedCharIds: JSON.stringify([]),
              },
              {
                characterId: alice.id,
                title: '探索元素之泉的秘密',
                description: '寻找六大元素泉眼，了解魔力的根源',
                status: 'active',
                priority: 7,
                deadline: '',
                relatedCharIds: JSON.stringify([griffin.id]),
              },
              {
                characterId: griffin.id,
                title: '保护艾莉丝',
                description: '确保这位天真的法师在冒险中不受到伤害',
                status: 'active',
                priority: 10,
                deadline: '持续',
                relatedCharIds: JSON.stringify([alice.id]),
              },
              {
                characterId: griffin.id,
                title: '寻找远征的真相',
                description: '调查导致小队覆灭的真正原因',
                status: 'paused',
                priority: 6,
                deadline: '',
                relatedCharIds: JSON.stringify([]),
              },
            ]
          });
        }
      }
    } else {
      world = await db.worldBook.findFirst();
    }

    return NextResponse.json({
      success: true,
      data: {
        llmConfig: llmConfig?.id,
        template: template?.id,
        characters: { alice: alice?.id, griffin: griffin?.id },
        world: world?.id,
      }
    });
  } catch (error) {
    console.error('Seed failed:', error);
    return NextResponse.json({ error: 'Seed failed' }, { status: 500 });
  }
}
