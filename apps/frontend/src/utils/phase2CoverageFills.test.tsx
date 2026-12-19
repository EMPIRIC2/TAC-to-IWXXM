/**
 * Branches that the removed Convert workbench tests used to reach in shared
 * helpers that stay (result card, failure message, doc-ref guard, dialogs).
 * [Corpus: tests TC-UIR-225]
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/app/components/ui/alert-dialog';
import { enrichConvertFailureMessage } from './convertOperatorFeedback';
import { scrubInternalDocRefs } from './internalDocRefGuard';
import { assessResultCard } from './resultCard';

describe('shared helper branches', () => {
  it('keeps a blank failure message as given', () => {
    expect(enrichConvertFailureMessage('   ')).toBe('   ');
  });

  it('scrubs a missing text to an empty string', () => {
    expect(scrubInternalDocRefs(undefined as unknown as string)).toBeFalsy();
  });

  it('skips blank errors and reads issues without a severity', () => {
    const card = assessResultCard({
      errors: ['   ', 'real error'],
      issues: [{ message: 'note', code: 'N', severity: undefined }],
      xml: '<a/>',
    });
    expect(card.errors.map((e) => e.message)).toContain('real error');
    expect(card.errors.some((e) => e.message === '')).toBe(false);
  });

  it('renders an alert dialog trigger and header', () => {
    render(
      <AlertDialog open>
        <AlertDialogTrigger>Open</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Title</AlertDialogTitle>
          </AlertDialogHeader>
        </AlertDialogContent>
      </AlertDialog>,
    );
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Title');
  });
});
