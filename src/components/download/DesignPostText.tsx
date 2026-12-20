import { useMemo } from 'react';
import { getTemplateSnapshot } from '@/store/selectors';
import { designAltTexts, designPostText, type TextRegion } from '@/utils/designText';
import { PostTextBox } from './PostTextBox';

interface DesignPostTextProps {
  /** The slides of a carousel, in posting order; null for one picture or a video. */
  regions: TextRegion[] | null;
  /** Seconds a still picture is taken at; null for a video (everything on it counts). */
  at: number | null;
  /** What each of several pictures is called. */
  itemName: string;
}

/** Caption and alt text for the design open in the editor. */
export function DesignPostText({ regions, at, itemName }: DesignPostTextProps) {
  const suggested = useMemo(() => {
    const snapshot = getTemplateSnapshot();
    return { post: designPostText(snapshot, at), alts: designAltTexts(snapshot, regions, at) };
  }, [regions, at]);
  return (
    <PostTextBox
      // Other slides or another moment start again from new suggestions.
      key={`${regions?.length ?? 0}|${at ?? 'all'}`}
      post={suggested.post}
      alts={suggested.alts}
      hashtagsKey="koma-post-hashtags"
      hashtagsHint="Hashtags, kept for next time: #anime #manga"
      madeFrom="the texts and posts on your design"
      itemName={itemName}
    />
  );
}
