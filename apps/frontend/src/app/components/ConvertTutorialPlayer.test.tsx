import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { ConvertTutorialPlayer } from './ConvertTutorialPlayer';
import { CONVERT_TUTORIAL_FALLBACK } from '@/utils/convertTutorial';

describe('ConvertTutorialPlayer', () => {
  it('S: renders video when videoSrc is set', () => {
    render(<ConvertTutorialPlayer tutorial={CONVERT_TUTORIAL_FALLBACK} />);
    expect(screen.getByTestId('convert-tutorial-video')).toBeInTheDocument();
  });

  it('F: shows missing note when videoSrc is null', () => {
    render(
      <ConvertTutorialPlayer
        tutorial={{ ...CONVERT_TUTORIAL_FALLBACK, videoSrc: null }}
      />,
    );
    expect(screen.getByTestId('convert-tutorial-video-missing')).toBeInTheDocument();
  });
});
