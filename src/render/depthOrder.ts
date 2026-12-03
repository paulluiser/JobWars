/** Sort upright sprites by floor contact, with a stable tie at render-pixel precision. */
export const groundDepth = (y: number, tie = 0) => Math.round(y * 16) * 16 + tie;
