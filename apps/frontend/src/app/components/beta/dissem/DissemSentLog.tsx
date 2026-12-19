/**
 * Sent log panel and the "Sent" banner of step 3. Both show only what the
 * API reports as sent; while sending is not connected the log is empty.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import type { SentLogEntry } from '@/utils/disseminationApi';
import { utcTime } from '@/utils/disseminationForms';
import { DC } from '@/utils/disseminationPageCopy';
import { isAccepted, logSummary } from '@/utils/disseminationSteps';
import { Button } from '../../ui/button';
import { Chevron, TickIcon } from '../BetaIcons';
import { BetaTag } from '../BetaPrimitives';

/**
 * Props for {@link DissemSentLog}.
 * @example
 * const _ = true;
 */
export interface DissemSentLogProps {
  /** Sent log, newest first. */
  entries: SentLogEntry[];
}

/**
 * Result cell text.
 *
 * @param props.result - Result text
 * @example
 * const _ = true;
 */
function ResultCell({ result }: { /** Result text. */ result: string }) {
  if (!isAccepted(result)) {
    return <>{result}</>;
  }
  return (
    <span className="bp-fg-ok" style={{ fontWeight: 600 }}>
      <span aria-hidden="true">✓ </span>
      {DC.acceptedCap}
    </span>
  );
}

/**
 * Sent log panel.
 *
 * @param props.entries - Sent log
 * @example
 * const _ = true;
 */
export function DissemSentLog({ entries }: DissemSentLogProps) {
  const any = entries.length > 0;
  return (
    <details
      className={`bp-panel bp-edge bp-edge-${any ? 'ok' : 'neutral'}`}
      open={any || undefined}
      data-testid="dissem-log"
    >
      <summary className="bp-summary bp-qrow" data-testid="dissem-log-toggle">
        <BetaTag tone={any ? 'ok' : 'neutral'} testId="dissem-log-count">
          {String(entries.length)}
        </BetaTag>
        <span className="bp-acc__text">
          <span className="bp-acc__kicker">{DC.log}</span>
          <span className="bp-acc__line" data-testid="dissem-log-summary">
            {logSummary(entries)}
          </span>
        </span>
        <Chevron />
      </summary>
      {any ? (
        <>
          <div className="bp-scroll">
            <table
              className="bp-t"
              style={{ minWidth: 'calc(720 * var(--px))' }}
              data-testid="dissem-log-table"
            >
              <thead>
                <tr>
                  <th scope="col" style={{ width: '12%' }}>
                    {DC.time}
                  </th>
                  <th scope="col" style={{ width: '24%' }}>
                    {DC.heading}
                  </th>
                  <th scope="col" style={{ width: '12%' }}>
                    {DC.channel}
                  </th>
                  <th scope="col" style={{ width: '22%' }}>
                    {DC.recipient}
                  </th>
                  <th scope="col" style={{ width: '14%' }}>
                    {DC.result}
                  </th>
                  <th scope="col" style={{ width: '16%' }}>
                    {DC.sentBy}
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={`${entry.sent_at}-${entry.heading}`}>
                    <td>{utcTime(entry.sent_at)}</td>
                    <td className="bp-mono">{entry.heading}</td>
                    <td>{entry.channel}</td>
                    <td>
                      <bdi>{entry.recipient}</bdi>
                    </td>
                    <td>
                      <ResultCell result={entry.result} />
                    </td>
                    <td>{entry.sent_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p
            className="bp-small"
            data-testid="dissem-log-note"
            style={{
              margin: 0,
              padding: 'calc(12 * var(--px)) calc(16 * var(--px)) calc(16 * var(--px))',
            }}
          >
            {DC.cannotRecall}
          </p>
        </>
      ) : (
        <p
          className="bp-fg-secondary"
          style={{ margin: 0, padding: '0 calc(16 * var(--px)) calc(16 * var(--px))' }}
        >
          {DC.logEmpty}
        </p>
      )}
    </details>
  );
}

/**
 * Props for {@link SentBanner}.
 * @example
 * const _ = true;
 */
export interface SentBannerProps {
  /** Latest send. */
  entry: SentLogEntry;
  /** Start another bulletin. */
  onAnother: () => void;
  /** Start a correction. */
  onCorrection: () => void;
}

/**
 * Green banner after a send.
 *
 * @param props.entry - Latest send
 * @param props.onAnother - Start another bulletin
 * @param props.onCorrection - Start a correction
 * @example
 * const _ = true;
 */
export function SentBanner({ entry, onAnother, onCorrection }: SentBannerProps) {
  return (
    <div
      role="status"
      className="bp-bar"
      style={{
        gap: 'calc(10 * var(--px)) calc(16 * var(--px))',
        padding: 'calc(12 * var(--px)) calc(14 * var(--px))',
        background: 'var(--success-surface)',
        border: '1px solid var(--success-border)',
        color: 'var(--success-text)',
      }}
      data-testid="dissem-sent"
    >
      <TickIcon />
      <div style={{ flex: '1 1 calc(260 * var(--px))' }}>
        <div style={{ fontSize: '1.143rem', fontWeight: 600 }}>
          {DC.sentAt} {utcTime(entry.sent_at)} {DC.utc}
        </div>
        <div>
          {entry.channel} {DC.to.toLowerCase()} <bdi>{entry.recipient}</bdi> ·{' '}
          {entry.result.toLowerCase()}
        </div>
      </div>
      <Button variant="outline" onClick={onAnother} data-testid="dissem-send-another">
        {DC.sendAnother}
      </Button>
      <Button
        variant="outline"
        onClick={onCorrection}
        data-testid="dissem-send-correction"
      >
        {DC.sendCorrection}
      </Button>
    </div>
  );
}
