import { useState } from 'react';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { NIGHT, NIGHT_STYLES } from './NightTheme';
import { JournalSetupForm } from './JournalSetup';
import { useDeleteWholeJournal } from '@/hooks/useJournal';
import type { JournalSettings } from '@/lib/journal/types';

export function SettingsSheet({
  open,
  onOpenChange,
  settings,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  settings: JournalSettings | null;
}) {
  const del = useDeleteWholeJournal();
  const [confirmStep, setConfirmStep] = useState(0);

  const onDelete = () => {
    if (confirmStep < 2) { setConfirmStep(confirmStep + 1); return; }
    del.mutate(undefined, {
      onSuccess: () => { toast.success('Your journal was deleted.'); setConfirmStep(0); onOpenChange(false); },
      onError: () => toast.error("Couldn't delete. Try again."),
    });
  };

  return (
    <Sheet open={open} onOpenChange={o => { onOpenChange(o); if (!o) setConfirmStep(0); }}>
      <SheetContent side="right" className="overflow-y-auto border-l-0 w-full sm:max-w-md" style={{ background: NIGHT.bg }}>
        <style>{NIGHT_STYLES}</style>
        <SheetHeader className="mb-6 text-left">
          <SheetTitle style={{ color: NIGHT.text }}>Journal settings</SheetTitle>
          <SheetDescription style={{ color: NIGHT.faint }}>Your bedtime, your plan and your reminder.</SheetDescription>
        </SheetHeader>
        {/* key: reset the form to the saved values each time the sheet opens */}
        <JournalSetupForm key={String(open)} settings={settings} submitLabel="Save" onSaved={() => onOpenChange(false)} />

        <div className="mt-10 pt-6 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
          <button type="button" className="nj-link" style={{ color: confirmStep ? '#f87171' : undefined }} onClick={onDelete} disabled={del.isPending}>
            {confirmStep === 0 && 'Delete my whole journal'}
            {confirmStep === 1 && 'This deletes every page forever. Tap again to continue.'}
            {confirmStep === 2 && 'Last check: tap once more to delete everything.'}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
