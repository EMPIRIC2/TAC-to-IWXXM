/**
 * Step 3 "Send via": channel cards (WIS2 or EDIS), the channel panel and
 * the footer. Sending is not connected: the send button stays disabled and
 * the operator can save a draft. EDIS with IWXXM is blocked.
 * [Corpus: ui-style] [Corpus: dissemination-posture] [Corpus: fr FR-090..FR-097]
 */

import type { KeyboardEvent } from 'react';

import type { DissemChannel, SentLogEntry } from '@/utils/disseminationApi';
import type { SendState } from '@/utils/disseminationHeading';
import { DC } from '@/utils/disseminationPageCopy';
import { stepLine, stepMeta } from '@/utils/disseminationSteps';
import { Button } from '../../ui/button';
import { BetaAccordion } from '../BetaPrimitives';
import {
  EdisPanel,
  Wis2Panel,
  type EdisPanelProps,
  type Wis2PanelProps,
} from './DissemChannelPanels';
import { MessageLine, StepTag } from './DissemParts';
import { SentBanner } from './DissemSentLog';

const CHANNELS: readonly {
  id: DissemChannel;
  name: string;
  abbr: string;
  sub: string;
}[] = [
  { id: 'wis2', name: DC.wis2Name, abbr: 'W2', sub: DC.wis2Sub },
  { id: 'edis', name: DC.edisName, abbr: '@', sub: DC.edisSub },
];

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/**
 * Props for {@link DissemStepSend}.
 * @example
 * const _ = true;
 */
export interface DissemStepSendProps {
  /** Open step. */
  step: number;
  /** Summary line. */
  summary: string;
  /** Channel. */
  channel: DissemChannel;
  /** Send state. */
  send: SendState;
  /** Whether EDIS cannot take the format. */
  blocked: boolean;
  /** Whether a draft save runs. */
  saving: boolean;
  /** Draft save result. */
  draftMessage: { kind: 'error' | 'status'; text: string } | null;
  /** Latest send, for the sent banner. */
  latest: SentLogEntry | null;
  /** WIS2 panel. */
  wis2: Wis2PanelProps;
  /** EDIS panel. */
  edis: EdisPanelProps;
  /** Open this step. */
  onOpen: () => void;
  /** Pick a channel. */
  onChannel: (channel: DissemChannel) => void;
  /** Save a draft. */
  onSaveDraft: () => void;
  /** Open the confirm dialog. */
  onAskSend: () => void;
  /** Start another bulletin. */
  onAnother: () => void;
  /** Start a correction. */
  onCorrection: () => void;
}

/**
 * Props for {@link ChannelCards}.
 * @example
 * const _ = true;
 */
interface ChannelCardsProps {
  /** Channel. */
  channel: DissemChannel;
  /** Pick a channel. */
  onChannel: (channel: DissemChannel) => void;
}

/**
 * Two radio cards; arrow keys move between them.
 *
 * @param props.channel - Channel
 * @param props.onChannel - Pick a channel
 * @example
 * const _ = true;
 */
function ChannelCards({ channel, onChannel }: ChannelCardsProps) {
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!ARROWS.has(event.key)) {
      return;
    }
    event.preventDefault();
    const next = channel === 'wis2' ? 'edis' : 'wis2';
    onChannel(next);
    document.getElementById(`dissem-channel-${next}`)?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={DC.channel}
      className="bp-grid bp-grid--240"
      onKeyDown={onKey}
    >
      {CHANNELS.map((card) => {
        const on = card.id === channel;
        return (
          <button
            key={card.id}
            id={`dissem-channel-${card.id}`}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChannel(card.id)}
            className="bp-check"
            style={{
              gap: 'calc(12 * var(--px))',
              minHeight: 'calc(64 * var(--px))',
              padding: 'calc(10 * var(--px)) calc(14 * var(--px))',
              border: on ? '2px solid var(--primary)' : '1px solid var(--border)',
              background: on ? 'var(--info-surface)' : 'var(--card)',
              color: 'var(--foreground)',
              font: 'inherit',
              textAlign: 'left',
              cursor: 'pointer',
            }}
            data-testid={`dissem-channel-${card.id}`}
          >
            <span
              aria-hidden="true"
              className="bp-mono"
              style={{
                display: 'inline-flex',
                flexShrink: 0,
                alignItems: 'center',
                justifyContent: 'center',
                width: 'calc(40 * var(--px))',
                height: 'calc(40 * var(--px))',
                background: 'var(--selected)',
                color: 'var(--on-solid)',
                fontWeight: 600,
                fontSize: 'var(--text-nav)',
              }}
            >
              {card.abbr}
            </span>
            <span>
              <span style={{ display: 'block', fontSize: '1.143rem', fontWeight: 500 }}>
                {card.name}
              </span>
              <span className="bp-small">{card.sub}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Button props for a control that may be off: an off control stays
 * focusable, says so with `aria-disabled`, and ignores clicks.
 *
 * @param off - Whether the control is off
 * @param onClick - Click handler when on
 * @returns Button props
 * @example
 * const _ = true;
 */
function offProps(off: boolean, onClick: () => void) {
  if (!off) {
    return { onClick };
  }
  return { 'aria-disabled': true, className: 'cursor-not-allowed opacity-50' };
}

/**
 * Footer: draft save and the send button, or the sent banner.
 *
 * @param props - See {@link DissemStepSendProps}
 * @example
 * const _ = true;
 */
function SendFooter(props: DissemStepSendProps) {
  if (props.send === 'sent' && props.latest) {
    return (
      <SentBanner
        entry={props.latest}
        onAnother={props.onAnother}
        onCorrection={props.onCorrection}
      />
    );
  }
  const live = props.send !== 'none';
  const saveOff = props.blocked || props.saving;
  const sendOff = !live || props.blocked;
  return (
    <div
      className="bp-btnrow"
      style={{ alignItems: 'center' }}
      data-testid="dissem-footer"
    >
      <span
        className={`bp-small ${live ? 'bp-fg-muted' : 'bp-fg-warn'}`}
        style={{ flex: '1 1 calc(220 * var(--px))' }}
        data-testid="dissem-footer-note"
      >
        {live ? DC.canSend : DC.notLive}
      </span>
      <Button
        variant="outline"
        {...offProps(saveOff, props.onSaveDraft)}
        data-testid="dissem-save-draft"
      >
        {props.saving ? DC.saving : DC.saveDraft}
      </Button>
      <Button {...offProps(sendOff, props.onAskSend)} data-testid="dissem-send">
        {props.channel === 'wis2' ? DC.sendWis2 : DC.sendEdis}
      </Button>
    </div>
  );
}

/**
 * Step 3 accordion.
 *
 * @param props - See {@link DissemStepSendProps}
 * @example
 * const _ = true;
 */
export function DissemStepSend(props: DissemStepSendProps) {
  const meta = stepMeta(3, props.step);
  return (
    <BetaAccordion
      id="dissem-step3"
      kicker={DC.step3}
      line={stepLine(3, props.step, props.summary)}
      tag={<StepTag n={3} meta={meta} />}
      open={meta.open}
      onToggle={props.onOpen}
      edge={meta.edge}
      testId="dissem-step3"
    >
      <div className="bp-body">
        <ChannelCards channel={props.channel} onChannel={props.onChannel} />
        {props.channel === 'wis2' ? (
          <Wis2Panel {...props.wis2} />
        ) : (
          <EdisPanel {...props.edis} />
        )}
        <SendFooter {...props} />
        {props.draftMessage ? (
          <MessageLine
            kind={props.draftMessage.kind}
            testId={`dissem-draft-${props.draftMessage.kind}`}
          >
            {props.draftMessage.text}
          </MessageLine>
        ) : null}
      </div>
    </BetaAccordion>
  );
}
