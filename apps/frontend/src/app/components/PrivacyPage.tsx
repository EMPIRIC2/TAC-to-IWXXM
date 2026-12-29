/**
 * Privacy page: plain text on what the app stores in the browser, in the
 * account, and on the server. [Corpus: fr FR-049 FR-102]
 * [Corpus: ui-style §Privacy]
 */

import type { AppView } from '@/utils/appRoutes';
import { PRIVACY_COPY, PRIVACY_SECTIONS } from '@/utils/privacyPageCopy';
import { PageHead } from './page/PageParts';
import { ShellLink } from './ShellLink';

/**
 * Props for {@link PrivacyPage}.
 * @example
 * const _ = true;
 */
export interface PrivacyPageProps {
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Privacy page.
 *
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  return (
    <main
      className="pg"
      data-testid="privacy-page"
      aria-labelledby="privacy-page-title"
    >
      <PageHead
        titleId="privacy-page-title"
        title={PRIVACY_COPY.title}
        sub={PRIVACY_COPY.sub}
        crumb={
          <>
            <ShellLink view="profile" onNavigate={onNavigate}>
              {PRIVACY_COPY.crumbProfile}
            </ShellLink>{' '}
            <span className="pg-crumb-sep" aria-hidden="true">
              /
            </span>{' '}
            <span className="pg-crumb-here">{PRIVACY_COPY.title}</span>
          </>
        }
      />
      <div className="pg-stack">
        {PRIVACY_SECTIONS.map((section) => (
          <section
            key={section.id}
            className="pg-panel pg-edge"
            aria-labelledby={`privacy-${section.id}`}
          >
            <div className="pg-cat">
              <h2 id={`privacy-${section.id}`} className="pg-h2-cat">
                {section.title}
              </h2>
            </div>
            <dl className="pg-dl2">
              {section.rows.map((row) => (
                <div key={row.term} style={{ display: 'contents' }}>
                  <dt>{row.term}</dt>
                  <dd>{row.detail}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="pg-m0">
          <ShellLink
            view="profile"
            onNavigate={onNavigate}
            data-testid="privacy-manage"
          >
            {PRIVACY_COPY.manage}
          </ShellLink>
        </p>
      </div>
    </main>
  );
}
