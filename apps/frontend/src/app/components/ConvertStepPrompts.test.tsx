import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ConvertStepPrompts } from './ConvertStepPrompts';
import { CONVERT_TUTORIAL_FALLBACK } from '@/utils/convertTutorial';

describe('ConvertStepPrompts', () => {
  it('S: shows steps when open', () => {
    render(
      <ConvertStepPrompts
        tutorial={CONVERT_TUTORIAL_FALLBACK}
        open
        onDismiss={() => undefined}
        onOpenHelp={() => undefined}
      />,
    );
    expect(screen.getByTestId('convert-step-prompts')).toBeInTheDocument();
    expect(screen.getByTestId('convert-step-paste')).toBeInTheDocument();
  });

  it('M: dismiss hides prompts', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(
      <ConvertStepPrompts
        tutorial={CONVERT_TUTORIAL_FALLBACK}
        open
        onDismiss={onDismiss}
        onOpenHelp={() => undefined}
      />,
    );
    await user.click(screen.getByTestId('convert-step-prompts-dismiss'));
    expect(onDismiss).toHaveBeenCalled();
  });

  it('F: closed returns null', () => {
    const { container } = render(
      <ConvertStepPrompts
        tutorial={CONVERT_TUTORIAL_FALLBACK}
        open={false}
        onDismiss={() => undefined}
        onOpenHelp={() => undefined}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
