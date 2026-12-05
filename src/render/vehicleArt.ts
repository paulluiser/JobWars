import { combatArtKey, propTex } from './art';
import { skillArtKey } from './skillSheet';
import { redoKitKey } from './redoKit';

/**
 * The vehicle that runs a hero's impact lane. Reina's legacy skill-sheet effect is a signal flare, not a train: her
 * redo locomotive leads, then her painted special (a steam train); other heroes keep their skill-sheet effect.
 */
export function laneVehicleArt(id: string) {
  const keys = [redoKitKey(id, 'locomotive'), id === 'train-conductor' ? combatArtKey(id, 'special') : skillArtKey(id, 'special-effect')];
  return keys.find(key => key && propTex(key));
}
/** Painted vehicles that face screen-left (the lane sprite mirrors them so they drive nose first). */
export const laneArtFacesLeft = (key: string | undefined) => key === combatArtKey('train-conductor', 'special');

/** Kai's delivery van (redo kit cell) for his Rush Hour special. */
export const truckArt = (id: string) => {
  const key = id === 'courier' ? redoKitKey(id, 'delivery-truck') : '';
  return key && propTex(key) ? key : undefined;
};
/** Trains are drawn larger than other lane effects: an engine bigger than the fighters it runs down. */
export const laneArtScale = (key: string | undefined) => key?.endsWith('kit-locomotive') || laneArtFacesLeft(key) ? 1.8 : 1;
