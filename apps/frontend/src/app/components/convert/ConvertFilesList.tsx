/**
 * Files of this session: each report and its IWXXM file, Download, Remove,
 * and Download all as ZIP.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085]
 */
import type { WorkReport } from '@/models/workReport';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { sourceLabel } from './convertResultModel';

/**
 * File actions the parent handles.
 * @example
 * // <ConvertFilesList files={files} {...actions} />
 */
export interface FilesActions {
  onDownload: (report: WorkReport) => void;
  onRemove: (id: string) => void;
  onZip: () => void;
}

/**
 * Files list.
 * @example
 * // <ConvertFilesList files={[]} onDownload={() => {}} onRemove={() => {}} onZip={() => {}} />
 */
export function ConvertFilesList({
  files,
  onDownload,
  onRemove,
  onZip,
}: FilesActions & { files: WorkReport[] }) {
  const withXml = files.filter((file) => file.xml);
  return (
    <>
      <ul
        className="wp-list"
        style={{ marginBottom: 'calc(10 * var(--px))' }}
        data-testid="convert-files"
      >
        {files.map((file) => (
          <li key={file.id} className="wp-li" data-testid="convert-file-row">
            <span
              className="wp-mono grow"
              style={{ fontSize: 'calc(13 * var(--px))', overflowWrap: 'anywhere' }}
            >
              {sourceLabel(file)} →{' '}
              {file.xml ? `${file.outputName}.xml` : WORK_COPY.statusFailed}
            </span>
            <button
              type="button"
              className="wp-btn"
              onClick={() => onDownload(file)}
              disabled={!file.xml}
              aria-label={`${WORK_COPY.download} ${file.outputName}.xml`}
            >
              {WORK_COPY.download}
            </button>
            <button
              type="button"
              className="wp-btn wp-btn--ghost"
              onClick={() => onRemove(file.id)}
              aria-label={`${WORK_COPY.remove} ${sourceLabel(file)}`}
            >
              {WORK_COPY.remove}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="wp-btn"
        onClick={onZip}
        disabled={withXml.length === 0}
        data-testid="download-zip-button"
      >
        {WORK_COPY.downloadZip}
      </button>
    </>
  );
}
