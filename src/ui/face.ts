import { charArt } from '../render/art';
import type { FighterDef } from '../sim/types';
import { portraitSvg } from './portrait';

/** Portrait markup: the real PNG when the art pipeline has one, otherwise the SVG placeholder. */
export function face(d: FighterDef, mode: 'bust' | 'icon' | 'ko' | 'select' = 'icon', shout = false): string {
  const art = charArt(d.id);
  const kind = mode === 'bust' ? 'bust' : 'icon';
  const url = mode === 'bust' ? art?.bustUrl : mode === 'ko' ? art?.koPortraitUrl ?? art?.iconUrl : art?.iconUrl ?? art?.bustUrl;
  if (url) return `<img src="${url}" alt="" draggable="false"${mode === 'select' ? ' loading="lazy" decoding="async"' : ''} class="art-${kind}">`;
  return portraitSvg(d, kind, shout);
}
