/**
 * The reports of the Convert text and the one in use: change, add, remove,
 * and open one at a field.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { useState } from 'react';

import type { EntryMode } from '@/models/workReport';
import { idsNow } from '@/utils/convertRows';
import {
  addReport,
  listReports,
  removeReport,
  replaceReport,
  type ReportSlice,
} from '@/utils/reportList';
import type { TacProduct } from '@/utils/tacProduct';
import { getWorkState, setWorkState } from '@/utils/workStore';
import { useWorkStore } from './useWorkStore';

/** Place in the text that Fix selects. */
interface TextRange {
  start: number;
  end: number;
}

/**
 * What the hook gives the page.
 * @example
 * // const { reports, index, pick } = useReportList(setText);
 */
export interface ReportList {
  reports: ReportSlice[];
  /** Report in use. */
  index: number;
  mode: EntryMode;
  /** Whether the tabs are shown. */
  hasTabs: boolean;
  /** Changes when the form must start again. */
  formKey: string;
  /** Field that the form starts at. */
  startAt: string | null;
  /** Place that the text box selects. */
  range: TextRange | null;
  change: (tac: string, type: TacProduct) => void;
  setMode: (mode: EntryMode) => void;
  pick: (index: number) => void;
  add: () => void;
  remove: () => void;
  /** Open a report in the form, at a field when there is one. */
  openAt: (index: number, field: string | null) => void;
  /** Show the text with a place selected. */
  select: (range: TextRange) => void;
}

/** Text, chosen type, and the reports they give, as they are now. */
function current() {
  const { draft, options } = getWorkState();
  return { draft, chosen: options.product };
}

/**
 * Reports of the text in the store.
 * @param setText - Writes the text and saves the draft
 * @example
 * // const list = useReportList(draft.setText);
 */
export function useReportList(setText: (text: string) => void): ReportList {
  const { draft, options, entryMode: mode, reportIndex } = useWorkStore();
  const [start, setStart] = useState<{
    count: number;
    field: string | null;
    range: TextRange | null;
  }>({ count: 0, field: null, range: null });
  const reports = listReports(draft, options.product);
  const index = mode === 'text' ? 0 : Math.min(reportIndex, reports.length - 1);

  const write = (text: string, type: string) => {
    const [first] = listReports(text, type) as [ReportSlice, ...ReportSlice[]];
    const product = first.type;
    setWorkState({ options: { ...getWorkState().options, product } });
    setText(text);
  };
  const openAt = (next: number, field: string | null) => {
    const entryMode = mode === 'guided' ? mode : 'form';
    setWorkState({ reportIndex: next, entryMode });
    setStart(({ count }) => ({ count: count + 1, field, range: null }));
  };
  return {
    reports,
    index,
    mode,
    hasTabs: mode !== 'text' && reports.length > 1,
    formKey: `${index} ${start.count}`,
    startAt: start.field,
    range: start.range,
    change: (tac, type) => {
      const now = current();
      const isWhole = mode === 'text' || reports.length === 1;
      write(isWhole ? tac : replaceReport(now.draft, now.chosen, index, tac), type);
    },
    setMode: (next) => {
      // From Text the operator comes from the whole text, so the first report opens.
      setWorkState(
        mode === 'text' ? { entryMode: next, reportIndex: 0 } : { entryMode: next },
      );
      setStart(({ count }) => ({ count, field: null, range: null }));
    },
    pick: (next) => openAt(next, null),
    add: () => {
      const now = current();
      write(addReport(now.draft, now.chosen, index), now.chosen);
      openAt(reports.length, 'station');
    },
    remove: () => {
      const now = current();
      const runIds = idsNow(getWorkState()).filter((_, place) => place !== index);
      write(removeReport(now.draft, now.chosen, index), now.chosen);
      setWorkState({ runIds });
      openAt(Math.max(0, index - 1), null);
    },
    openAt,
    select: (range) => {
      setWorkState({ entryMode: 'text' });
      setStart(({ count }) => ({ count: count + 1, field: null, range }));
    },
  };
}
