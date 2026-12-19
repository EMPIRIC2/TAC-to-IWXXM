/**
 * Dissemination parts on their own: the WIS2 station box and the heading
 * builder hook when a request is replaced.
 * [Corpus: tests]
 */

import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as api from '@/utils/disseminationApi';
import { HEADING, TOPICS } from '@/test/dissemFixtures';
import { Wis2Panel } from './DissemChannelPanels';
import { useDissemHeading } from './useDissemHeading';

vi.mock('@/utils/disseminationApi');

const PANEL = {
  topic: TOPICS[0]!,
  topics: TOPICS,
  onTopic: vi.fn(),
  link: 'x',
  connected: true,
  routeNote: 'note',
  onNavigate: vi.fn(),
};

describe('Wis2Panel', () => {
  it('shows no station, or a K station without a country', () => {
    const view = render(<Wis2Panel {...PANEL} station={null} />);
    expect(screen.getByTestId('dissem-wis2-station')).toHaveTextContent(/^$/);
    view.rerender(<Wis2Panel {...PANEL} station="KJFK" />);
    expect(screen.getByTestId('dissem-wis2-station')).toHaveTextContent(/^KJFK$/);
  });
});

describe('useDissemHeading', () => {
  beforeEach(() => vi.clearAllMocks());

  it('drops a replaced request', async () => {
    vi.mocked(api.buildHeading).mockImplementation(
      (_token, reports, signal) =>
        new Promise((resolve, reject) => {
          if (reports[0]?.tac === 'old') {
            signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
            return;
          }
          resolve(HEADING);
        }),
    );
    const { result, rerender } = renderHook(
      ({ tac }) => useDissemHeading('tok', [{ product: 'METAR', tac }], 0),
      { initialProps: { tac: 'old' } },
    );
    expect(result.current.loading).toBe(true);
    rerender({ tac: 'new' });
    await waitFor(() => expect(result.current.heading).toEqual(HEADING));
    expect(result.current.error).toBeNull();
  });
});
