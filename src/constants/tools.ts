/**
 * Every tool in Koma Kit, sorted into categories. Home, the side menu and search
 * ("Search everything", Ctrl K) all list them from here.
 */
import {
  BookImage,
  BookOpen,
  BookOpenText,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  Eraser,
  FileDown,
  FilePlus2,
  FileText,
  Film,
  Hourglass,
  IdCard,
  ImagePlus,
  ImageUpscale,
  Images,
  LayoutGrid,
  LayoutTemplate,
  ListOrdered,
  Newspaper,
  Printer,
  QrCode,
  Smartphone,
  Smile,
  Sparkles,
  Subtitles,
  Swords,
  UserRound,
  Wand2,
  WandSparkles,
  type LucideIcon,
  MessageSquareQuote,
  GalleryHorizontal,
} from 'lucide-react';
import { openEditor, pickPicturesForNewDesign, startNewDesign } from '@/store/navigation';
import { useChartStore } from '@/store/useChartStore';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useFrameGrabStore } from '@/store/useFrameGrabStore';
import { useGifStore } from '@/store/useGifStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useTierStore } from '@/store/useTierStore';
import { useUiStore } from '@/store/useUiStore';
import { useEditorStore } from '@/store/useEditorStore';
import { splitCanvasSize } from '@/utils/slideSplit';

export type CategoryId = 'posts' | 'video' | 'charts' | 'pictures' | 'documents';

export interface ToolCategory {
  id: CategoryId;
  title: string;
  icon: LucideIcon;
  /** Tailwind classes for the small coloured square behind the icon. */
  color: string;
}

export const CATEGORIES: readonly ToolCategory[] = [
  { id: 'posts', title: 'Posts', icon: LayoutTemplate, color: 'bg-rose-400/20 text-rose-300' },
  {
    id: 'video',
    title: 'Video & animation',
    icon: Film,
    color: 'bg-violet-400/20 text-violet-300',
  },
  { id: 'charts', title: 'Charts & lists', icon: ChartColumn, color: 'bg-sky-400/20 text-sky-300' },
  {
    id: 'pictures',
    title: 'Picture tools',
    icon: WandSparkles,
    color: 'bg-amber-400/20 text-amber-300',
  },
  {
    id: 'documents',
    title: 'Documents & print',
    icon: Printer,
    color: 'bg-emerald-400/20 text-emerald-300',
  },
];

export interface Tool {
  /** Stays the same. */
  id: string;
  category: CategoryId;
  icon: LucideIcon;
  title: string;
  text: string;
  /** Opens it. Whatever screen was open is closed first (see openTool). */
  open: () => void;
  /** Opens on its own screen (the others are windows over the design editor). */
  screen?: boolean;
}

const ui = () => useUiStore.getState();

/**
 * "Carousel post": the design becomes one wide canvas cut into slides (an Instagram
 * carousel to start with; X's 2–4 pictures are a tap away), and the Size tab opens on
 * its settings. Nothing is cleared: Undo, or "One picture" there, turns it back.
 */
function openCarousel() {
  const editor = useEditorStore.getState();
  if (!editor.canvasSize.split) {
    editor.setCanvasSize(splitCanvasSize({ platform: 'instagram', slides: 3, shape: '4:5' }));
  }
  openEditor('canvas');
  // Once the tab is on screen.
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      document.getElementById('carousel-settings')?.scrollIntoView({ block: 'start' }),
    ),
  );
}

export const TOOLS: readonly Tool[] = [
  // Posts
  {
    id: 'from-pictures',
    category: 'posts',
    icon: ImagePlus,
    title: 'From my pictures',
    text: 'Pick pictures or videos, they fill the boxes',
    open: () => startNewDesign(pickPicturesForNewDesign),
  },
  {
    id: 'from-template',
    category: 'posts',
    icon: LayoutTemplate,
    title: 'From a template',
    text: 'Ready-made layouts, add your pictures',
    open: () => startNewDesign(() => openEditor('templates')),
  },
  {
    id: 'blank',
    category: 'posts',
    icon: FilePlus2,
    title: 'Blank design',
    text: 'An empty 2×2 grid to build on',
    open: () => startNewDesign(() => openEditor('layout')),
  },
  {
    id: 'carousel',
    category: 'posts',
    icon: GalleryHorizontal,
    title: 'Carousel post',
    text: 'One wide design cut into swipeable slides for Instagram, or the 2–4 pictures of an X post',
    open: openCarousel,
  },
  {
    id: 'today-anime',
    category: 'posts',
    icon: CalendarDays,
    title: 'Today in anime',
    text: "Today's character birthdays and releases as a poster",
    open: () => {
      openEditor();
      ui().setTodayAnime(true);
    },
  },
  {
    id: 'countdown',
    category: 'posts',
    icon: Hourglass,
    title: 'Release countdown',
    text: '"Episode 12 in 3 days" from when it airs',
    open: () => {
      openEditor();
      ui().setCountdown(true);
    },
  },
  {
    id: 'versus',
    category: 'posts',
    icon: Swords,
    title: 'Versus poster',
    text: 'Two characters split by a slash, VS and stats',
    open: () => {
      openEditor();
      ui().setVersus(true);
    },
  },
  {
    id: 'anime-news',
    category: 'posts',
    icon: Newspaper,
    title: 'Anime news',
    text: 'A banner from the latest anime news',
    open: () => {
      openEditor();
      ui().setAnimeNews(true);
    },
  },
  {
    id: 'screenshot-captions',
    category: 'posts',
    icon: Subtitles,
    title: 'Screenshot captions',
    text: 'Your own subtitles on screenshots',
    open: () => {
      openEditor();
      ui().setScreenshotCaptions(true);
    },
  },

  // Video & animation
  {
    id: 'x-post',
    category: 'video',
    icon: MessageSquareQuote,
    title: 'Video from an X post',
    text: 'Paste a post link: a reel or post with its text, video and likes',
    open: () => ui().setXPost(true),
  },
  {
    id: 'manga-video',
    category: 'video',
    icon: BookOpen,
    title: 'Manga page to video',
    text: 'Moves through the panels of your pages or a PDF',
    open: () => useMangaStore.getState().open(),
    screen: true,
  },
  {
    id: 'flipbook',
    category: 'video',
    icon: BookOpenText,
    title: 'Flipbook',
    text: 'Pages that flip and move, from a clip or your drawings',
    open: () => useFlipbookStore.getState().open(),
    screen: true,
  },
  {
    id: 'gif',
    category: 'video',
    icon: Clapperboard,
    title: 'Make a GIF',
    text: 'A moment from a clip or episode, with a caption',
    open: () => void useGifStore.getState().open(),
    screen: true,
  },
  {
    id: 'video-frames',
    category: 'video',
    icon: Images,
    title: 'Video to frames',
    text: 'Every frame of a clip as photos: pick and save only the ones you want',
    open: () => void useFrameGrabStore.getState().show(undefined, 0, 'all'),
  },
  {
    id: 'status',
    category: 'video',
    icon: Smartphone,
    title: 'WhatsApp Status',
    text: 'Photos and a song as a 30-second Status video',
    open: () => ui().setStatusMaker(true),
  },

  // Charts & lists
  {
    id: 'tier-list',
    category: 'charts',
    icon: ListOrdered,
    title: 'Tier list',
    text: 'Search shows or characters, drag them into S to D',
    open: () => useTierStore.getState().open(),
    screen: true,
  },
  {
    id: 'chart',
    category: 'charts',
    icon: ChartColumn,
    title: 'Bar, line & pie chart',
    text: 'Box office, views or any numbers as a chart, or a bar chart race video',
    open: () => void useGraphStore.getState().open(),
    screen: true,
  },
  {
    id: 'season-chart',
    category: 'charts',
    icon: CalendarDays,
    title: 'Season chart',
    text: "This season's shows by airing day",
    open: () => useChartStore.getState().open(),
    screen: true,
  },

  // Picture tools
  {
    id: 'remove-bg',
    category: 'pictures',
    icon: Eraser,
    title: 'Remove background',
    text: 'Cut a picture out of its background',
    open: () => ui().setPictureToolStart('bgRemove'),
  },
  {
    id: 'remove-object',
    category: 'pictures',
    icon: Wand2,
    title: 'Remove object',
    text: 'Paint over something in a picture to take it out',
    open: () => ui().setPictureToolStart('objectRemove'),
  },
  {
    id: 'upscale',
    category: 'pictures',
    icon: ImageUpscale,
    title: 'Upscale',
    text: 'Make a small or blurry picture larger and sharper',
    open: () => ui().setPictureToolStart('upscale'),
  },
  {
    id: 'manga-filter',
    category: 'pictures',
    icon: BookImage,
    title: 'Manga filter',
    text: 'Turn a photo into black-and-white manga art',
    open: () => ui().setPictureToolStart('manga'),
  },
  {
    id: 'sticker',
    category: 'pictures',
    icon: Smile,
    title: 'WhatsApp sticker',
    text: 'Cut out a picture, add a caption, make it move or give it a sound',
    open: () => ui().setStickerMaker(true),
  },
  {
    id: 'mosaic',
    category: 'pictures',
    icon: Sparkles,
    title: 'Photo mosaic',
    text: 'One big picture made of many small ones',
    open: () => void useMosaicStore.getState().open(),
    screen: true,
  },
  {
    id: 'compress',
    category: 'pictures',
    icon: FileDown,
    title: 'Compress images',
    text: 'Make pictures under 20 KB, 100 KB or any size you need',
    open: () => ui().setCompressImage(true),
  },

  // Documents & print
  {
    id: 'form-photo',
    category: 'documents',
    icon: IdCard,
    title: 'Photo & signature for forms',
    text: 'Exact size in cm and file size in KB, e.g. 3.6 × 5 cm, 10–15 KB',
    open: () => ui().setFormPhoto(true),
  },
  {
    id: 'passport',
    category: 'documents',
    icon: UserRound,
    title: 'Passport photo',
    text: 'India, USA, UK and more: right size, white background, print sheet',
    open: () => ui().setPassportPhoto(true),
  },
  {
    id: 'photo-pdf',
    category: 'documents',
    icon: FileText,
    title: 'Photos to PDF',
    text: 'Photos of documents or notes as one clean, scanned-looking PDF',
    open: () => ui().setPhotoPdf(true),
  },
  {
    id: 'upi-qr',
    category: 'documents',
    icon: QrCode,
    title: 'UPI QR poster',
    text: 'A print-ready "scan & pay" poster for your shop',
    open: () => ui().setQrPoster(true),
  },
  {
    id: 'card-sheet',
    category: 'documents',
    icon: LayoutGrid,
    title: 'Card sheet',
    text: 'Several designs side by side on one page',
    open: () => void useSheetStore.getState().open(),
    screen: true,
  },
];

export const toolById = (id: string): Tool | undefined => TOOLS.find((tool) => tool.id === id);

export const toolsIn = (category: CategoryId): Tool[] =>
  TOOLS.filter((tool) => tool.category === category);
