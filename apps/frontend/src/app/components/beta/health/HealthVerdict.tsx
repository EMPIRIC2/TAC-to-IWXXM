/**
 * Station health verdict: "N of M stations met WMO standards", the
 * "Show the N" button and three tiles that filter the table.
 * [Corpus: ui-style §Verdict] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import type { HealthVerdictModel, HealthTile } from '@/utils/stationHealthPageCells';
import type { HealthStatus } from '@/utils/stationHealthPageModel';
import { BetaVerdict } from '../BetaPrimitives';

/**
 * Props for {@link HealthVerdict}.
 * @example
 * const _ = true;
 */
export interface HealthVerdictProps {
  /** Verdict text. */
  verdict: HealthVerdictModel;
  /** Tiles. */
  tiles: readonly HealthTile[];
  /** Current status choice. */
  status: HealthStatus;
  /** Show the stations that did not meet the standards. */
  onShowBad: () => void;
  /** Press a tile. */
  onTile: (status: HealthTile['status']) => void;
}

/**
 * Verdict section.
 *
 * @param props - See {@link HealthVerdictProps}
 * @example
 * const _ = true;
 */
export function HealthVerdict({
  verdict,
  tiles,
  status,
  onShowBad,
  onTile,
}: HealthVerdictProps) {
  return (
    <BetaVerdict
      tone={verdict.tone}
      headingId="health-verdict-h"
      head={verdict.head}
      sub={verdict.sub}
      live
      testId="health-verdict"
      action={
        verdict.action ? (
          <Button onClick={onShowBad} data-testid="health-verdict-show-bad">
            {verdict.action}
          </Button>
        ) : null
      }
    >
      <div className="bp-tiles">
        {tiles.map((t) => (
          <button
            key={t.status}
            type="button"
            className="bp-tile"
            aria-pressed={status === t.status}
            onClick={() => onTile(t.status)}
            data-testid={`health-tile-${t.status}`}
          >
            <span className="bp-tile__label">{t.label}</span>
            <span className="bp-tile__big">{t.big}</span>
            <span className={`bp-tile__sub bp-fg-${t.tone}`}>
              <span aria-hidden="true">{t.mark} </span>
              {t.sub}
            </span>
          </button>
        ))}
      </div>
    </BetaVerdict>
  );
}
