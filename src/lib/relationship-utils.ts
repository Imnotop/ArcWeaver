/**
 * Shared relationship utilities.
 * Extracted from ai-organize/route.ts to avoid cross-route import coupling.
 */
import { REL_TYPE_LABELS } from './constants';

/**
 * Aliases mapping (Chinese + English) to canonical relationship types.
 * Used by normalizeRelType() for global deduplication.
 */
const REL_TYPE_ALIASES: Record<string, string> = {
  // Standard types (identity mapping)
  friend: 'friend',
  enemy: 'enemy',
  rival: 'rival',
  ally: 'ally',
  lover: 'lover',
  family: 'family',
  mentor: 'mentor',
  student: 'student',
  acquaintance: 'acquaintance',
  colleague: 'colleague',
  // Chinese aliases
  '朋友': 'friend',
  '好友': 'friend',
  '挚友': 'friend',
  '友人': 'friend',
  '敌人': 'enemy',
  '仇人': 'enemy',
  '仇敌': 'enemy',
  '对手': 'rival',
  '竞争者': 'rival',
  '盟友': 'ally',
  '同盟': 'ally',
  '恋人': 'lover',
  '爱人': 'lover',
  '情侣': 'lover',
  '家人': 'family',
  '亲属': 'family',
  '亲人': 'family',
  '导师': 'mentor',
  '师父': 'mentor',
  '老师': 'mentor',
  '学生': 'student',
  '徒弟': 'student',
  '弟子': 'student',
  '相识': 'acquaintance',
  '泛交': 'acquaintance',
  '同事': 'colleague',
  '同僚': 'colleague',
  // English aliases
  buddy: 'friend',
  companion: 'friend',
  foe: 'enemy',
  nemesis: 'enemy',
  competitor: 'rival',
  partner: 'ally',
  sweetheart: 'lover',
  beloved: 'lover',
  relative: 'family',
  sibling: 'family',
  teacher: 'mentor',
  apprentice: 'student',
  coworker: 'colleague',
};

/**
 * Normalize a relationship type string to a canonical type.
 * Maps Chinese/English aliases to standard types.
 * Returns 'acquaintance' as the default for unknown types.
 */
export function normalizeRelType(type: string | null | undefined): string {
  if (!type) return 'acquaintance';
  const lower = type.toLowerCase().trim();
  if (REL_TYPE_ALIASES[lower]) return REL_TYPE_ALIASES[lower];
  // Check if it's already a valid standard type
  if (lower in REL_TYPE_LABELS) return lower;
  // Default to acquaintance for unknown types
  return 'acquaintance';
}

/**
 * Inverse relationship type mapping.
 * When A→B has type "mentor", B→A should have type "student".
 * For symmetric types (friend, enemy, etc.), the inverse is the same type.
 */
export const REL_INVERSE_TYPE: Record<string, string> = {
  friend: 'friend',
  enemy: 'enemy',
  rival: 'rival',
  ally: 'ally',
  lover: 'lover',
  family: 'family',
  mentor: 'student',
  student: 'mentor',
  acquaintance: 'acquaintance',
  colleague: 'colleague',
};

/**
 * Inverse relationship label mapping (Chinese).
 * When A→B is "导师", B→A should be "学生".
 */
export const REL_INVERSE_LABEL: Record<string, string> = {
  '导师': '学生',
  '学生': '导师',
  '师父': '徒弟',
  '徒弟': '师父',
  '老师': '学生',
  '弟子': '师父',
};

/**
 * Get the inverse type for a relationship type.
 * E.g., getInverseType('mentor') → 'student'
 */
export function getInverseType(type: string | null | undefined): string {
  if (!type) return 'acquaintance';
  const normalized = normalizeRelType(type);
  return REL_INVERSE_TYPE[normalized] || 'acquaintance';
}

/**
 * Get the inverse label for a custom relationship label.
 * E.g., getInverseLabel('导师') → '学生'
 * Falls back to the REL_TYPE_LABELS mapping via getInverseType.
 */
export function getInverseLabel(type: string | null | undefined, customLabel?: string | null): string {
  if (customLabel && REL_INVERSE_LABEL[customLabel]) {
    return REL_INVERSE_LABEL[customLabel];
  }
  // Fall back to standard inverse type label
  const inverseType = getInverseType(type);
  return REL_TYPE_LABELS[inverseType] || '相识';
}

/**
 * Get the display label for a relationship type.
 */
export function getRelTypeLabel(type: string | null | undefined, customLabel?: string | null): string {
  if (customLabel) return customLabel;
  if (!type) return '相识';
  return REL_TYPE_LABELS[type] || REL_TYPE_LABELS[normalizeRelType(type)] || type;
}
