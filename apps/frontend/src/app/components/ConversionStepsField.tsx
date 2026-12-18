/**
 * Conversion steps on Preferences › Converting: one rule set per step, with
 * Reset to WMO defaults. Changes apply at once (Convert reads them).
 * [Corpus: fr FR-099] [Corpus: domain §Profiles]
 */

import { useState } from 'react';

import {
  persistConversionSteps,
  readConversionSteps,
  resetConversionSteps,
  stepsAfterChange,
} from '@/utils/conversionSteps';
import type { WmoLibraryDefaultsSync } from '@/utils/wmoLibraryDefaultsSync';
import { LibraryPickersBar } from './LibraryPickersBar';
import { Button } from './ui/button';

/**
 * Props for {@link ConversionStepsField}.
 * @example
 * const _ = true;
 */
export interface ConversionStepsFieldProps {
  /** Open Rule catalogs for a step's family. */
  onOpenCatalog: (family: 'conversion' | 'lint' | 'iwxxm' | 'decoding') => void;
}

/**
 * Conversion steps pickers.
 *
 * @param props.onOpenCatalog - Open Rule catalogs for a family
 * @example
 * const _ = true;
 */
export function ConversionStepsField({ onOpenCatalog }: ConversionStepsFieldProps) {
  const [steps, setSteps] = useState<WmoLibraryDefaultsSync>(readConversionSteps);
  const [note, setNote] = useState<string | null>(null);
  const apply = (next: WmoLibraryDefaultsSync, text: string) => {
    persistConversionSteps(next);
    setSteps(next);
    setNote(text);
  };
  return (
    <div data-testid="preferences-conversion-steps">
      <span className="pg-lbl">Conversion steps</span>
      <span className="pg-hint" style={{ marginBottom: 8 }}>
        The rule set Convert uses for decoding, TAC checks, IWXXM mapping and IWXXM
        checks. These apply at once.
      </span>
      <LibraryPickersBar
        values={{ ...steps.libraryIds }}
        onChange={(next, engine) =>
          apply(
            stepsAfterChange(next, steps.profile, engine),
            'Conversion steps updated.',
          )
        }
        onOpenCatalog={onOpenCatalog}
      />
      <div className="pg-switch-row" style={{ gap: 8 }}>
        <Button
          type="button"
          variant="outline"
          className="pg-btn-plain"
          data-testid="reset-wmo-library-defaults"
          onClick={() => {
            const sync = resetConversionSteps();
            setSteps(sync);
            setNote('Conversion steps are back to the WMO defaults.');
          }}
        >
          Reset to WMO defaults
        </Button>
        {note ? (
          <span className="pg-status" role="status" data-tone="ok">
            {note}
          </span>
        ) : null}
      </div>
    </div>
  );
}
