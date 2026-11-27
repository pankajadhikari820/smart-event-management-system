import React, { useMemo, useState } from 'react';
import { ArrowDownUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: 'left' | 'right';
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (row: T) => string;
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  pageSize?: number;
  emptyComponent?: React.ReactNode;
  toolbarRight?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  searchPlaceholder = 'Search records...',
  searchText,
  pageSize = 8,
  emptyComponent,
  toolbarRight,
}: DataTableProps<T>) {
  const [queryText, setQueryText] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q || !searchText) return data;
    return data.filter((row) => searchText(row).toLowerCase().includes(q));
  }, [data, queryText, searchText]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col || !col.sortValue) return filtered;
    const getVal = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [filtered, columns, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <div className="cems-card overflow-hidden">
      {(searchText || toolbarRight) && (
        <div className="p-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {searchText ? (
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#5C615C] dark:text-[#A1A69F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="cems-input pl-9 bg-[#FAF8F5] dark:bg-[#111311]"
              />
            </div>
          ) : (
            <div />
          )}
          {toolbarRight && <div className="flex items-center gap-2 flex-wrap">{toolbarRight}</div>}
        </div>
      )}

      {paged.length === 0 ? (
        <div className="p-6">
          {emptyComponent || (
            <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] text-center py-6">
              No matching records found.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#F3EFE9]/70 dark:bg-[#202420]/60">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={`px-4 py-3 text-xs font-semibold text-[#5C615C] dark:text-[#A1A69F] whitespace-nowrap ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.sortable && col.sortValue ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1.5 hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9] cursor-pointer"
                        >
                          <span>{col.header}</span>
                          <ArrowDownUp className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A] text-sm">
                {paged.map((row) => (
                  <tr
                    key={keyExtractor(row)}
                    className="hover:bg-[#FAF8F5] dark:hover:bg-[#202420]/50 transition-colors"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-[#1C1E1C] dark:text-[#F2EFE9] ${
                          col.align === 'right' ? 'text-right tabular-nums' : ''
                        }`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile responsive cards */}
          <div className="md:hidden divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
            {paged.map((row) => (
              <div key={keyExtractor(row)} className="p-4 space-y-2.5">
                {columns.map((col) => (
                  <div key={col.key} className="flex items-start justify-between gap-3 text-sm">
                    <span className="text-xs font-medium text-[#5C615C] dark:text-[#A1A69F] shrink-0">
                      {col.header}
                    </span>
                    <div className="text-right text-[#1C1E1C] dark:text-[#F2EFE9] min-w-0">
                      {col.render(row)}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {sorted.length > pageSize && (
        <div className="px-4 py-3 border-t border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-3 text-xs text-[#5C615C] dark:text-[#A1A69F]">
          <span className="tabular-nums">
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of{' '}
            {sorted.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="p-1.5 rounded-md border border-[#E5E0D8] dark:border-[#2A2F2A] disabled:opacity-40 hover:bg-[#F3EFE9] dark:hover:bg-[#202420] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-medium tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="p-1.5 rounded-md border border-[#E5E0D8] dark:border-[#2A2F2A] disabled:opacity-40 hover:bg-[#F3EFE9] dark:hover:bg-[#202420] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
