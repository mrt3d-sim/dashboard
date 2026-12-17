import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useRowTarget } from '../nav/views';

export interface Column<R> {
  label: MessageKey;
  num?: boolean;
  /** Left out where an order means nothing. */
  sort?: (row: R) => string | number;
  cell: (row: R) => ReactNode;
}

/**
 * Table whose header buttons sort ascending, descending, then back to the given order. The row the URL hash names
 * (`trains/TS-12`) is marked, scrolled to and focused, with its `action` in a line of its own below it.
 */
export function DataTable<R>({ caption, columns, rows, rowId, action }: {
  caption: string;
  columns: readonly Column<R>[];
  rows: readonly R[];
  rowId: (row: R) => string;
  action?: (row: R) => ReactNode;
}) {
  const { t } = useI18n();
  const target = useRowTarget();
  const body = useRef<HTMLTableSectionElement>(null);
  const [order, setOrder] = useState<{ by: number; dir: 1 | -1 } | null>(null);

  useEffect(() => {
    const row = target ? body.current?.querySelector<HTMLElement>('[aria-current]') : null;
    row?.scrollIntoView({ block: 'center' });
    row?.focus({ preventScroll: true });
  }, [target]);

  const value = order ? columns[order.by]?.sort : undefined;
  const sorted = value
    ? [...rows].sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        return (x < y ? -1 : x > y ? 1 : 0) * order!.dir;
      })
    : rows;

  return (
    <table className="data-table">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {columns.map((c, i) => {
            const dir = order?.by === i ? order.dir : null;
            const Icon = dir === null ? ChevronsUpDown : dir === 1 ? ArrowUp : ArrowDown;
            return (
              <th key={c.label} scope="col" className={c.num ? 'num' : undefined} aria-sort={dir === null ? undefined : dir === 1 ? 'ascending' : 'descending'}>
                {c.sort ? (
                  <button type="button" className="sort" onClick={() => setOrder(dir === null ? { by: i, dir: 1 } : dir === 1 ? { by: i, dir: -1 } : null)}>
                    {t(c.label)}
                    <Icon size={12} aria-hidden="true" />
                  </button>
                ) : (
                  t(c.label)
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody ref={body}>
        {sorted.map((r) => {
          const id = rowId(r);
          const current = id === target;
          return (
            <Fragment key={id}>
              <tr id={id} tabIndex={current ? -1 : undefined} aria-current={current || undefined}>
                {columns.map((c, i) =>
                  i === 0 ? (
                    <th key={c.label} scope="row">
                      {c.cell(r)}
                    </th>
                  ) : (
                    <td key={c.label} className={c.num ? 'num' : undefined}>
                      {c.cell(r)}
                    </td>
                  ),
                )}
              </tr>
              {current && action ? (
                <tr className="row-action">
                  <td colSpan={columns.length}>{action(r)}</td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
