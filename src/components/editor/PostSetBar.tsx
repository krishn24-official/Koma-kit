import { Download, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { usePostSetStore } from '@/store/usePostSetStore';
import { cn } from '@/utils/cn';

/**
 * Shown above the canvas while a post set is open: one button per post (the open one
 * is edited with every tool), Download all, and close.
 */
export function PostSetBar() {
  const posts = usePostSetStore((s) => s.posts);
  const current = usePostSetStore((s) => s.current);
  const busy = usePostSetStore((s) => s.busy);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the open post's button in view (e.g. post 7 of 10 after a reload).
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current, posts.length]);

  if (posts.length === 0) return null;
  const { open, downloadAll, leave } = usePostSetStore.getState();

  const close = () => {
    const others = posts.length - 1;
    if (
      window.confirm(
        `Close these posts? The open one stays in the editor; the other ${others === 1 ? 'post is' : `${others} posts are`} removed. Download them first to keep them.`,
      )
    ) {
      leave();
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-brand-500/30 bg-brand-500/10 px-3 py-2">
      <div
        ref={listRef}
        role="group"
        aria-label={`Posts: ${current + 1} of ${posts.length} open`}
        className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]"
      >
        {posts.map((post, i) => (
          <button
            key={post.id}
            type="button"
            aria-pressed={i === current}
            aria-label={`Post ${i + 1}: ${post.name}`}
            disabled={!!busy}
            onClick={() => open(i)}
            className={cn(
              'flex max-w-[8rem] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
              i === current
                ? 'border-brand-500 bg-brand-500 text-white'
                : 'border-neutral-700 text-neutral-300 hover:border-neutral-500',
            )}
          >
            <span className="font-semibold tabular-nums">{i + 1}</span>
            <span className="truncate">{post.name}</span>
          </button>
        ))}
      </div>
      <Button
        size="sm"
        variant="primary"
        icon={<Download />}
        loading={!!busy}
        onClick={() => void downloadAll()}
      >
        {busy ? busy.replace(/^Making post (\d+) of (\d+)…$/, '$1/$2') : 'All'}
      </Button>
      <IconButton label="Close these posts" icon={<X />} disabled={!!busy} onClick={close} />
    </div>
  );
}
