import { describe, expect, it } from 'vitest';
import { cardDescription, finalCards } from '../src/ui/reportCards';
import { FAMILY_BY_ID } from '../src/data/cardFamilies';
import { CARD_BY_ID } from '../src/data/cards';

describe('match report card details', () => {
  it('lists the final form of each card: levels, evolutions and bonus cards', () => {
    const cards = finalCards(['pursuit-drone', 'pursuit-drone', 'pursuit-drone', 'steady-hands', 'overtime-pay', 'overtime-pay', 'escort-squadron']);
    const ids = cards.map(c => `${c.card.id}:${c.level}`);
    expect(ids).toContain('escort-squadron:1');
    expect(ids).toContain('overtime-pay:2');
    expect(ids.some(id => id.startsWith('pursuit-drone'))).toBe(false);
  });

  it('describes the exact level shown', () => {
    const perk = FAMILY_BY_ID.get('overtime-pay')!;
    expect(cardDescription(perk, 2)).toMatchObject({ text: perk.details![1], stamp: 'Perk · Level 2' });
    const tool = FAMILY_BY_ID.get('pursuit-drone')!;
    expect(cardDescription(tool, 3).text).toBe(tool.details![2]);
  });

  it('describes an evolution, not the tool it replaced', () => {
    const evo = FAMILY_BY_ID.get('escort-squadron')!;
    const d = cardDescription(evo, 1);
    expect(d.text).toBe(evo.detailed);
    expect(d.stamp).toBe('Evolution');
    expect(d.origin).toContain('Pursuit Drone');
  });

  it('keeps legacy cards as picked', () => {
    const legacy = [...CARD_BY_ID.keys()].find(id => !FAMILY_BY_ID.has(id))!;
    expect(finalCards([legacy]).map(c => c.card.id)).toEqual([legacy]);
  });
});
