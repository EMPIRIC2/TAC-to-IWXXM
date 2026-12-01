/**
 * In-app Convert Help instructions (UJ-088 / UJ-054 deepen).
 *
 * [Corpus: product §F7] [Corpus: journeys §UJ-088] [Corpus: ui-style]
 */

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { ConvertTutorialPlayer } from './ConvertTutorialPlayer';
import { OPERATOR_ONE_PAGER_URL } from '@/utils/operatorHelp';
import {
  OPERATOR_HELP_DIALOG_INTRO,
  OPERATOR_HELP_DIALOG_TITLE,
  OPERATOR_HELP_GOT_IT_LABEL,
  OPERATOR_HELP_ONE_PAGER_LINK_LABEL,
  OPERATOR_INSTRUCTION_SECTIONS,
} from '@/utils/operatorInstructionsContent';
import { CONVERT_TUTORIAL_FALLBACK } from '@/utils/convertTutorial';

/**
 * Props for the Convert Help checklist dialog.
 * @example
 * const _ = true;
 */
export interface ConvertHelpChecklistProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Operator instructions dialog; depth link to the one-pager.
 *
 * @param props.open - Whether the dialog is visible
 * @param props.onOpenChange - Open-state setter
 * @example
 * const _ = true;
 */
export function ConvertHelpChecklist({
  open,
  onOpenChange,
}: ConvertHelpChecklistProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] max-w-lg overflow-y-auto"
        data-testid="convert-help-checklist"
        aria-describedby="convert-help-checklist-desc"
      >
        <DialogHeader>
          <DialogTitle>{OPERATOR_HELP_DIALOG_TITLE}</DialogTitle>
          <DialogDescription id="convert-help-checklist-desc">
            {OPERATOR_HELP_DIALOG_INTRO}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm text-gray-800 dark:text-gray-200">
          <div data-testid="convert-help-section-tutorial">
            <ConvertTutorialPlayer tutorial={CONVERT_TUTORIAL_FALLBACK} />
          </div>
          {OPERATOR_INSTRUCTION_SECTIONS.map((section) => (
            <section
              key={section.id}
              data-testid={`convert-help-section-${section.id}`}
              aria-labelledby={`convert-help-heading-${section.id}`}
            >
              <h3
                id={`convert-help-heading-${section.id}`}
                className="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100"
              >
                {section.title}
              </h3>
              <ul className="list-disc space-y-1.5 pl-5">
                {section.body.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          <a
            href={OPERATOR_ONE_PAGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-blue-700 underline underline-offset-2 dark:text-blue-300"
            data-testid="operator-help-link"
          >
            {OPERATOR_HELP_ONE_PAGER_LINK_LABEL}
          </a>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {OPERATOR_HELP_GOT_IT_LABEL}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
