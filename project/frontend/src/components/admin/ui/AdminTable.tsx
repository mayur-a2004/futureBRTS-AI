import { HTMLAttributes, forwardRef, useState, useMemo, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';

export interface AdminTableColumn<T = any> {
  /** The name of the column. `id` is the older name of the same thing and still works. */
  key?: string;
  /** The older name of `key` (the admin pages use both). */
  id?: string;
  header: string;
  accessor?: string | ((row: T) => React.ReactNode);
  cell?: (row: T, index: number) => React.ReactNode;
  width?: string;
  minWidth?: string;
  maxWidth?: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  sticky?: boolean;
  renderHeader?: () => React.ReactNode;
}

export interface AdminTableProps<T = any> extends HTMLAttributes<HTMLTableElement> {
  /** The rows that are picked (when the table can be selected). */
  selectedRows?: string[];
  onSelectionValueChange?: (rows: string[]) => void;
  columns: AdminTableColumn<T>[];
  data: T[];
  /** How the key of a row is found. Without it the first column is used. */
  keyAccessor?: string | ((row: T) => string);
  striped?: boolean;
  hoverable?: boolean;
  bordered?: boolean;
  compact?: boolean;
  sortable?: boolean;
  defaultSortKey?: string;
  defaultSortDir?: 'asc' | 'desc';
  onSort?: (key: string, dir: 'asc' | 'desc') => void;
  selectable?: boolean;
  selectedKeys?: Set<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  emptyMessage?: string;
  loading?: boolean;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
  actionsColumn?: {
    header: string;
    render: (row: T) => React.ReactNode;
    width?: string;
  };
}

function TableSorter({ column, direction, onSort }: { column: AdminTableColumn; direction: 'asc' | 'desc' | null; onSort: (key: string, dir: 'asc' | 'desc') => void }) {
  if (!column.sortable) return null;
  const nextDir = direction === 'asc' ? 'desc' : 'asc';
  return (
    <button
      onClick={() => onSort((column.key || column.id || '') as string, nextDir)}
      className="ml-1 inline-flex items-center text-zinc-500 hover:text-white transition-colors"
      aria-label={direction === 'asc' ? 'Sort descending' : direction === 'desc' ? 'Sort ascending' : 'Sort'}
    >
      {direction === 'asc' ? <ChevronUp className="w-4 h-4 text-emerald-500" /> : direction === 'desc' ? <ChevronDown className="w-4 h-4 text-emerald-500" /> : <ChevronUp className="w-4 h-4 opacity-30" />}
    </button>
  );
}

/** The name of a column: `key` or the older `id`. */
export const columnKey = (column: { key?: string; id?: string }): string => String(column?.key || column?.id || '');

export function AdminTable<T = any>({
  columns,
  data,
  keyAccessor,
  striped = true,
  hoverable = true,
  bordered = true,
  compact = false,
  sortable = false,
  defaultSortKey,
  defaultSortDir = 'asc',
  onSort,
  selectable = false,
  selectedKeys = new Set(),
  onSelectionChange,
  emptyMessage = 'No data available',
  loading = false,
  pagination,
  actionsColumn,
  className,
  ...props
}: AdminTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey || null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(defaultSortDir);
  const [localSelection, setLocalSelection] = useState<Set<string>>(new Set(selectedKeys));

  const selection = onSelectionChange ? selectedKeys : localSelection;
  const handleSelectionChange = onSelectionChange || setLocalSelection;

  const sortedData = useMemo(() => {
    if (!sortKey || !sortable) return data;
    return [...data].sort((a, b) => {
      const col = columns.find(c => c.key === sortKey);
      const accessor = col?.accessor;
      let aVal: any, bVal: any;
      if (typeof accessor === 'function') {
        aVal = accessor(a);
        bVal = accessor(b);
      } else if (accessor) {
        aVal = a[accessor as keyof T];
        bVal = b[accessor as keyof T];
      }
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      const cmp = aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [data, sortKey, sortDir, columns, sortable]);

  const handleSort = (key: string, dir: 'asc' | 'desc') => {
    setSortKey(key);
    setSortDir(dir);
    onSort?.(key, dir);
  };

  const handleSelectAll = (checked: boolean) => {
    const newSelection = new Set(selection);
    sortedData.forEach(row => {
      const key = typeof keyAccessor === 'function' ? keyAccessor(row) : (keyAccessor ? row[keyAccessor as keyof T] : (columnKey(columns[0]) || String((row as any).__fbIndex ?? '')));
      if (checked) newSelection.add(String(key));
      else newSelection.delete(String(key));
    });
    handleSelectionChange(newSelection);
  };

  const handleSelectRow = (row: T, checked: boolean) => {
    const key = typeof keyAccessor === 'function' ? keyAccessor(row) : (keyAccessor ? row[keyAccessor as keyof T] : (columnKey(columns[0]) || String((row as any).__fbIndex ?? '')));
    const newSelection = new Set(selection);
    if (checked) newSelection.add(String(key));
    else newSelection.delete(String(key));
    handleSelectionChange(newSelection);
  };

  const isRowSelected = (row: T) => {
    const key = typeof keyAccessor === 'function' ? keyAccessor(row) : (keyAccessor ? row[keyAccessor as keyof T] : (columnKey(columns[0]) || String((row as any).__fbIndex ?? '')));
    return selection.has(String(key));
  };

  const allSelected = sortedData.length > 0 && sortedData.every(row => isRowSelected(row));
  const someSelected = sortedData.some(row => isRowSelected(row));

  if (loading) {
    return (
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50">
        <div className="h-64 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-zinc-500 font-medium text-sm">Loading data...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50', className)}>
      <div className="overflow-x-auto">
        <table className="w-full" {...props}>
          <thead className="bg-zinc-900/50 border-b border-zinc-800">
            <tr>
              {selectable && (
                <th className="px-4 py-3 w-12">
                  <input
                    type="checkbox"
                    ref={el => { if (el) el.indeterminate = someSelected && !allSelected; }}
                    checked={allSelected}
                    onChange={e => handleSelectAll(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-700 text-emerald-500 focus:ring-emerald-500"
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {columns.map((column, index) => (
                <th
                  key={columnKey(column)}
                  scope="col"
                  style={{
                    width: column.width,
                    minWidth: column.minWidth,
                    maxWidth: column.maxWidth,
                    position: column.sticky ? 'sticky' : undefined,
                    left: column.sticky ? (selectable ? (index === 0 ? '48px' : '0') : (index === 0 ? '0' : undefined)) : undefined,
                    zIndex: column.sticky ? 10 : undefined,
                  }}
                  className={cn(
                    'px-4 py-3 text-left font-semibold text-xs uppercase tracking-wider text-zinc-400',
                    'border-r border-zinc-800 last:border-r-0',
                    column.align === 'center' && 'text-center',
                    column.align === 'right' && 'text-right',
                    column.sortable && 'cursor-pointer select-none hover:text-white',
                    column.sticky && 'z-10 bg-zinc-900/50 backdrop-blur-sm'
                  )}
                >
                  <div className="flex items-center justify-between">
                    {column.renderHeader ? column.renderHeader() : column.header}
                    {column.sortable && <TableSorter column={column} direction={sortKey === columnKey(column) ? sortDir : null} onSort={handleSort} />}
                  </div>
                </th>
              ))}
              {actionsColumn && (
                <th
                  scope="col"
                  style={{ width: actionsColumn.width }}
                  className="px-4 py-3 text-left font-semibold text-xs uppercase tracking-wider text-zinc-400"
                >
                  {actionsColumn.header}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0) + (actionsColumn ? 1 : 0)} className="px-4 py-12 text-center text-zinc-500">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              sortedData.map((row, rowIndex) => {
                const rowKey = typeof keyAccessor === 'function' ? keyAccessor(row) : (keyAccessor ? row[keyAccessor as keyof T] : (columnKey(columns[0]) || String((row as any).__fbIndex ?? '')));
                const selected = isRowSelected(row);
                return (
                  <tr
                    key={String(rowKey)}
                    className={cn(
                      'transition-colors',
                      hoverable && 'hover:bg-zinc-800/50',
                      striped && rowIndex % 2 === 1 && 'bg-zinc-900/30',
                      selected && 'bg-emerald-500/5 ring-1 ring-emerald-500/20'
                    )}
                  >
                    {selectable && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={e => handleSelectRow(row, e.target.checked)}
                          className="w-4 h-4 rounded border-zinc-700 text-emerald-500 focus:ring-emerald-500"
                          aria-label="Select row"
                        />
                      </td>
                    )}
                    {columns.map((column, colIndex) => (
                      <td
                        key={columnKey(column)}
                        style={{
                          position: column.sticky ? 'sticky' : undefined,
                          left: column.sticky ? (selectable ? (colIndex === 0 ? '48px' : '0') : (colIndex === 0 ? '0' : undefined)) : undefined,
                          zIndex: column.sticky ? 10 : undefined,
                        }}
                        className={cn(
                          'px-4 py-3 text-sm text-zinc-300',
                          'border-r border-zinc-800 last:border-r-0',
                          column.align === 'center' && 'text-center',
                          column.align === 'right' && 'text-right',
                          column.sticky && 'z-10 bg-zinc-900/50 backdrop-blur-sm'
                        )}
                      >
                        {column.cell
                          ? column.cell(row, rowIndex)
                          : column.accessor
                          ? typeof column.accessor === 'function'
                            ? column.accessor(row)
                            : (row as any)[column.accessor]
                          : null}
                      </td>
                    ))}
                    {actionsColumn && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">{actionsColumn.render(row)}</div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pagination && (
        <div className="px-4 py-3 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-sm text-zinc-400">
            Showing <span className="font-semibold text-white">
              {(pagination.page - 1) * pagination.pageSize + 1}
            </span> to <span className="font-semibold text-white">
              {Math.min(pagination.page * pagination.pageSize, pagination.total)}
            </span> of <span className="font-semibold text-white">{pagination.total}</span> results
          </div>
          <div className="flex items-center gap-3">
            <select
              value={pagination.pageSize}
              onChange={e => pagination.onPageSizeChange(Number(e.target.value))}
              className="px-3 py-1.5 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            >
              {[10, 25, 50, 100].map(size => (
                <option key={size} value={size}>{size} per page</option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <button
                onClick={() => pagination.onPageChange(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="p-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-400 hover:text-white hover:border-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm text-zinc-400">
                Page <span className="font-semibold text-white">{pagination.page}</span> of {Math.ceil(pagination.total / pagination.pageSize)}
              </span>
              <button
                onClick={() => pagination.onPageChange(pagination.page + 1)}
                disabled={pagination.page >= Math.ceil(pagination.total / pagination.pageSize)}
                className="p-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-400 hover:text-white hover:border-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}