/**
 * Conversion steps on Preferences: a picker change is stored at once and a
 * step opens its rule catalog. [Corpus: fr FR-099] [Corpus: tests TC-UIR3-003]
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { readConversionSteps } from '@/utils/conversionSteps';
import { ConversionStepsField } from './ConversionStepsField';

vi.mock('./LibraryPickersBar', () => ({
  LibraryPickersBar: (props: {
    values: { conversionLibraryId: string };
    onChange: (next: Record<string, string>, engine?: string) => void;
    onOpenCatalog: (family: 'lint') => void;
  }) => (
    <div>
      <button
        type="button"
        onClick={() =>
          props.onChange(
            {
              ...props.values,
              conversionLibraryId: 'LIB.TEST',
              disseminationLibraryId: '',
            },
            'ICAO_2025',
          )
        }
      >
        Pick
      </button>
      <button type="button" onClick={() => props.onOpenCatalog('lint')}>
        Catalog
      </button>
    </div>
  ),
}));

describe('ConversionStepsField', () => {
  beforeEach(() => localStorage.clear());

  it('stores a picked step at once and says so', async () => {
    const user = userEvent.setup();
    const onOpenCatalog = vi.fn();
    render(<ConversionStepsField onOpenCatalog={onOpenCatalog} />);
    await user.click(screen.getByRole('button', { name: 'Pick' }));
    expect(screen.getByRole('status')).toHaveTextContent('Conversion steps updated.');
    expect(readConversionSteps().libraryIds.conversionLibraryId).toBe('LIB.TEST');
    await user.click(screen.getByRole('button', { name: 'Catalog' }));
    expect(onOpenCatalog).toHaveBeenCalledWith('lint');
  });
});
