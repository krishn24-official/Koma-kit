/**
 * Where a new design made from a post puts its headline and card: as big as fits, the two
 * together in the middle of the part of the frame that isn't covered (a story's top and
 * bottom are under the app's buttons and caption on Reels and TikTok).
 */

/** Design units: the canvas is 1080 wide. */
const WIDTH = 1080;
/** Gap between the headline and the card. */
const GAP = 36;
/** Free space kept at the edges of a post (not a story). */
const EDGE = 48;

export interface ReelPlacement {
  cardWidth: number;
  /** Card middle, as a share of the frame height. */
  cardY: number;
  /** Headline middle, as a share of the frame height; null without a headline. */
  headlineY: number | null;
  headlineSize: number;
}

/**
 * `height`: the frame's height. `cardHeight(width)`: the card's height at a width (it grows
 * with it). `headline`: whether there is one.
 */
export function placePostReel(
  height: number,
  cardHeight: (width: number) => number,
  headline: boolean,
): ReelPlacement {
  const story = height / WIDTH > 1.6;
  // Reels cover about the top 12% and the bottom 20% of a story.
  const top = story ? height * 0.12 : EDGE;
  const bottom = story ? height * 0.2 : EDGE;
  const headlineSize = story ? 128 : height >= 1300 ? 112 : 96;
  // The headline's line, with its outline and shadow.
  const headlineBox = headline ? headlineSize * 1.15 + GAP : 0;
  const room = height - top - bottom - headlineBox;
  let cardWidth = story ? 990 : 960;
  const tall = cardHeight(cardWidth);
  if (tall > room) cardWidth = Math.max(420, Math.floor((cardWidth * room) / tall));
  const card = cardHeight(cardWidth);
  const block = headlineBox + card;
  const start = top + Math.max(0, (height - top - bottom - block) / 2);
  return {
    cardWidth,
    cardY: (start + headlineBox + card / 2) / height,
    headlineY: headline ? (start + (headlineBox - GAP) / 2) / height : null,
    headlineSize,
  };
}
