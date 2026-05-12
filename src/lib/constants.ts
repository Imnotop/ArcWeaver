/**
 * Shared constants used across multiple components and routes.
 * Single source of truth to prevent duplication.
 */

// ========== Memory Types ==========
export const MEMORY_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  experience: { label: '经历', color: 'bg-amber-500/20 text-amber-400' },
  location: { label: '地点', color: 'bg-emerald-500/20 text-emerald-400' },
  event: { label: '事件', color: 'bg-blue-500/20 text-blue-400' },
  encounter: { label: '相遇', color: 'bg-pink-500/20 text-pink-400' },
  discovery: { label: '发现', color: 'bg-purple-500/20 text-purple-400' },
};

// ========== Event Types ==========
export const EVENT_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  main_plot: { label: '主线', color: 'text-amber-400' },
  side_plot: { label: '支线', color: 'text-purple-400' },
  character_development: { label: '角色', color: 'text-blue-400' },
  world_event: { label: '世界', color: 'text-emerald-400' },
};

// ========== Relationship Types ==========
export const REL_TYPE_LABELS: Record<string, string> = {
  friend: '朋友',
  enemy: '敌人',
  rival: '对手',
  ally: '盟友',
  lover: '恋人',
  family: '家人',
  mentor: '导师',
  student: '学生',
  acquaintance: '相识',
  colleague: '同事',
};

export const REL_COLORS_TAILWIND: Record<string, string> = {
  friend: 'bg-green-500/20 text-green-400',
  enemy: 'bg-red-500/20 text-red-400',
  rival: 'bg-orange-500/20 text-orange-400',
  ally: 'bg-blue-500/20 text-blue-400',
  lover: 'bg-pink-500/20 text-pink-400',
  family: 'bg-purple-500/20 text-purple-400',
  mentor: 'bg-yellow-500/20 text-yellow-400',
  student: 'bg-cyan-500/20 text-cyan-400',
  acquaintance: 'bg-gray-500/20 text-gray-400',
  colleague: 'bg-violet-500/20 text-violet-400',
};

export const REL_COLORS_HEX: Record<string, string> = {
  friend: '#4ade80',
  enemy: '#ef4444',
  rival: '#f97316',
  ally: '#3b82f6',
  lover: '#ec4899',
  family: '#a855f7',
  mentor: '#eab308',
  student: '#06b6d4',
  acquaintance: '#9ca3af',
  colleague: '#8b5cf6',
};

export const REL_STANDARD_TYPES = Object.keys(REL_TYPE_LABELS);

// ========== Plan Status ==========
export const PLAN_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: '进行中', color: 'bg-green-500/20 text-green-400' },
  completed: { label: '已完成', color: 'bg-blue-500/20 text-blue-400' },
  abandoned: { label: '已放弃', color: 'bg-gray-500/20 text-gray-400' },
  paused: { label: '暂停', color: 'bg-yellow-500/20 text-yellow-400' },
};
