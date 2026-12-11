import { Download, QrCode, Share2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { canShareFiles } from '@/hooks/useExport';
import { LANGUAGES, translate, useLangStore, useT, type Lang } from '@/i18n';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob, downloadBlob } from '@/utils/download';
import {
  drawPoster,
  drawQrOnly,
  isUpiId,
  qrMatrix,
  upiAmount,
  upiLink,
  type PosterText,
} from '@/utils/upiQr';

type Kind = 'upi' | 'link';

const SWATCHES = ['#0f766e', '#1d4ed8', '#7c3aed', '#be123c', '#c2410c', '#15803d', '#111827'];

/** A "scan & pay" UPI poster, or a QR code for any link. Made on the phone. */
export function QrPosterDialog() {
  const open = useUiStore((s) => s.qrPoster);
  const t = useT();
  const appLang = useLangStore((s) => s.lang);
  const [kind, setKind] = useState<Kind>('upi');
  const [upiId, setUpiId] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [heading, setHeading] = useState('');
  const [color, setColor] = useState(SWATCHES[0]!);
  const [lang, setLang] = useState<Lang>(appLang);
  const [busy, setBusy] = useState(false);
  const [canShare] = useState(canShareFiles);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const idOk = isUpiId(upiId);
  const amountOk = !amount.trim() || upiAmount(amount) !== '';
  const ready = kind === 'upi' ? idOk && amountOk : link.trim().length > 0;
  const content =
    kind === 'upi' ? upiLink({ id: upiId, name, amount, note }) : link.trim().slice(0, 1200);

  const matrix = useMemo(() => {
    if (!ready) return null;
    try {
      return qrMatrix(content);
    } catch {
      return null; // Too long for a QR code.
    }
  }, [ready, content]);

  const posterText = (): PosterText => {
    const say = (text: string) => translate(lang, text);
    if (kind === 'upi') {
      const am = upiAmount(amount);
      return {
        title: name.trim() || say('Pay here'),
        line: say('Scan & pay with any UPI app'),
        under: `${say('UPI ID')}: ${upiId.trim()}`,
        amount: am ? `₹ ${Number(am).toLocaleString('en-IN')}` : '',
        footer: note.trim() || say('Check the name before you pay'),
      };
    }
    const shown = link.trim();
    return {
      title: heading.trim() || say('Scan me'),
      line: say('Point your phone camera here'),
      under: shown.length > 48 ? `${shown.slice(0, 45)}…` : shown,
      amount: '',
      footer: '',
    };
  };

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !matrix) return;
    const poster = drawPoster(matrix, posterText(), color);
    canvas.width = poster.width / 2;
    canvas.height = poster.height / 2;
    canvas.getContext('2d')!.drawImage(poster, 0, 0, canvas.width, canvas.height);
    poster.width = poster.height = 0;
    // posterText reads only the state listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matrix, color, lang, name, heading, amount, note, upiId, link, kind]);

  if (!open) return null;
  const { showToast, setReadyToShare, setQrPoster } = useUiStore.getState();

  const save = async (what: 'poster' | 'code', action: 'download' | 'share') => {
    if (!matrix) return;
    setBusy(true);
    try {
      const canvas =
        what === 'poster' ? drawPoster(matrix, posterText(), color) : drawQrOnly(matrix);
      const blob = await canvasToBlob(canvas, 'image/png');
      canvas.width = canvas.height = 0;
      const fileName = what === 'poster' ? 'qr-poster.png' : 'qr-code.png';
      const file = new File([blob], fileName, { type: 'image/png' });
      if (action === 'share') {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setReadyToShare(file);
        }
        return;
      }
      downloadBlob(file, fileName);
      showToast(
        what === 'poster' ? t('Poster saved. Print it on A4.') : t('QR code saved'),
        'success',
        file,
      );
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't make the picture"), 'error');
    } finally {
      setBusy(false);
    }
  };

  const footer = (
    <div className="space-y-2">
      <div className="flex gap-2">
        {canShare && (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Share2 />}
            disabled={!matrix || busy}
            onClick={() => void save('poster', 'share')}
          >
            {t('Share')}
          </Button>
        )}
        <Button
          variant={canShare ? 'secondary' : 'primary'}
          size="lg"
          fullWidth
          icon={<Download />}
          disabled={!matrix || busy}
          onClick={() => void save('poster', 'download')}
        >
          {t('Save poster')}
        </Button>
      </div>
      <Button
        size="sm"
        fullWidth
        disabled={!matrix || busy}
        onClick={() => void save('code', 'download')}
      >
        {t('Save the QR code only')}
      </Button>
    </div>
  );

  return (
    <ToolDialog
      id="qr-poster"
      title={t('QR code poster')}
      icon={<QrCode />}
      busy={busy}
      onClose={() => setQrPoster(false)}
      footer={footer}
    >
      <SegmentedControl
        ariaLabel={t('QR code for')}
        options={[
          { value: 'upi', label: t('UPI payment') },
          { value: 'link', label: t('Link or text') },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === 'upi' ? (
        <>
          <Field label={t('UPI ID')}>
            {(id) => (
              <TextInput
                id={id}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                autoCapitalize="off"
                autoComplete="off"
                spellCheck={false}
                inputMode="email"
                aria-invalid={upiId.trim() !== '' && !idOk}
              />
            )}
          </Field>
          {upiId.trim() !== '' && !idOk && (
            <p className="text-xs text-red-400" role="alert">
              {t('A UPI ID looks like name@bank, e.g. 9876543210@ybl')}
            </p>
          )}
          <Field label={t('Shop or your name')}>
            {(id) => (
              <TextInput
                id={id}
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('e.g. Sharma General Store')}
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('Amount (optional)')}>
              {(id) => (
                <TextInput
                  id={id}
                  value={amount}
                  inputMode="decimal"
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="₹"
                  aria-invalid={!amountOk}
                />
              )}
            </Field>
            <Field label={t('Note (optional)')}>
              {(id) => (
                <TextInput
                  id={id}
                  value={note}
                  maxLength={50}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('e.g. Thank you!')}
                />
              )}
            </Field>
          </div>
          {!amountOk && (
            <p className="text-xs text-red-400" role="alert">
              {t('Amount: a number of rupees up to 1,00,000, e.g. 250 or 99.50')}
            </p>
          )}
        </>
      ) : (
        <>
          <Field label={t('Link or text')}>
            {(id) => (
              <TextInput
                id={id}
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://"
                autoCapitalize="off"
                spellCheck={false}
              />
            )}
          </Field>
          <Field label={t('Heading')}>
            {(id) => (
              <TextInput
                id={id}
                value={heading}
                maxLength={40}
                onChange={(e) => setHeading(e.target.value)}
                placeholder={t('e.g. Our menu')}
              />
            )}
          </Field>
        </>
      )}
      <ColorPicker label={t('Colour')} value={color} onChange={setColor} swatches={SWATCHES} />
      <SegmentedControl
        ariaLabel={t('Poster language')}
        options={LANGUAGES}
        value={lang}
        onChange={setLang}
      />
      {matrix ? (
        <div className="flex justify-center rounded-lg bg-neutral-950 p-2">
          <canvas
            ref={previewRef}
            aria-label={t('Poster preview')}
            className="block max-h-[40dvh] max-w-full rounded shadow-lg"
          />
        </div>
      ) : (
        <p className="text-center text-xs text-neutral-500">
          {kind === 'upi'
            ? t('Type your UPI ID to see the poster. It is made on your phone; nothing is sent.')
            : t('Type a link to see the poster.')}
        </p>
      )}
      {kind === 'upi' && matrix && (
        <p className="text-xs text-neutral-500">
          {t('Before printing, scan it with your own UPI app and check the name shown.')}
        </p>
      )}
    </ToolDialog>
  );
}
