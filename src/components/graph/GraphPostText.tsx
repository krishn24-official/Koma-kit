import { useMemo, useState } from 'react';
import { PostTextBox } from '@/components/download/PostTextBox';
import { useGraphStore } from '@/store/useGraphStore';
import { altText, postText, type ChartSlide } from '@/utils/graph';

/**
 * A caption for the post, made from the chart's numbers, with hashtags kept for next
 * time, and alt text: one for the chart, or one for each slide of a carousel.
 */
export function GraphPostText({ slides }: { slides?: ChartSlide[] }) {
  const [post] = useState(() => {
    const { data, look } = useGraphStore.getState();
    return postText(data, look);
  });
  const alts = useMemo(() => {
    if (slides?.length) return slides.map((s) => altText(s.data, s.look));
    const { data, look } = useGraphStore.getState();
    return [altText(data, look)];
  }, [slides]);
  return (
    <PostTextBox
      // New slides (another count per slide) start again from new suggestions.
      key={slides?.map((s) => s.data.slide?.from).join(',') ?? 'one'}
      post={post}
      alts={alts}
      hashtagsKey="koma-graph-hashtags"
      hashtagsHint="Hashtags, kept for next time: #BoxOffice #Movies"
      madeFrom="the chart's numbers"
      complete
    />
  );
}
