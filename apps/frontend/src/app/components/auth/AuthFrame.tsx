/**
 * Frame shared by Sign in, Create account, Reset password and Verify email:
 * page heading, the form in a panel with a primary left edge, and side
 * panels on the right. [Corpus: ui-style §Sign in] [Corpus: fr FR-098]
 */

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

import { PageHead } from '../page/PageParts';

/**
 * Props for {@link AuthFrame}.
 * @example
 * const _ = true;
 */
export interface AuthFrameProps {
  /** Page heading. */
  title: string;
  /** Line below the heading. */
  sub: ReactNode;
  /** Test id on the page. */
  testId: string;
  /** Accessible name of the form panel. */
  formLabel: string;
  /** Form panel contents. */
  children: ReactNode;
  /** Side panels. */
  aside?: ReactNode;
}

/**
 * Auth page frame.
 *
 * @param props - See {@link AuthFrameProps}
 * @example
 * const _ = true;
 */
export function AuthFrame(props: AuthFrameProps) {
  const titleId = `${props.testId}-title`;
  return (
    <main className="pg" data-testid={props.testId} aria-labelledby={titleId}>
      <PageHead titleId={titleId} title={props.title} sub={props.sub} />
      <div className="pg-cols">
        <section
          aria-label={props.formLabel}
          className="pg-panel pg-edge pg-edge--primary pg-maincol pg-auth"
        >
          {props.children}
        </section>
        {props.aside ? <aside className="pg-side">{props.aside}</aside> : null}
      </div>
    </main>
  );
}

/**
 * Props for {@link AuthField}.
 * @example
 * const _ = true;
 */
export interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  /** Error under the field. */
  error?: string;
}

/**
 * Labelled 44px input with its error line.
 * @example
 * const _ = true;
 */
export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(
  function AuthField({ id, label, error, ...input }, ref) {
    return (
      <div>
        <label className="pg-lbl" htmlFor={id}>
          {label}
        </label>
        <input
          ref={ref}
          id={id}
          className="pg-in"
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? `${id}-error` : undefined}
          {...input}
        />
        {error ? (
          <p
            id={`${id}-error`}
            className="pg-status pg-field-error"
            data-tone="error"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);

/**
 * "What an account adds" side panel.
 * @example
 * const _ = true;
 */
export function AccountAddsPanel() {
  const items = [
    'History and drafts sync across your devices',
    'Station defaults and the address book are kept for you',
    'Sending from Dissemination, with your name in the sent log. Sending is not available without an account',
  ];
  return (
    <section
      className="pg-panel pg-edge pg-edge--success pg-card--16"
      data-testid="auth-account-adds"
    >
      <h2
        className="pg-h2"
        style={{ margin: '0 0 calc(8 * var(--px))', fontWeight: 600 }}
      >
        What an account adds
      </h2>
      <ul className="pg-list-plain">
        {items.map((item) => (
          <li key={item}>
            <span aria-hidden="true" className="pg-ok">
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * "Without an account" side panel.
 *
 * @param props.privacyLink - Link to the Privacy page
 * @example
 * const _ = true;
 */
export function WithoutAccountPanel({ privacyLink }: { privacyLink: ReactNode }) {
  return (
    <section className="pg-panel pg-edge pg-card--16">
      <h2
        className="pg-h2"
        style={{ margin: '0 0 calc(8 * var(--px))', fontWeight: 600 }}
      >
        Without an account
      </h2>
      <ul className="pg-list-bullets">
        <li>Convert, validate and download</li>
        <li>History stays in this browser only</li>
        <li>Rule catalogs, Code names and Help</li>
      </ul>
      <p className="pg-hint" style={{ marginTop: 'calc(10 * var(--px))' }}>
        We store your email and the reports you save. {privacyLink}
      </p>
    </section>
  );
}
