import { combatIconUrl } from '../render/art';

export type SkillKind = 'passive' | 'active' | 'special';

export function skillIcon(job: string, kind: SkillKind) {
  const src = combatIconUrl(job, kind) ?? `${import.meta.env.BASE_URL}art/skills/${job}-${kind}.webp`;
  return `<img class="skill-icon" src="${src}" width="144" height="144" alt="" decoding="async">`;
}
