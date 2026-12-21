/**
 * Download one IWXXM file, all files as a ZIP, or copy the IWXXM text.
 * [Corpus: fr FR-085] [Corpus: ui-style §Convert §Files]
 */
import JSZip from 'jszip';

import type { WorkReport } from '@/models/workReport';
import { downloadBlob } from './api';
import { sanitizeOutputFilename, uniquifyZipMemberNames } from './outputFilename';

/**
 * File name of a report's IWXXM file.
 * @example
 * // xmlFileName({ outputName: 'METARTTP' }); // 'METARTTP.xml'
 */
export function xmlFileName(report: Pick<WorkReport, 'outputName'>): string {
  return `${sanitizeOutputFilename(report.outputName)}.xml`;
}

/**
 * Save a report's IWXXM file.
 * @example
 * // downloadReportXml(report);
 */
export function downloadReportXml(report: WorkReport): void {
  if (report.xml) {
    downloadBlob(
      new Blob([report.xml], { type: 'application/xml' }),
      xmlFileName(report),
    );
  }
}

/**
 * Save every IWXXM file of the session in one ZIP.
 * @param reports - Session reports
 * @param now - Time for the archive name
 * @example
 * // await downloadReportsZip(reports);
 */
export async function downloadReportsZip(
  reports: WorkReport[],
  now: Date = new Date(),
): Promise<void> {
  const withXml = reports.filter((report) => report.xml);
  if (withXml.length === 0) {
    return;
  }
  const zip = new JSZip();
  const names = uniquifyZipMemberNames(withXml.map(xmlFileName));
  withXml.forEach((report, index) =>
    zip.file(names[index] as string, report.xml as string),
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, '');
  downloadBlob(blob, `iwxxm_${stamp}.zip`);
}

/**
 * Copy a report's IWXXM text to the clipboard.
 * @returns Whether the copy worked
 * @example
 * // await copyReportXml(report);
 */
export async function copyReportXml(report: WorkReport): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(report.xml ?? '');
    return true;
  } catch {
    return false;
  }
}
