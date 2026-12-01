/**
 * First-run Convert step prompts (coach marks).
 *
 * [Corpus: product §F7] [Corpus: ui-style]
 */

import { Button } from './ui/button';
import type { ConvertTutorialConfig } from '@/utils/convertTutorial';

/**
 * Props for Convert step prompts.
 * @example
 * const _ = true;
 */
export interface ConvertStepPromptsProps {
  tutorial: ConvertTutorialConfig;
  open: boolean;
  onDismiss: () => void;
  onOpenHelp: () => void;
}

/**
 * Compact checklist of Convert steps for first-time operators.
 *
 * @param props - Visibility and dismiss handlers
 * @example
 * const _ = true;
 */
export function ConvertStepPrompts({
  tutorial,
  open,
  onDismiss,
  onOpenHelp,
}: ConvertStepPromptsProps) {
  if (!open) {
    return null;
  }
  return (
    <aside
      className="mb-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-950 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-50"
      data-testid="convert-step-prompts"
      aria-label="Convert step tips"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Convert steps</p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-8"
            data-testid="convert-step-prompts-help"
            onClick={onOpenHelp}
          >
            Open Help
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-8"
            data-testid="convert-step-prompts-dismiss"
            onClick={onDismiss}
          >
            Dismiss tips
          </Button>
        </div>
      </div>
      <ol className="list-decimal space-y-1.5 pl-5">
        {tutorial.steps.map((step) => (
          <li key={step.id} data-testid={`convert-step-${step.id}`}>
            <span className="font-medium">{step.title}. </span>
            {step.body}
          </li>
        ))}
      </ol>
    </aside>
  );
}
