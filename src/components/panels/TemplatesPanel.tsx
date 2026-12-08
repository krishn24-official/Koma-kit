import { House } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { goHome } from '@/store/navigation';
import { MyTemplatesSection } from './MyTemplatesSection';
import { TemplatesSection } from './TemplatesSection';

/** Saved designs (My templates) and ready-made starter templates. The tools live on Home. */
export function TemplatesPanel() {
  return (
    <div className="space-y-6">
      <MyTemplatesSection />
      <TemplatesSection />
      <Button fullWidth variant="ghost" icon={<House />} onClick={goHome}>
        Tier list, season chart, GIF and more on Home
      </Button>
    </div>
  );
}
