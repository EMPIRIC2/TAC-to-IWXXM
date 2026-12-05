/**
 * Non-blocking quality disclaimer visible before first convert acknowledgement.
 */
import { SITE_TERMS_BODY, SITE_TERMS_TITLE } from '@/utils/siteTermsCopy';

/**
 * SiteTermsBanner.
 * @example
 * const _ = true;
 */
export function SiteTermsBanner() {
  return (
    <div
      role="note"
      data-testid="site-terms-banner"
      className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <p className="font-medium">{SITE_TERMS_TITLE}</p>
      <p className="mt-1">{SITE_TERMS_BODY}</p>
    </div>
  );
}
