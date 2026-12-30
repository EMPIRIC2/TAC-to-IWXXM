/**
 * Convert panels for a draft and for a service that does not answer.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-086]
 */
import type { OfflineFacts } from '@/hooks/useConvertRun';
import { GUIDED_COPY } from '@/utils/convertGuidedCopy';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkIcon } from '../workpages/WorkIcons';

/**
 * Placeholder before the first convert.
 * @example
 * // <ConvertDraftPanel />
 */
export function ConvertDraftPanel() {
  return (
    <div
      className="wp-panel wp-edge wp-tone-neutral text-center text-muted-foreground"
      style={{ padding: 'calc(28 * var(--px)) calc(16 * var(--px))' }}
      data-testid="convert-result-empty"
    >
      {WORK_COPY.draftEmpty}
    </div>
  );
}

/**
 * Unreachable service: the draft is kept; what still works; Try again.
 * @example
 * // <ConvertOfflinePanel facts={{ lastTried: '18:02', code: 'HTTP 503' }} onRetry={() => {}} />
 */
export function ConvertOfflinePanel({
  facts,
  onRetry,
}: {
  facts: OfflineFacts;
  onRetry: () => void;
}) {
  const lists = [
    [
      '✓ ',
      WORK_COPY.stillWorks,
      [WORK_COPY.stillWorks1, WORK_COPY.stillWorks2, WORK_COPY.stillWorks3],
    ],
    [
      '○ ',
      WORK_COPY.needsConnection,
      [WORK_COPY.needsConnection1, WORK_COPY.needsConnection2],
    ],
  ] as const;
  return (
    <section
      aria-labelledby="convert-off-h"
      className="wp-panel wp-edge wp-tone-warning"
      data-testid="convert-offline"
    >
      <div className="wp-strip">
        <WorkIcon name="warning" size={24} strokeWidth={2.2} />
        <div className="wp-strip__text" role="alert">
          <h2 id="convert-off-h" className="wp-strip__title">
            {WORK_COPY.offlineTitle}
          </h2>
          <p className="wp-strip__sub">{GUIDED_COPY.offlineSub}</p>
        </div>
        <div className="wp-strip__actions">
          <button
            type="button"
            className="wp-btn wp-btn--primary"
            onClick={onRetry}
            data-testid="convert-try-again"
          >
            {WORK_COPY.tryAgain}
          </button>
        </div>
      </div>
      <div
        className="grid gap-4 p-4"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(calc(240 * var(--px)), 1fr))',
        }}
      >
        {lists.map(([mark, title, items]) => (
          <div key={title}>
            <span className="wp-lbl" style={{ marginBottom: 'calc(6 * var(--px))' }}>
              <span aria-hidden="true">{mark}</span>
              {title}
            </span>
            <ul className="m-0 pl-[1.286rem]" style={{ lineHeight: 1.7 }}>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="wp-small m-0 px-4 pb-4" data-testid="convert-offline-facts">
        {WORK_COPY.lastTried} {facts.lastTried} UTC ·{' '}
        <span className="wp-mono">{facts.code}</span>
      </p>
    </section>
  );
}
