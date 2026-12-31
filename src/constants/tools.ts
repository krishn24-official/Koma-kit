/**
 * Every tool in Koma Kit, sorted into categories. Home, the side menu and search
 * ("Search everything", Ctrl K) all list them from here.
 */
import {
  Aperture,
  AppWindow,
  AudioLines,
  Scissors,
  BookImage,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Camera,
  ChartColumn,
  Clapperboard,
  Eraser,
  FileDown,
  MonitorSmartphone,
  FilePlus2,
  FileText,
  Film,
  GalleryHorizontal,
  GalleryHorizontalEnd,
  Hourglass,
  IdCard,
  ImagePlus,
  ImageUpscale,
  Images,
  Laugh,
  Layers2,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  ListOrdered,
  MessageSquareQuote,
  MonitorPlay,
  Music,
  Newspaper,
  Palette,
  PenLine,
  Play,
  Presentation,
  Printer,
  QrCode,
  Smartphone,
  Smile,
  Sparkles,
  Speech,
  Subtitles,
  Swords,
  UserRound,
  Wand2,
  WandSparkles,
  type LucideIcon,
  Zap,
  ScanFace,
} from 'lucide-react';
import { openEditor, pickPicturesForNewDesign, startNewDesign } from '@/store/navigation';
import type { PanelId } from '@/store/useUiStore';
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
  /** More words search finds it by ("slides swipe" for a carousel). */
  keywords?: string;
}

const ui = () => useUiStore.getState();

/**
 * Opens the editor on `panel`, scrolled to a section (PanelSection's `section`). The
 * panels are drawn twice (side panel and phone sheet): the one on screen is used.
 */
function openEditorAt(panel: PanelId, section: string) {
  openEditor(panel);
  // Once the tab is on screen.
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      [...document.querySelectorAll(`[data-section="${section}"]`)]
        .find((el) => el.getClientRects().length > 0)
        ?.scrollIntoView({ block: 'start' }),
    ),
  );
}

/**
 * "Carousel post": the design becomes one wide canvas cut into slides (an Instagram
 * carousel to start with; X's 2–20 pictures are a tap away), and the Size tab opens on
 * its settings. Nothing is cleared: Undo, or "One picture" there, turns it back.
 */
function openCarousel() {
  const editor = useEditorStore.getState();
  if (!editor.canvasSize.split) {
    editor.setCanvasSize(splitCanvasSize({ platform: 'instagram', slides: 3, shape: '4:5' }));
  }
  openEditorAt('canvas', 'carousel-settings');
}

/** The chart maker, with Download open on Carousel. */
async function openChartCarousel() {
  await useGraphStore.getState().open();
  useGraphStore.setState({ downloadAs: 'carousel' });
  ui().setDownloadDialogOpen(true);
}

/** A picture tool on a picture: a new one, or one already in the design. */
const pictureTool = (tool: Parameters<ReturnType<typeof ui>['setPictureToolStart']>[0]) => () =>
  ui().setPictureToolStart(tool);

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
    text: 'One wide design cut into up to 20 swipeable slides for Instagram or an X post',
    open: openCarousel,
    keywords: 'slides swipe multiple pictures',
  },
  {
    id: 'batch-posts',
    category: 'posts',
    icon: GalleryHorizontalEnd,
    title: 'One post per picture',
    text: 'Your design as a template: each picture you pick gets its own post',
    open: () => {
      openEditor();
      ui().setBatchPosts(true);
    },
    keywords: 'batch many bulk series',
  },
  {
    id: 'character-front',
    category: 'posts',
    icon: Layers2,
    title: 'Character in front of text',
    text: 'The thumbnail look: the character cut out and put over your title',
    open: pictureTool('charFront'),
    keywords: 'thumbnail behind title cut out',
  },
  {
    id: 'manga-bubbles',
    category: 'posts',
    icon: Speech,
    title: 'Speech bubbles & manga effects',
    text: 'Bubbles, sound effects and action lines on your design',
    open: () => openEditorAt('elements', 'manga-bubbles'),
    keywords: 'speech bubble sfx comic',
  },
  {
    id: 'manga-collage',
    category: 'posts',
    icon: LayoutDashboard,
    title: 'Manga panel collage',
    text: 'Your pictures in slanted manga panels',
    open: () => openEditorAt('layout', 'manga-collage'),
    keywords: 'panels comic layout',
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
    id: 'thumbnail',
    category: 'posts',
    icon: MonitorPlay,
    title: 'Thumbnail maker',
    text: 'A YouTube thumbnail or Reels cover: you cut out in front, a big title beside you',
    open: () => {
      openEditor();
      ui().setThumbnail(true);
    },
    keywords: 'thumbnail youtube cover reels shorts clickbait title face cutout outline',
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
    keywords: 'twitter tweet reel',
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
    keywords: 'screenshots carousel slides',
  },
  {
    id: 'grab-frames',
    category: 'video',
    icon: Camera,
    title: 'Grab frames into my design',
    text: 'Find the exact moments in a clip or episode: they go straight into your boxes',
    open: () => {
      openEditor();
      void useFrameGrabStore.getState().show();
    },
    keywords: 'screenshot episode scene',
  },
  {
    id: 'animate-poster',
    category: 'video',
    icon: Play,
    title: 'Animate the poster',
    text: 'Pictures and text come in one by one, as a video',
    open: () => openEditorAt('elements', 'animate-poster'),
    keywords: 'build up motion intro',
  },
  {
    id: 'clip-on-screen',
    category: 'video',
    icon: MonitorPlay,
    title: 'Clip on a screen',
    text: 'Play a clip on a TV, phone or monitor in your video, fitted to it in perspective',
    open: () => openEditorAt('elements', 'for-videos'),
    keywords: 'tv television monitor phone screen replace mockup watching new episode',
  },
  {
    id: 'device-frame',
    category: 'video',
    icon: Smartphone,
    title: 'Device frame',
    text: 'Your clip playing in a phone, TV, old TV, laptop, tablet or monitor',
    open: () => openEditorAt('elements', 'for-videos'),
    keywords: 'mockup phone tv crt laptop tablet monitor frame bezel',
  },
  {
    id: 'reaction',
    category: 'video',
    icon: Laugh,
    title: 'Reaction GIF or clip',
    text: 'Someone reacting to your clip: in a face-cam circle, or the character cut out',
    open: () => openEditorAt('elements', 'for-videos'),
    keywords: 'reaction gif facecam face cam cutout sticker meme reacting',
  },
  {
    id: 'scene-window',
    category: 'video',
    icon: AppWindow,
    title: 'Scene with a window',
    text: 'A picture of someone watching, your clip playing in its window, sky or TV, the character in front',
    open: () => openEditorAt('elements', 'for-videos'),
    keywords: 'scene window sky watching background behind character front room night',
  },
  {
    id: 'auto-captions',
    category: 'video',
    icon: AudioLines,
    title: 'Auto captions',
    text: "Captions from what's said in your video, word by word, made on your device",
    open: () => openEditorAt('elements', 'captions'),
    keywords: 'captions subtitles speech to text transcribe voice words karaoke reels hindi',
  },
  {
    id: 'remove-silences',
    category: 'video',
    icon: Scissors,
    title: 'Remove silences',
    text: 'Cut the pauses out of what you say, like jump cuts, captions kept in step',
    open: () => openEditorAt('elements', 'silences'),
    keywords: 'silence pause jump cut talking head trim dead air gaps shorten',
  },
  {
    id: 'auto-reframe',
    category: 'video',
    icon: ScanFace,
    title: 'Auto-reframe',
    text: 'Turn a wide video into a tall Reel that follows the person in it',
    open: () => openEditorAt('elements', 'reframe'),
    keywords: 'reframe crop vertical portrait 9:16 16:9 landscape follow track face person podcast clip shorts reels tiktok',
  },
  {
    id: 'hook-progress',
    category: 'video',
    icon: Zap,
    title: 'Hook text & progress bar',
    text: 'A big line in the first seconds, and a bar that fills as the video plays',
    open: () => openEditorAt('elements', 'hook'),
    keywords: 'hook intro opening first seconds retention progress bar timer loading watch time reels shorts',
  },
  {
    id: 'subtitles',
    category: 'video',
    icon: Subtitles,
    title: 'Subtitles, slideshow & timed pictures',
    text: 'Lines that show at the times you type, and pictures that change over time',
    open: () => openEditorAt('elements', 'for-videos'),
    keywords: 'captions srt lyrics',
  },
  {
    id: 'sound',
    category: 'video',
    icon: Music,
    title: 'Add music',
    text: 'A song or sound under your video, trimmed and faded',
    open: () => openEditorAt('elements', 'sound'),
    keywords: 'audio song soundtrack',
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
    keywords: 'box office collection graph',
  },
  {
    id: 'chart-carousel',
    category: 'charts',
    icon: Presentation,
    title: 'Chart carousel',
    text: 'A long ranking or many days shared out over slides to swipe',
    open: () => void openChartCarousel(),
    screen: true,
    keywords: 'slides instagram top 20 ranking',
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
    id: 'blur-bg',
    category: 'pictures',
    icon: Aperture,
    title: 'Blur background',
    text: 'Keep the person sharp and blur what is behind them',
    open: pictureTool('bgBlur'),
    keywords: 'portrait bokeh',
  },
  {
    id: 'line-art',
    category: 'pictures',
    icon: PenLine,
    title: 'Line art & sketch',
    text: 'A picture as ink lines or a pencil drawing',
    open: pictureTool('lineArt'),
    keywords: 'drawing pencil outline',
  },
  {
    id: 'poster-looks',
    category: 'pictures',
    icon: Palette,
    title: 'Poster looks',
    text: 'Duotone, glitch or pixel art',
    open: pictureTool('posterLook'),
    keywords: 'filter effect retro',
  },
  {
    id: 'batch-remove-bg',
    category: 'pictures',
    icon: Eraser,
    title: 'Remove many backgrounds',
    text: 'Cut out every picture in your design at once',
    open: () => {
      openEditor();
      ui().setBatchCutout(true);
    },
    keywords: 'batch bulk cutout',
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
  {
    id: 'wallpaper',
    category: 'pictures',
    icon: MonitorSmartphone,
    title: 'Wallpaper',
    text: 'The whole picture fitted to your laptop or phone screen, nothing cut off',
    open: () => ui().setWallpaper(true),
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
