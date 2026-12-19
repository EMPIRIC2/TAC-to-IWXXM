/**
 * Channel parts of step 3: the WIS2 panel (CMO central node, topic,
 * station, link after publishing) and the EDIS panel (recipient, subject,
 * bulletin text). WIS2 is a supplementary channel: aviation data goes on
 * recommended topics, and AMHS stays the official IWXXM route. EDIS takes
 * TAC only.
 * [Corpus: ui-style] [Corpus: dissemination-posture §Key Findings 5, §3]
 */

import { useState } from 'react';

import type { AppView } from '@/utils/appRoutes';
import type { Contact } from '@/utils/disseminationApi';
import { topicLabel } from '@/utils/disseminationHeading';
import { DC, DT } from '@/utils/disseminationPageCopy';
import { icaoSubregionName } from '@/utils/liveMapIcaoRegions';
import { ShellLink } from '../../ShellLink';
import { Button } from '../../ui/button';
import { BetaTag } from '../BetaPrimitives';
import { BetaTip } from '../BetaTip';
import { MessageLine } from './DissemParts';

/** Select value that opens the new-contact form. */
const NEW_CONTACT = '__new__';

/**
 * Props for {@link Wis2Panel}.
 * @example
 * const _ = true;
 */
export interface Wis2PanelProps {
  /** Full topic, or null when WIS2 setup has no centre-id. */
  topic: string | null;
  /** Full topics from WIS2 setup. */
  topics: string[];
  /** Pick a topic. */
  onTopic: (topic: string) => void;
  /** Station, or null. */
  station: string | null;
  /** Link after publishing. */
  link: string;
  /** Whether sending is connected. */
  connected: boolean;
  /** Official route note. */
  routeNote: string;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Station and its country, as the read-only box shows it.
 *
 * @param station - Station, or null
 * @returns Text
 * @example
 * const _ = true;
 */
function stationText(station: string | null): string {
  if (!station) {
    return '';
  }
  return station.startsWith('K')
    ? station
    : `${station} · ${icaoSubregionName(station, 0, 0)}`;
}

/**
 * Props for {@link TopicField}.
 * @example
 * const _ = true;
 */
interface TopicFieldProps {
  /** Full topic, or null. */
  topic: string | null;
  /** Full topics from WIS2 setup. */
  topics: string[];
  /** Pick a topic. */
  onTopic: (topic: string) => void;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Topic select with the full topics as values and short labels; without a
 * centre-id, a line that sends the operator to WIS2 setup.
 *
 * @param props - See {@link TopicFieldProps}
 * @example
 * const _ = true;
 */
function TopicField({ topic, topics, onTopic, onNavigate }: TopicFieldProps) {
  if (topic === null) {
    return (
      <>
        <span className="bp-lbl">
          <BetaTip tip={DT.topic}>{DC.topic}</BetaTip>
        </span>
        <p className="bp-small" style={{ margin: 0 }} data-testid="dissem-topic-hint">
          {DC.topicNeedsCentre}{' '}
          <ShellLink
            view="wis2"
            onNavigate={onNavigate}
            data-testid="dissem-topic-wis2-setup"
          >
            {DC.wis2Setup}
          </ShellLink>
        </p>
      </>
    );
  }
  return (
    <>
      <label className="bp-lbl" htmlFor="dissem-topic">
        <BetaTip tip={DT.topic}>{DC.topic}</BetaTip>
      </label>
      <select
        id="dissem-topic"
        className="bp-in bp-mono"
        style={{ fontSize: 'var(--text-nav)' }}
        value={topic}
        title={topic}
        onChange={(e) => onTopic(e.target.value)}
        data-testid="dissem-topic"
      >
        {topics.map((item) => (
          <option key={item} value={item}>
            {topicLabel(item)}
          </option>
        ))}
      </select>
    </>
  );
}

/**
 * WIS2 channel panel.
 *
 * @param props - See {@link Wis2PanelProps}
 * @example
 * const _ = true;
 */
export function Wis2Panel(props: Wis2PanelProps) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(props.link).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <>
      <div
        className="bp-bar"
        style={{
          gap: 'calc(8 * var(--px)) calc(16 * var(--px))',
          padding: 'calc(12 * var(--px)) calc(14 * var(--px))',
          background: 'var(--info-surface)',
          border: '1px solid var(--info-border)',
          color: 'var(--info-text)',
        }}
        data-testid="dissem-wis2-node"
      >
        <div style={{ flex: '1 1 calc(240 * var(--px))' }}>
          <span style={{ display: 'block', fontWeight: 600 }}>
            {DC.cmoCentral}
            <BetaTip tip={DT.wis2}>{DC.wis2Name}</BetaTip>
            {DC.node}
          </span>
          <span className="bp-mono bp-small" style={{ color: 'inherit' }}>
            <BetaTip tip={DT.centreId}>{DC.centreId}</BetaTip>
            {DC.centreIdValue}
          </span>
        </div>
        {props.connected ? null : (
          <BetaTag tone="todo" testId="dissem-wis2-not-connected">
            {DC.notConnected}
          </BetaTag>
        )}
        <Button variant="outline" asChild>
          <ShellLink
            view="wis2"
            onNavigate={props.onNavigate}
            data-testid="dissem-wis2-setup"
          >
            {DC.wis2Setup}
          </ShellLink>
        </Button>
      </div>
      <div className="bp-grid bp-grid--260">
        <div>
          <TopicField
            topic={props.topic}
            topics={props.topics}
            onTopic={props.onTopic}
            onNavigate={props.onNavigate}
          />
        </div>
        <div>
          <span className="bp-lbl">{DC.station}</span>
          <div
            className="bp-in bp-mono"
            style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--muted)',
              borderColor: 'var(--border)',
              fontSize: 'var(--text-nav)',
            }}
            data-testid="dissem-wis2-station"
          >
            {stationText(props.station)}
          </div>
        </div>
      </div>
      <div
        className="bp-bar"
        style={{
          gap: 'calc(10 * var(--px))',
          padding: 'calc(10 * var(--px)) calc(12 * var(--px))',
          background: 'var(--background)',
          border: '1px solid var(--rule)',
        }}
      >
        <span className="bp-small bp-fg-secondary">{DC.linkAfter}</span>
        <span
          className="bp-mono bp-small"
          style={{
            flex: '1 1 calc(300 * var(--px))',
            overflowWrap: 'anywhere',
            color: 'var(--foreground)',
          }}
          data-testid="dissem-wis2-link"
        >
          {props.link}
        </span>
        <Button variant="ghost" onClick={copy} data-testid="dissem-copy-link">
          {DC.copyLink}
        </Button>
        {copied ? (
          <MessageLine kind="status" testId="dissem-link-copied">
            {DC.linkCopied}
          </MessageLine>
        ) : null}
      </div>
      <p className="bp-small" style={{ margin: 0 }} data-testid="dissem-route-note">
        {props.routeNote}
      </p>
    </>
  );
}

/**
 * Props for {@link EdisPanel}.
 * @example
 * const _ = true;
 */
export interface EdisPanelProps {
  /** EDIS contacts. */
  contacts: Contact[];
  /** Chosen contact. */
  contactId: string | null;
  /** Choose a contact. */
  onContact: (id: string | null) => void;
  /** Open the new-contact form. */
  onNewContact: () => void;
  /** Subject. */
  subject: string;
  /** Change the subject. */
  onSubject: (subject: string) => void;
  /** Bulletin text. */
  text: string;
  /** Whether the format is not TAC. */
  blocked: boolean;
}

/**
 * EDIS channel panel.
 *
 * @param props - See {@link EdisPanelProps}
 * @example
 * const _ = true;
 */
export function EdisPanel(props: EdisPanelProps) {
  const chosen = props.contacts.some((contact) => contact.id === props.contactId);
  const onTo = (value: string) => {
    if (value === NEW_CONTACT) {
      props.onNewContact();
      return;
    }
    props.onContact(value);
  };
  return (
    <>
      <div className="bp-grid bp-grid--260">
        <div>
          <label className="bp-lbl" htmlFor="dissem-to">
            {DC.to}
          </label>
          <select
            id="dissem-to"
            className="bp-in"
            value={chosen ? (props.contactId as string) : ''}
            onChange={(e) => onTo(e.target.value)}
            data-testid="dissem-to"
          >
            {chosen ? null : <option value="">{DC.noRecipient}</option>}
            {props.contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name}
              </option>
            ))}
            <option value={NEW_CONTACT}>{DC.newContact}</option>
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="dissem-subject">
            {DC.subject}
          </label>
          <input
            id="dissem-subject"
            className="bp-in"
            value={props.subject}
            placeholder={DC.subjectPlaceholder}
            maxLength={200}
            onChange={(e) => props.onSubject(e.target.value)}
            data-testid="dissem-subject"
          />
        </div>
      </div>
      {props.blocked ? (
        <MessageLine kind="error" testId="dissem-edis-blocked">
          {DC.edisTacOnly}
        </MessageLine>
      ) : null}
      <pre className="bp-code" data-testid="dissem-edis-text">
        {props.text}
      </pre>
      <p className="bp-small" style={{ margin: 0 }}>
        {DC.edisNoteBefore}
        <BetaTip tip={DT.edis}>{DC.edisName}</BetaTip>
        {DC.edisNoteAfter}
      </p>
    </>
  );
}
