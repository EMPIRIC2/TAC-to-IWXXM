/**
 * Decoded groups of one report: each row has the TAC group, its plain
 * words and a note tag; a row opens the IWXXM element and its notes.
 * [Corpus: fr FR-087] [Corpus: ui-style §Results]
 */
import type { DecodedGroup, WorkNote } from '@/models/workReport';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { Chevron } from '../workpages/WorkIcons';

/**
 * Props for {@link ResultsGroups}.
 * @example
 * // <ResultsGroups {...props} />
 */
export interface ResultsGroupsProps {
  groups: DecodedGroup[];
  notes: Map<number, WorkNote[]>;
  selected: number | null;
  onSelect: (id: number | null) => void;
  onOpenRule: (code: string) => void;
}

/** Tag of a group's first note. */
function NoteTag({ notes }: { notes: WorkNote[] | undefined }) {
  const first = notes?.[0];
  if (!first) {
    return <span />;
  }
  const word =
    first.level === 'error'
      ? WORK_COPY.error
      : first.level === 'warning'
        ? WORK_COPY.warning
        : WORK_COPY.info;
  const tone =
    first.level === 'error'
      ? 'wp-tag--error'
      : first.level === 'warning'
        ? 'wp-tag--warning'
        : 'wp-tag--info-card';
  return (
    <span>
      <span className={`wp-tag ${tone}`}>{word}</span>
    </span>
  );
}

/** Details of one open group. */
function GroupDetail({
  group,
  notes,
  onOpenRule,
}: {
  group: DecodedGroup;
  notes: WorkNote[];
  onOpenRule: (code: string) => void;
}) {
  return (
    <div className="wp-gdet wp-reveal" data-testid="results-group-detail">
      <div>
        <span className="wp-lbl">{WORK_COPY.iwxxmElement}</span>
        <pre className="wp-code wp-code--wrap" data-testid="results-group-xml">
          {group.fragment ?? WORK_COPY.noElement}
        </pre>
      </div>
      <div>
        <span className="wp-lbl">{WORK_COPY.notesOnGroup}</span>
        {notes.length ? (
          notes.map((note) => (
            <div key={`${note.code}-${note.message}`} className="wp-note-card mb-2">
              <button
                type="button"
                className="wp-mono cursor-pointer border-0 bg-transparent p-0 font-semibold text-link underline"
                onClick={() => onOpenRule(note.code)}
              >
                {note.code}
              </button>
              <p className="mt-1 mb-0">{note.message}</p>
            </div>
          ))
        ) : (
          <p className="m-0 text-secondary-text">{WORK_COPY.none}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Group rows.
 * @example
 * // <ResultsGroups groups={[]} notes={new Map()} selected={null} onSelect={() => {}} onOpenRule={() => {}} />
 */
export function ResultsGroups({
  groups,
  notes,
  selected,
  onSelect,
  onOpenRule,
}: ResultsGroupsProps) {
  return (
    <div data-testid="results-groups">
      {groups.map((group) => {
        const on = group.id === selected;
        return (
          <div key={group.id} id={`results-group-${group.id}`}>
            <button
              type="button"
              className="wp-grow"
              aria-expanded={on}
              onClick={() => onSelect(on ? null : group.id)}
              data-testid="results-group-row"
            >
              <span
                className="wp-mono"
                style={{
                  fontSize: 'calc(13 * var(--px))',
                  fontWeight: 600,
                  overflowWrap: 'anywhere',
                }}
              >
                {group.tac}
              </span>
              <span>{group.words}</span>
              <NoteTag notes={notes.get(group.id)} />
              <Chevron />
            </button>
            {on ? (
              <GroupDetail
                group={group}
                notes={notes.get(group.id) ?? []}
                onOpenRule={onOpenRule}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
