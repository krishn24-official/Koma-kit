import type { ReactNode } from 'react';

interface PanelSectionProps {
  title: string;
  /**
   * For a tool that opens the editor scrolled to this section (see openEditorAt). Not an
   * id: the panels are drawn twice (side panel and phone sheet).
   */
  section?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function PanelSection({ title, section, action, children }: PanelSectionProps) {
  return (
    <section data-section={section} className={section ? 'scroll-mt-4' : undefined}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
