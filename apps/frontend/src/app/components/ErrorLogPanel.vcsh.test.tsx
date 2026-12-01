/**
 * CMO T025+: lint UI must not invent INVALID_WEATHER for VCSH-only info notes.
 *
 * [Corpus: product §F15] [Corpus: product §F20] [Corpus: ui-style]
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ErrorLogPanel } from './ErrorLogPanel';
import type { LintIssueCatalogEntry } from '@/utils/api';

const weatherCatalog: LintIssueCatalogEntry = {
  code: 'INVALID_WEATHER',
  severity: 'error',
  message_template:
    'This {product} has an invalid present-weather token {token!r}. Correct the weather group.',
  product: null,
  tags: ['weather', 'metar', 'speci'],
  family: 'lint',
  source_attribution:
    'codes-wmo-int — https://codes.wmo.int/306/4678/VCSH — VCSH is valid; INVALID_WEATHER is for out-of-table tokens',
};

describe('ErrorLogPanel VCSH lint surface', () => {
  it('surfaces INVALID_WEATHER for bad wx but not for VCSH-only info notes', () => {
    const { rerender } = render(
      <ErrorLogPanel
        catalogByCode={new Map([['INVALID_WEATHER', weatherCatalog]])}
        log={{
          errors: [],
          issues: [
            {
              source: 'lint',
              message: "This METAR has an invalid present-weather token 'ZZWX'.",
              severity: 'error',
              code: 'INVALID_WEATHER',
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole('region', { name: 'Errors' })).toHaveTextContent(
      'INVALID_WEATHER',
    );
    expect(screen.getByText(/ZZWX/)).toBeInTheDocument();

    rerender(
      <ErrorLogPanel
        catalogByCode={new Map([['INVALID_WEATHER', weatherCatalog]])}
        log={{
          errors: [],
          issues: [
            {
              source: 'lint',
              message: 'METAR NOSIG trend present',
              severity: 'info',
              code: 'NOSIG_PRESENT',
            },
          ],
        }}
      />,
    );
    expect(screen.queryByText(/INVALID_WEATHER/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ZZWX/)).not.toBeInTheDocument();
    expect(screen.getByText(/NOSIG trend present/)).toBeInTheDocument();
  });
});
