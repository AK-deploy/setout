import { Fragment, type ReactNode } from 'react';
import './measured.css';

/** A figure inside a note is set in the lettering face. */
export function figured(text: string): ReactNode[] {
  return text.split(/(\d+(?:[.:,]\d+)*)/).map((piece, i) =>
    i % 2 === 1 ? (
      <span key={i} className="fig">
        {piece}
      </span>
    ) : (
      piece
    ),
  );
}

/** Numbered general notes: each one fact, ruled between, numbered through all groups. */
export function Notes({ groups }: { groups: { title: string; notes: string[] }[] }) {
  let before = 0;
  return (
    <>
      {groups.map((group, g) => {
        const first = before + 1;
        before += group.notes.length;
        return (
          <Fragment key={g}>
            <h2 className="notes-h">{group.title}</h2>
            <ol className="notes" start={first}>
              {group.notes.map((text, i) => (
                <li key={i}>
                  <span className="note-n" aria-hidden="true">
                    {first + i}
                  </span>
                  <span>{figured(text)}</span>
                </li>
              ))}
            </ol>
          </Fragment>
        );
      })}
    </>
  );
}
