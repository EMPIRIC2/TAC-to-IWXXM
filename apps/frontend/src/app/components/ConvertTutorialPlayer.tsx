/**
 * Version-pinned Convert tutorial video player.
 *
 * [Corpus: product §F7] [Corpus: ui-style]
 */

import type { ConvertTutorialConfig } from '@/utils/convertTutorial';

/**
 * Props for the tutorial player.
 * @example
 * const _ = true;
 */
export interface ConvertTutorialPlayerProps {
  tutorial: ConvertTutorialConfig;
}

/**
 * Embed the pinned Convert tutorial video when the file is present.
 *
 * @param props.tutorial - Pinned tutorial config
 * @example
 * const _ = true;
 */
export function ConvertTutorialPlayer({ tutorial }: ConvertTutorialPlayerProps) {
  return (
    <section
      className="space-y-2"
      data-testid="convert-tutorial-player"
      aria-label={tutorial.title}
    >
      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
        {tutorial.title}
      </h3>
      <p className="text-xs text-gray-600 dark:text-gray-300">
        Pinned to app version {tutorial.uiVersion}.
      </p>
      {tutorial.videoSrc ? (
        <video
          className="w-full rounded border border-gray-200 dark:border-gray-700"
          controls
          preload="metadata"
          poster={tutorial.posterSrc ?? undefined}
          data-testid="convert-tutorial-video"
        >
          <source src={tutorial.videoSrc} type="video/mp4" />
          Tutorial video is not available in this browser.
        </video>
      ) : (
        <p
          className="text-sm text-gray-700 dark:text-gray-200"
          data-testid="convert-tutorial-video-missing"
        >
          Video file not configured for this version. Use the written steps below.
        </p>
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Recording aids:{' '}
        <a
          className="underline"
          href={tutorial.audioScriptPath}
          target="_blank"
          rel="noopener noreferrer"
        >
          audio script
        </a>
        {' · '}
        <a
          className="underline"
          href={tutorial.shotListPath}
          target="_blank"
          rel="noopener noreferrer"
        >
          shot list
        </a>
      </p>
    </section>
  );
}
