/**
 * Shared page footer: one line of links, and the Feedback control that
 * opens the beta-feedback issue URL.
 * [Corpus: ui-style §Page footer] [Corpus: tests]
 * @example
 * const _ = true;
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';

import { OperatorFooter } from './OperatorFooter';
import { getApiBaseUrl } from '@/utils/apiBase';
import {
  FEEDBACK_MESSAGE_REQUIRED,
  FEEDBACK_OPEN_LABEL,
  FEEDBACK_POPUP_BLOCKED,
} from '@/utils/betaFeedback';
import {
  SHELL_FOOTER_LABELS,
  SHELL_GITHUB_URL,
  SHELL_PYPI_URL,
} from '@/utils/shellNav';

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}));

describe('OperatorFooter layout', () => {
  it('puts GitHub, PyPI, API, Privacy, Feedback, and Terms on one line', () => {
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    const footer = screen.getByTestId('operator-footer');
    expect(footer.tagName).toBe('FOOTER');
    expect(footer.className.split(/\s+/)).toContain('shell-footer');

    const group = screen.getByRole('group', { name: 'Site links' });
    expect(group).toBe(within(footer).getByTestId('operator-footer-links'));
    expect(group.className).toMatch(/\bflex\b/);
    expect(group.className).toMatch(/\bflex-row\b/);
    expect(group.className).toMatch(/\bflex-wrap\b/);

    const controls = [...group.querySelectorAll('a, button')];
    expect(controls.map((el) => `${el.tagName}:${el.textContent}`)).toEqual([
      'A:GitHub',
      'A:PyPI',
      'A:API',
      'A:Privacy',
      'BUTTON:Feedback',
      'BUTTON:Terms',
    ]);
    expect(
      [...group.querySelectorAll('span[aria-hidden="true"]')].map(
        (el) => el.textContent,
      ),
    ).toEqual(['·', '·', '·', '·', '·']);
    expect(group.firstElementChild?.tagName).toBe('A');

    expect(within(group).getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    expect(within(group).getByTestId('footer-privacy')).toHaveTextContent(
      SHELL_FOOTER_LABELS.privacy,
    );
    expect(within(group).getByTestId('footer-feedback')).toHaveTextContent(
      SHELL_FOOTER_LABELS.feedback,
    );
    expect(
      within(group).getByRole('button', { name: 'Open terms of service' }),
    ).toHaveTextContent(SHELL_FOOTER_LABELS.terms);
  });

  it('opens the public project pages and the API docs in a new tab', () => {
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    const expected: [string, string][] = [
      ['GitHub', SHELL_GITHUB_URL],
      ['PyPI', SHELL_PYPI_URL],
      ['API', `${getApiBaseUrl()}/docs`],
    ];
    for (const [name, href] of expected) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(SHELL_GITHUB_URL).toBe('https://github.com/EMPIRIC2/TAC-to-IWXXM');
    expect(SHELL_PYPI_URL).toBe('https://pypi.org/project/tac2iwxxm/');
  });

  it('calls the Privacy and Terms handlers', async () => {
    const user = userEvent.setup();
    const onOpenPrivacy = vi.fn();
    const onOpenTerms = vi.fn();
    render(<OperatorFooter onOpenPrivacy={onOpenPrivacy} onOpenTerms={onOpenTerms} />);

    await user.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(onOpenPrivacy).toHaveBeenCalledOnce();
    expect(onOpenTerms).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Open terms of service' }));
    expect(onOpenTerms).toHaveBeenCalledOnce();
    expect(onOpenPrivacy).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('feedback-dialog')).not.toBeInTheDocument();
  });

  it('has no collapse handle, no Beta badge, and no "powered by" sentence', () => {
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    const footer = screen.getByTestId('operator-footer');
    expect(screen.queryByTestId('operator-footer-collapse')).not.toBeInTheDocument();
    expect(screen.queryByTestId('operator-footer-reveal')).not.toBeInTheDocument();
    expect(within(footer).queryByTestId('beta-badge')).not.toBeInTheDocument();
    expect(footer.textContent).toBe('GitHub·PyPI·API·Privacy·Feedback·Terms');
    expect(footer.textContent ?? '').not.toMatch(/powered by/i);
  });
});

describe('OperatorFooter feedback', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
  });

  it('shows Feedback and opens the beta-feedback URL from the dialog', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    const footer = screen.getByTestId('operator-footer');
    const control = within(footer).getByTestId('footer-feedback');
    expect(control).toHaveTextContent('Feedback');
    expect(control).toHaveAccessibleName(FEEDBACK_OPEN_LABEL);

    await user.click(control);
    const dialog = screen.getByTestId('feedback-dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByTestId('beta-badge')).toHaveTextContent('Beta');

    await user.selectOptions(screen.getByLabelText('Category'), 'feature');
    await user.type(screen.getByLabelText('Message'), 'The map froze');
    await user.type(
      screen.getByLabelText('Email or contact (optional)'),
      'ada@example.com',
    );

    const submit = screen.getByTestId('feedback-submit');
    const href = submit.getAttribute('href') ?? '';
    const url = new URL(href);
    expect(url.origin + url.pathname).toBe(
      'https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/new',
    );
    expect(url.searchParams.get('labels')).toBe('beta-feedback');
    expect(
      href.startsWith('https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/new?'),
    ).toBe(true);
    const body = url.searchParams.get('body') ?? '';
    expect(body).toContain('Category: Feature');
    expect(body).toContain('The map froze');
    expect(body).toContain('Contact: ada@example.com');
    expect(body).toContain(`Page: ${window.location.href}`);
    expect(body).not.toMatch(/METAR|<\?xml/);

    await user.click(submit);
    expect(open).toHaveBeenCalledWith(href, '_blank', 'noopener,noreferrer');
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByTestId('feedback-dialog')).not.toBeInTheDocument();
    open.mockRestore();
  });

  it('asks for a message and toasts when the browser blocks the tab', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Open feedback' }));
    await user.click(screen.getByTestId('feedback-submit'));
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByText(FEEDBACK_MESSAGE_REQUIRED)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Message'), 'Need a clearer error');
    await user.clear(screen.getByLabelText('Page (optional)'));
    await user.click(screen.getByTestId('feedback-submit'));
    expect(open).toHaveBeenCalledOnce();
    const blockedUrl = new URL(String(open.mock.calls[0]?.[0]));
    const body = blockedUrl.searchParams.get('body') ?? '';
    expect(blockedUrl.searchParams.get('labels')).toBe('beta-feedback');
    expect(body).toContain('Category: Bug');
    expect(body).toContain('Need a clearer error');
    expect(body).not.toContain('Contact:');
    expect(body).not.toContain('Page:');
    expect(body).not.toMatch(/METAR|<\?xml/);
    expect(toast.error).toHaveBeenCalledWith(FEEDBACK_POPUP_BLOCKED);
    expect(screen.getByTestId('feedback-dialog')).toBeInTheDocument();
    open.mockRestore();
  });

  it('closes feedback when the dialog close control is used', async () => {
    const user = userEvent.setup();
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Open feedback' }));
    expect(screen.getByTestId('feedback-dialog')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'not-a-category' },
    });
    expect(screen.getByLabelText('Category')).toHaveValue('bug');

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('feedback-dialog')).not.toBeInTheDocument();
  });

  it('submits the feedback form and opens the issue', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    render(<OperatorFooter onOpenPrivacy={vi.fn()} onOpenTerms={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Open feedback' }));
    await user.type(screen.getByLabelText('Message'), 'Form submit path');
    const form = screen.getByTestId('feedback-dialog').querySelector('form');
    expect(form).toBeInstanceOf(HTMLFormElement);
    fireEvent.submit(form as HTMLFormElement);

    expect(open).toHaveBeenCalled();
    expect(screen.queryByTestId('feedback-dialog')).not.toBeInTheDocument();
    open.mockRestore();
  });
});
