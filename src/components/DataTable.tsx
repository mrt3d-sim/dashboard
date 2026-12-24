import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useRowTarget } from '../nav/views';
import { WideTable } from './WideTable';

export interface Column<R> {
  label: MessageKey;
  num?: boolean;
  /** Left out where an order means nothing. */
  sort?: (row: R) => string | number;
  cell: (row: R) => ReactNode;
}

/** Scrolls to the row the URL hash names and focuses it, once per link. */
export function useTargetRow(body: RefObject<HTMLElement | null>): string | null {
  const target = useRowTarget();
  useEffect(() => {
    const row = target ? body.current?.querySelector<HTMLElement>('[aria-current]') : null;
    row?.scrollIntoView({ block: 'center' });
    row?.focus({ preventScroll: true });
  }, [body, target]);
  return target;
}

/** A row, marked when it is the one the hash names, then with its `action` in a line of its own below it. */
export function DataRow<R>({ row, id, columns, current, action }: {
  row: R;
  id: string;
  columns: readonly Column<R>[];
  current: boolean;
  action?: ((row: R) => ReactNode) | undefined;
}) {
  return (
    <>
      <tr id={id} tabIndex={current ? -1 : undefined} aria-current={current || undefined}>
        {columns.map((c, i) =>
          i === 0 ? (
            <th key={c.label} scope="row">
              {c.cell(row)}
            </th>
          ) : (
            <td key={c.label} className={c.num ? 'num' : undefined}>
              {c.cell(row)}
            </td>
          ),
        )}
      </tr>
      {current && action ? (
        <tr className="row-action">
          <td colSpan={columns.length}>{action(row)}</td>
        </tr>
      ) : null}
    </>
  );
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
  const body = useRef<HTMLTableSectionElement>(null);
  const target = useTargetRow(body);
  const [order, setOrder] = useState<{ by: number; dir: 1 | -1 } | null>(null);

  const value = order ? columns[order.by]?.sort : undefined;
  const sorted = value
    ? [...rows].sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        return (x < y ? -1 : x > y ? 1 : 0) * order!.dir;
      })
    : rows;

  return (
    <WideTable name={caption}>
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
            return <DataRow key={id} row={r} id={id} columns={columns} current={id === target} action={action} />;
          })}
        </tbody>
      </table>
    </WideTable>
  );
}
