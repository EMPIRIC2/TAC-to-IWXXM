/**
 * Report options drawer: report type, file upload, output file name,
 * Keep remarks, Multiple reports, and where drafts are kept.
 * [Corpus: ui-style §Convert §Report options] [Corpus: fr FR-085]
 */
import { useRef, useState, type DragEvent } from 'react';

import type { ConvertOptions } from '@/models/workReport';
import { REPORT_TYPES } from '@/models/workReport';
import { UPLOAD_EXTENSIONS } from '@/utils/convertUpload';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkDrawer } from '../workpages/WorkDrawer';
import { WorkTip } from '../workpages/WorkTip';

/**
 * Props for {@link ConvertOptionsDrawer}.
 * @example
 * // <ConvertOptionsDrawer {...props} />
 */
export interface ConvertOptionsDrawerProps {
  open: boolean;
  onClose: () => void;
  options: ConvertOptions;
  detected: string;
  savedName: string;
  isGuest: boolean;
  uploadError: string | null;
  onOptions: (patch: Partial<ConvertOptions>) => void;
  onUpload: (file: File) => void;
  onSignIn: () => void;
}

/**
 * Report options.
 * @example
 * // <ConvertOptionsDrawer open … />
 */
export function ConvertOptionsDrawer(props: ConvertOptionsDrawerProps) {
  const { options, onOptions } = props;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      props.onUpload(file);
    }
  };
  return (
    <WorkDrawer
      open={props.open}
      onClose={props.onClose}
      title={WORK_COPY.reportOptions}
      testId="convert-options"
    >
      <div className="flex flex-col gap-4">
        <div>
          <label className="wp-lbl" htmlFor="convert-report-type">
            {WORK_COPY.reportType}
          </label>
          <select
            id="convert-report-type"
            className="wp-in"
            value={options.product}
            onChange={(event) => onOptions({ product: event.target.value })}
            data-testid="product-type-select"
          >
            <option value="auto">
              {WORK_COPY.autoDetect} (now: {props.detected})
            </option>
            {REPORT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="wp-lbl">{WORK_COPY.uploadFile}</span>
          <div
            className="wp-drop"
            data-over={over}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={drop}
            data-testid="convert-drop-zone"
          >
            {WORK_COPY.dropHere}
            <button
              type="button"
              className="wp-btn"
              onClick={() => input.current?.click()}
            >
              {WORK_COPY.chooseFile}
            </button>
            <input
              ref={input}
              type="file"
              className="hidden"
              accept={UPLOAD_EXTENSIONS.join(',')}
              aria-label={WORK_COPY.uploadFile}
              data-testid="convert-file-input"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) {
                  props.onUpload(file);
                }
              }}
            />
          </div>
          {props.uploadError ? (
            <p
              role="alert"
              className="wp-inline-error mt-2"
              data-testid="convert-upload-error"
            >
              {props.uploadError}
            </p>
          ) : null}
        </div>
        <div>
          <label className="wp-lbl" htmlFor="convert-filename">
            {WORK_COPY.outputFilename}
          </label>
          <input
            id="convert-filename"
            className="wp-in wp-mono"
            placeholder={props.savedName}
            value={options.outputName}
            maxLength={120}
            onChange={(event) => onOptions({ outputName: event.target.value })}
            data-testid="output-filename-input"
          />
          <span className="wp-small mt-1 block">
            {WORK_COPY.savesAs} {options.outputName.trim() || props.savedName}.xml
          </span>
        </div>
        <label className="wp-check">
          <input
            type="checkbox"
            checked={options.keepRemarks}
            onChange={(event) => onOptions({ keepRemarks: event.target.checked })}
            data-testid="keep-remarks-toggle"
          />
          <WorkTip term={WORK_COPY.keepRemarks} tip={WORK_COPY.remarksTip} />
        </label>
        <label className="wp-check">
          <input
            type="checkbox"
            checked={options.multiple}
            onChange={(event) => onOptions({ multiple: event.target.checked })}
            data-testid="multiple-reports-toggle"
          />
          {WORK_COPY.multipleReports}
        </label>
        <div className="wp-box">
          {props.isGuest ? WORK_COPY.draftsLocal : WORK_COPY.draftsAccount}
          {props.isGuest ? (
            <button
              type="button"
              className="wp-btn"
              onClick={props.onSignIn}
              data-testid="convert-sign-in"
            >
              {WORK_COPY.signInToSave}
            </button>
          ) : null}
        </div>
        <button
          type="button"
          className="wp-btn wp-btn--primary self-start"
          onClick={props.onClose}
          data-testid="convert-options-done"
        >
          {WORK_COPY.done}
        </button>
      </div>
    </WorkDrawer>
  );
}
