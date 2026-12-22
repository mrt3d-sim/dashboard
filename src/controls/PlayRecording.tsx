import { useState, type ReactNode } from 'react';
import { useAppContext } from '../AppContext';
import { useI18n } from '../i18n/I18nProvider';

/** Starts the recording, and says so when it cannot be loaded. `children`: buttons that stand before it. */
export function PlayRecording({ primary = false, children }: { primary?: boolean; children?: ReactNode }) {
  const { t } = useI18n();
  const { play } = useAppContext();
  const [loading, setLoading] = useState<boolean | 'failed'>(false);
  return (
    <>
      <div className="control-row">
        {children}
        <button
          type="button"
          className={primary ? 'btn btn-primary' : 'btn'}
          aria-disabled={loading === true || undefined}
          onClick={() => {
            if (loading === true) return;
            setLoading(true);
            void play().then((playing) => {
              if (!playing) setLoading('failed');
            });
          }}
        >
          {t('recording.play')}
        </button>
      </div>
      <p className="control-hint" role="status" data-tone={loading === 'failed' ? 'bad' : undefined}>
        {loading === true ? t('recording.loading') : loading === 'failed' ? t('recording.failed') : null}
      </p>
    </>
  );
}
