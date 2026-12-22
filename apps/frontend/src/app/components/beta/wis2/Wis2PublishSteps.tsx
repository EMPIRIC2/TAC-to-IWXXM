/**
 * Step 3 (what to publish) and the optional catalogue step of the WIS2
 * setup page. Topics come from the API and use the recommended policy:
 * aviation data on WIS2 is recommended, not core. Products without a WIS2
 * aviation topic say so. Recommended is the first and default data policy.
 * [Corpus: ui-style] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import type { Wis2Format, Wis2Product, Wis2Setup } from '@/utils/wis2SetupApi';
import { WIS2_TEXT, wis2Fill } from '@/utils/wis2SetupCopy';
import { WIS2_FIELD_ID, WIS2_PRODUCTS, toggleProduct } from '@/utils/wis2SetupForm';
import { productLabel } from '@/utils/wis2SetupSteps';
import { BetaTip } from '../BetaTip';
import { Wis2FieldNotes, Wis2TextInput, type Wis2StepBodyProps } from './Wis2Fields';

const PRODUCT_TEXT: Record<Wis2Product, string> = {
  metar_speci: WIS2_TEXT.productMetarSpeci,
  taf: WIS2_TEXT.productTaf,
  sigmet: WIS2_TEXT.productSigmet,
};

const FORMATS: readonly { value: Wis2Format; label: string }[] = [
  { value: 'iwxxm_tac', label: WIS2_TEXT.formatIwxxmTac },
  { value: 'iwxxm', label: WIS2_TEXT.formatIwxxm },
  { value: 'tac', label: WIS2_TEXT.formatTac },
];

const BOX = {
  margin: 0,
  padding: 'calc(10 * var(--px)) calc(12 * var(--px))',
  background: 'var(--muted)',
  border: '1px solid var(--rule)',
  fontSize: 'var(--text-nav)',
  lineHeight: 1.8,
  overflowWrap: 'anywhere' as const,
  listStyle: 'none',
};

/**
 * Props for {@link Wis2PublishBody}.
 * @example
 * const _ = true;
 */
export interface Wis2PublishBodyProps extends Wis2StepBodyProps {
  /** Saved setup, for the topics. */
  setup: Wis2Setup;
}

/**
 * Topic list, the hint, and a line per product with no topic.
 *
 * @param props.setup - Saved setup
 * @example
 * const _ = true;
 */
export function Wis2Topics({ setup }: { setup: Wis2Setup }) {
  return (
    <div>
      <span className="bp-lbl">
        <BetaTip tip={WIS2_TEXT.topicsTip}>{WIS2_TEXT.topics}</BetaTip>
        {WIS2_TEXT.topicsLabel}
      </span>
      {setup.topics.length > 0 ? (
        <ul className="bp-mono" style={BOX} data-testid="wis2-topics">
          {setup.topics.map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ul>
      ) : (
        <p
          className="bp-fg-secondary"
          style={{ margin: 0 }}
          data-testid="wis2-topics-empty"
        >
          {WIS2_TEXT.topicsEmpty}
        </p>
      )}
      {/* One text node, so no reader joins the parts with an extra space. */}
      <span className="bp-hint" data-testid="wis2-topics-hint">
        {`${WIS2_TEXT.topicsHint} ${WIS2_TEXT.topicsConfirm}`}
      </span>
      {setup.topics_missing.map((missing) => (
        <span
          key={missing.product}
          className="bp-hint bp-fg-warn"
          data-testid={`wis2-topic-missing-${missing.product.replace(/_/g, '-')}`}
        >
          <span aria-hidden="true">▲ </span>
          {wis2Fill(WIS2_TEXT.topicMissing, { product: productLabel(missing.product) })}
        </span>
      ))}
    </div>
  );
}

/**
 * Step 3 body: reports, format, stations and topics.
 *
 * @param props - Draft, errors, handlers and the saved setup
 * @example
 * const _ = true;
 */
export function Wis2PublishBody({ setup, ...props }: Wis2PublishBodyProps) {
  const { draft, onChange } = props;
  return (
    <>
      <fieldset
        className="bp-fieldset"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0 calc(24 * var(--px))' }}
      >
        <legend className="bp-lbl">{WIS2_TEXT.reports}</legend>
        {WIS2_PRODUCTS.map((product) => (
          <label key={product} className="bp-check">
            <input
              className="bp-ck"
              type="checkbox"
              checked={draft.products.includes(product)}
              data-testid={`wis2-product-${product.replace(/_/g, '-')}`}
              onChange={(event) =>
                onChange({
                  products: toggleProduct(
                    draft.products,
                    product,
                    event.target.checked,
                  ),
                })
              }
            />
            {PRODUCT_TEXT[product]}
          </label>
        ))}
      </fieldset>
      <div className="bp-grid bp-grid--220">
        <div>
          <label className="bp-lbl" htmlFor="wis2-format">
            {WIS2_TEXT.format}
          </label>
          <select
            id="wis2-format"
            className="bp-in"
            value={draft.format}
            data-testid="wis2-format"
            onChange={(event) => onChange({ format: event.target.value as Wis2Format })}
          >
            {FORMATS.map((format) => (
              <option key={format.value} value={format.value}>
                {format.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="wis2-stations">
            {WIS2_TEXT.stations}
          </label>
          <select
            id="wis2-stations"
            className="bp-in"
            value={draft.stationsMode}
            data-testid="wis2-stations"
            onChange={(event) =>
              onChange({ stationsMode: event.target.value as 'all' | 'choose' })
            }
          >
            <option value="all">{WIS2_TEXT.stationsAll}</option>
            <option value="choose">{WIS2_TEXT.stationsChoose}</option>
          </select>
        </div>
      </div>
      {draft.stationsMode === 'choose' ? <Wis2StationList {...props} /> : null}
      <Wis2Topics setup={setup} />
    </>
  );
}

/**
 * ICAO list input shown when the operator chooses stations.
 *
 * @param props - Draft, errors and handlers
 * @example
 * const _ = true;
 */
export function Wis2StationList({
  draft,
  errors,
  onChange,
  onBlur,
}: Wis2StepBodyProps) {
  const id = WIS2_FIELD_ID.stationList;
  const error = errors.stationList;
  return (
    <div>
      <label className="bp-lbl" htmlFor={id}>
        {WIS2_TEXT.stationList}
      </label>
      <input
        id={id}
        className="bp-in bp-mono"
        type="text"
        value={draft.stationList}
        autoCapitalize="characters"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-hint ${id}-err` : `${id}-hint`}
        data-testid={id}
        onChange={(event) => onChange({ stationList: event.target.value })}
        onBlur={() => onBlur('stationList')}
      />
      <Wis2FieldNotes id={id} hint={WIS2_TEXT.stationListHint} error={error} />
    </div>
  );
}

/**
 * Optional step body: catalogue title, data policy and description.
 *
 * @param props - Draft, errors and handlers
 * @example
 * const _ = true;
 */
export function Wis2CatalogueBody(props: Wis2StepBodyProps) {
  const { draft, onChange } = props;
  return (
    <>
      <p className="bp-fg-secondary" style={{ margin: 0 }}>
        {WIS2_TEXT.catalogueIntro}
      </p>
      <div className="bp-grid bp-grid--220">
        <Wis2TextInput
          {...props}
          field="catalogueTitle"
          label={WIS2_TEXT.catalogueTitle}
        />
        <div>
          <label className="bp-lbl" htmlFor="wis2-data-policy">
            {WIS2_TEXT.dataPolicy}
          </label>
          <select
            id="wis2-data-policy"
            className="bp-in"
            value={draft.dataPolicy}
            data-testid="wis2-data-policy"
            aria-describedby={
              draft.dataPolicy === 'core' ? 'wis2-core-warning' : undefined
            }
            onChange={(event) =>
              onChange({ dataPolicy: event.target.value as 'recommended' | 'core' })
            }
          >
            <option value="recommended">{WIS2_TEXT.policyRecommended}</option>
            <option value="core">{WIS2_TEXT.policyCore}</option>
          </select>
          {draft.dataPolicy === 'core' ? (
            <span
              className="bp-err bp-fg-warn"
              id="wis2-core-warning"
              role="alert"
              data-testid="wis2-core-warning"
            >
              <span aria-hidden="true">▲ </span>
              {WIS2_TEXT.coreWarning}
            </span>
          ) : null}
        </div>
      </div>
      <Wis2TextInput
        {...props}
        field="catalogueDescription"
        multiline
        label={WIS2_TEXT.description}
      />
      <p className="bp-small" style={{ margin: 0 }}>
        {WIS2_TEXT.catalogueConfirm}
      </p>
    </>
  );
}
