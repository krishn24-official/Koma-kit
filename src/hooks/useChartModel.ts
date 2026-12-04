import { useMemo } from 'react';
import { useChartStore } from '@/store/useChartStore';
import {
  chartHeading,
  chartSections,
  chartShows,
  chartSubheading,
  type ChartModel,
} from '@/utils/seasonChart';

/** The chart as it will be drawn, from the store. */
export function useChartModel(): ChartModel {
  const shows = useChartStore((s) => s.shows);
  const hidden = useChartStore((s) => s.hidden);
  const options = useChartStore((s) => s.options);
  const season = useChartStore((s) => s.season);
  const year = useChartStore((s) => s.year);
  return useMemo(() => {
    const kept = chartShows(shows, hidden, options);
    return {
      heading: chartHeading(options, season, year),
      subheading: chartSubheading(options, kept.length),
      sections: chartSections(kept, options),
      options,
    };
  }, [shows, hidden, options, season, year]);
}
