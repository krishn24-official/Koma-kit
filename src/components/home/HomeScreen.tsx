import {
  HardDrive,
  Languages,
  History,
  ArrowRight,
  BookOpen,
  BookOpenText,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  Images,
  FilePlus2,
  FileDown,
  FileText,
  QrCode,
  Smartphone,
  IdCard,
  UserRound,
  ImagePlus,
  LayoutGrid,
  LayoutTemplate,
  ListOrdered,
  Smile,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { lastDesignRestored, listVersions } from '@/store/autosave';
import { restorePostSet } from '@/store/usePostSetStore';
import { droppedKind, openChartFile } from '@/store/fileOpening';
import { openEditor } from '@/store/navigation';
import { useChartStore } from '@/store/useChartStore';
import { useEditorStore } from '@/store/useEditorStore';
import { useFrameGrabStore } from '@/store/useFrameGrabStore';
import { useGifStore } from '@/store/useGifStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useTemplatesStore } from '@/store/useTemplatesStore';
import { useTierStore } from '@/store/useTierStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { LANGUAGES, t as tNow, useLangStore, useT } from '@/i18n';

const hasContent = () => {
  const s = useEditorStore.getState();
  return Object.keys(s.cells).length > 0 || s.elements.length > 0;
};

/** Someone coming back to a design they were making goes straight to it, not to Home. */
export function useSkipHomeForLastDesign(): void {
  useEffect(() => {
    void lastDesignRestored.then(async () => {
      await restorePostSet();
      if (hasContent()) useUiStore.getState().setHome(false);
    });
  }, []);
}

interface Tool {
  icon: LucideIcon;
  title: string;
  text: string;
  open: () => void;
}

const TOOLS: Tool[] = [
  {
    icon: ListOrdered,
    title: 'Tier list',
    text: 'Search shows or characters, drag them into S to D',
    open: () => useTierStore.getState().open(),
  },
  {
    icon: ChartColumn,
    title: 'Bar, line & pie chart',
    text: 'Box office, views or any numbers as a chart, or a bar chart race video',
    open: () => useGraphStore.getState().open(),
  },
  {
    icon: CalendarDays,
    title: 'Season chart',
    text: "This season's shows by airing day",
    open: () => useChartStore.getState().open(),
  },
  {
    icon: BookOpen,
    title: 'Manga page to video',
    text: 'Moves through the panels of your pages or a PDF',
    open: () => useMangaStore.getState().open(),
  },
  {
    icon: BookOpenText,
    title: 'Flipbook',
    text: 'Pages that flip and move, from a clip or your drawings',
    open: () => useFlipbookStore.getState().open(),
  },
  {
    icon: Smile,
    title: 'WhatsApp sticker',
    text: 'Cut out a picture, add a caption, make it move or give it a sound',
    open: () => useUiStore.getState().setStickerMaker(true),
  },
  {
    icon: Smartphone,
    title: 'WhatsApp Status',
    text: 'Photos and a song as a 30-second Status video',
    open: () => useUiStore.getState().setStatusMaker(true),
  },
  {
    icon: Clapperboard,
    title: 'Make a GIF',
    text: 'A moment from a clip or episode, with a caption',
    open: () => void useGifStore.getState().open(),
  },
  {
    icon: Images,
    title: 'Video to frames',
    text: 'Every frame of a clip as photos: pick and save only the ones you want',
    open: () => void useFrameGrabStore.getState().show(undefined, 0, 'all'),
  },
  {
    icon: Sparkles,
    title: 'Photo mosaic',
    text: 'One big picture made of many small ones',
    open: () => void useMosaicStore.getState().open(),
  },
  {
    icon: IdCard,
    title: 'Photo & signature for forms',
    text: 'Exact size in cm and file size in KB, e.g. 3.6 × 5 cm, 10–15 KB',
    open: () => useUiStore.getState().setFormPhoto(true),
  },
  {
    icon: UserRound,
    title: 'Passport photo',
    text: 'India, USA, UK and more: right size, white background, print sheet',
    open: () => useUiStore.getState().setPassportPhoto(true),
  },
  {
    icon: FileDown,
    title: 'Compress images',
    text: 'Make pictures under 20 KB, 100 KB or any size you need',
    open: () => useUiStore.getState().setCompressImage(true),
  },
  {
    icon: FileText,
    title: 'Photos to PDF',
    text: 'Photos of documents or notes as one clean, scanned-looking PDF',
    open: () => useUiStore.getState().setPhotoPdf(true),
  },
  {
    icon: QrCode,
    title: 'UPI QR poster',
    text: 'A print-ready "scan & pay" poster for your shop',
    open: () => useUiStore.getState().setQrPoster(true),
  },
  {
    icon: LayoutGrid,
    title: 'Card sheet',
    text: 'Several designs side by side on one page',
    open: () => void useSheetStore.getState().open(),
  },
];

/** The start page: carry on with the design, start a new one, or open one of the tools. */
export function HomeScreen() {
  const t = useT();
  const started = useEditorStore((s) => Object.keys(s.cells).length > 0 || s.elements.length > 0);
  const { uploadMany } = useMediaUpload();
  const inputRef = useRef<HTMLInputElement>(null);

  const newDesign = (then: () => void) => {
    if (
      started &&
      !window.confirm(
        tNow('Start a new design? The one you were making is cleared (Undo brings it back).'),
      )
    ) {
      return;
    }
    if (started) {
      usePlaybackStore.getState().pause();
      usePlaybackStore.getState().seek(0);
      useEditorStore.getState().resetProject();
      useTemplatesStore.getState().clearCurrent();
    }
    then();
  };

  const openTool = (tool: Tool) => {
    useUiStore.getState().setHome(false);
    tool.open();
  };

  // Earlier versions of the design (a link shows once there are some).
  const [hasVersions, setHasVersions] = useState(false);
  useEffect(() => {
    void listVersions()
      .then((list) => setHasVersions(list.length > 0))
      .catch(() => undefined);
  }, []);

  // Files dropped on Home: a template file, a chart file, or pictures and clips.
  const [dragging, setDragging] = useState(false);
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
  const onDrop = async (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    const of = (kind: ReturnType<typeof droppedKind>) =>
      files.filter((f) => droppedKind(f) === kind);
    const [templates, charts, media] = [of('template'), of('chart'), of('media')];
    if (templates.length > 0) {
      for (const file of templates) await useTemplatesStore.getState().importFile(file);
      openEditor('templates');
    } else if (charts.length > 0) {
      useUiStore.getState().setHome(false);
      // The kept charts are read first, so the opened one goes on top of them.
      await useGraphStore.getState().open();
      for (const file of charts) await openChartFile(file);
    } else if (media.length > 0) {
      newDesign(() => {
        openEditor('layout');
        void uploadMany(media);
      });
    } else {
      useUiStore
        .getState()
        .showToast(tNow('Drop pictures, clips, a .komakit template or a chart file'), 'info');
    }
  };

  return (
    <main
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // Only when leaving Home itself, not when moving between its parts.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => void onDrop(e)}
    >
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-30 m-3 flex items-center justify-center rounded-3xl border-2 border-dashed border-brand-500 bg-neutral-950/85">
          <p className="max-w-xs text-center text-sm text-white">
            <span className="block text-base font-semibold">{t('Drop to open')}</span>
            {t(
              'Pictures and clips start a design; .komakit templates and chart files open where they belong.',
            )}
          </p>
        </div>
      )}
      <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10">
        <h1 className="text-2xl leading-tight font-bold text-white sm:text-3xl">
          {t('What are you making?')}
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          {t('Free, no sign-up, no watermark. Your pictures never leave your device.')}
        </p>

        <h2 className="mt-7 mb-3 text-xs font-semibold tracking-wider text-neutral-400 uppercase">
          {t('Post design')}
        </h2>
        {started && (
          <button
            type="button"
            onClick={() => openEditor()}
            className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-brand-500 p-4 text-left text-white shadow-lg shadow-brand-500/20 transition-colors hover:bg-brand-400"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t('Continue my design')}</span>
              <span className="block text-sm text-white/80">{t('Right where you left it')}</span>
            </span>
            <ArrowRight className="size-5 shrink-0" aria-hidden />
          </button>
        )}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <StartCard
            icon={ImagePlus}
            title={t('From my pictures')}
            text={t('Pick pictures or videos, they fill the boxes')}
            primary={!started}
            onClick={() => newDesign(() => inputRef.current?.click())}
          />
          <StartCard
            icon={LayoutTemplate}
            title={t('From a template')}
            text={t('Ready-made layouts, add your pictures')}
            onClick={() => newDesign(() => openEditor('templates'))}
          />
          <StartCard
            icon={FilePlus2}
            title={t('Blank')}
            text={t('An empty 2×2 grid to build on')}
            onClick={() => newDesign(() => openEditor('layout'))}
          />
        </div>
        {hasVersions && (
          <button
            type="button"
            onClick={() => useUiStore.getState().setVersions(true)}
            className="mt-3 flex items-center gap-2 text-sm text-neutral-400 underline-offset-4 hover:text-white hover:underline"
          >
            <History className="size-4" aria-hidden />
            {t('Earlier versions of my design')}
          </button>
        )}

        <h2 className="mt-8 mb-3 text-xs font-semibold tracking-wider text-neutral-400 uppercase">
          {t('Tools')}
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TOOLS.map((tool) => (
            <button
              key={tool.title}
              type="button"
              onClick={() => openTool(tool)}
              className="flex flex-col items-start gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-3.5 text-left transition-colors hover:border-brand-500 active:bg-neutral-800"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
                <tool.icon className="size-5" aria-hidden />
              </span>
              <span className="block text-sm font-semibold text-white">{t(tool.title)}</span>
              <span className="block text-xs leading-snug text-neutral-400">{t(tool.text)}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => useUiStore.getState().setStorage(true)}
          className="mt-8 flex items-center gap-2 text-sm text-neutral-400 underline-offset-4 hover:text-white hover:underline"
        >
          <HardDrive className="size-4" aria-hidden />
          {t('Storage on this device')}
        </button>
        <LanguageSwitch />
      </div>
      <HiddenFileInput
        ref={inputRef}
        multiple
        onFiles={(files) => {
          openEditor('layout');
          void uploadMany(files);
        }}
      />
    </main>
  );
}

function StartCard({
  icon: Icon,
  title,
  text,
  primary = false,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors sm:flex-col sm:items-start',
        primary
          ? 'border-brand-500 bg-brand-500/10 hover:bg-brand-500/15'
          : 'border-neutral-800 bg-neutral-900 hover:border-brand-500 active:bg-neutral-800',
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-white">{title}</span>
        <span className="block text-xs leading-snug text-neutral-400">{text}</span>
      </span>
    </button>
  );
}

/** English or Hindi (kept on this device). */
function LanguageSwitch() {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  return (
    <div className="mt-4 flex items-center gap-2 text-sm text-neutral-400">
      <Languages className="size-4" aria-hidden />
      <span className="sr-only">Language / भाषा</span>
      {LANGUAGES.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.value}
          aria-pressed={lang === option.value}
          onClick={() => setLang(option.value)}
          className={cn(
            'rounded-full border px-3 py-1',
            lang === option.value
              ? 'border-brand-500 text-white'
              : 'border-neutral-700 hover:text-white',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
