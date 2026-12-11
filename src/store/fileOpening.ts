/**
 * Opening files Koma Kit makes: a chart file (.chart.json) in the chart maker, a template
 * file (.komakit) in My templates. Used by the chart list and by dropping files on Home.
 */
import { readChartFile } from '@/utils/graphLook';
import { isMediaFile } from '@/utils/media';
import { TEMPLATE_FILE_EXTENSION } from '@/utils/savedTemplates';
import { useGraphStore } from './useGraphStore';
import { useUiStore } from './useUiStore';

export const CHART_FILE_END = '.chart.json';

/** Chart files bigger than this aren't read. */
const MAX_CHART_FILE_BYTES = 30 * 1024 * 1024;

/** What a file dropped on Home is: a template, a chart, pictures or clips, or none of these. */
export function droppedKind(file: File): 'template' | 'chart' | 'media' | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(TEMPLATE_FILE_EXTENSION)) return 'template';
  // Downloads saved twice may be "chart (1).json": any JSON is tried as a chart.
  if (name.endsWith(CHART_FILE_END) || name.endsWith('.json')) return 'chart';
  if (isMediaFile(file)) return 'media';
  return null;
}

/** Opens a chart file as a new chart (in the chart maker if it's open). */
export async function openChartFile(file: File): Promise<boolean> {
  const { showToast } = useUiStore.getState();
  try {
    if (file.size > MAX_CHART_FILE_BYTES) throw new Error('too big');
    const chart = readChartFile(JSON.parse(await file.text()));
    if (!chart) throw new Error('not a chart');
    useGraphStore.getState().addChart(chart.data, chart.look);
    showToast('Chart opened', 'success');
    return true;
  } catch {
    showToast("That isn't a Koma Kit chart file", 'error');
    return false;
  }
}
