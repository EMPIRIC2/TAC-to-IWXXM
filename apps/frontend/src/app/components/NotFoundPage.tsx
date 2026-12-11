/**
 * Page shown when the URL does not match a page. The server sends HTTP 404.
 * [Corpus: system-spec §Page URLs]
 */

import { NOT_FOUND_ROUTE } from '@/utils/appRoutes';

interface NotFoundPageProps {
  /** Open the Convert page. */
  onOpenConvert: () => void;
}

/**
 * Tell the operator that the address is wrong and give a way back to Convert.
 *
 * @param props.onOpenConvert - Open the Convert page
 * @example
 * const _ = true;
 */
export function NotFoundPage({ onOpenConvert }: NotFoundPageProps) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12" data-testid="not-found-page">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
        {NOT_FOUND_ROUTE.heading}
      </h1>
      <p className="mt-3 text-gray-700 dark:text-gray-200">
        {NOT_FOUND_ROUTE.description}
      </p>
      <a
        className="mt-6 inline-block underline underline-offset-2"
        data-testid="not-found-open-convert"
        href="/"
        onClick={(event) => {
          event.preventDefault();
          onOpenConvert();
        }}
      >
        Go to Convert
      </a>
    </main>
  );
}
