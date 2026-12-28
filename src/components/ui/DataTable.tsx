import React, { useState, useEffect } from 'react';
import { Search, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Database } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyExtractor: (item: T) => string;
  searchPlaceholder?: string;
  searchFilterKey?: (item: T) => string;
  title?: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  onRowClick?: (item: T) => void;
  pageSize?: number;
  pageSizeOptions?: number[];
  maxBodyHeight?: string;
  hideScrollbar?: boolean;
}

export function StandardDataTable<T>({
  data,
  columns,
  keyExtractor,
  searchPlaceholder = 'Buscar en la tabla...',
  searchFilterKey,
  title,
  subtitle,
  headerActions,
  emptyMessage = 'No existen registros para mostrar.',
  emptyIcon,
  onRowClick,
  pageSize,
  pageSizeOptions = [10, 20, 50],
  maxBodyHeight,
  hideScrollbar = false,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(pageSize || 10);

  const isPaginated = typeof pageSize === 'number' && pageSize > 0;

  useEffect(() => {
    if (typeof pageSize === 'number' && pageSize > 0) {
      setItemsPerPage(pageSize);
    }
  }, [pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, sortKey, sortOrder, itemsPerPage, data.length]);

  const safeData = Array.isArray(data) ? data : [];

  const normalizeText = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const normalizeCompact = (value: string) =>
    normalizeText(value).replace(/[.\-\s]/g, '');

  const trimmedSearch = search.trim();
  const normalizedQuery = normalizeText(trimmedSearch);
  const compactQuery = normalizeCompact(trimmedSearch);

  // Filter
  const filteredData = safeData.filter((item) => {
    if (!item) return false;
    if (!trimmedSearch) return true;
    try {
      const rawFilterStr = searchFilterKey
        ? String(searchFilterKey(item) || '')
        : JSON.stringify(item);

      if (normalizeText(rawFilterStr).includes(normalizedQuery)) {
        return true;
      }

      if (compactQuery && normalizeCompact(rawFilterStr).includes(compactQuery)) {
        return true;
      }

      return false;
    } catch (e) {
      return false;
    }
  });

  // Sort
  const sortedData = [...filteredData].sort((a: any, b: any) => {
    if (!sortKey || !a || !b) return 0;
    const valA = a[sortKey] ?? '';
    const valB = b[sortKey] ?? '';
    if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
    if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = isPaginated ? Math.max(1, Math.ceil(sortedData.length / itemsPerPage)) : 1;
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = isPaginated ? (safePage - 1) * itemsPerPage : 0;
  const endIndex = isPaginated ? Math.min(startIndex + itemsPerPage, sortedData.length) : sortedData.length;
  const displayedData = isPaginated ? sortedData.slice(startIndex, endIndex) : sortedData;

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-0">
      {/* Table Header Controls */}
      {(title || searchFilterKey || headerActions) && (
        <div className="p-3 sm:p-4 md:p-6 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
          <div>
            {title && <h3 className="font-bold text-slate-900 text-base md:text-lg">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
            {searchFilterKey && (
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            )}
            {headerActions}
          </div>
        </div>
      )}

      {/* Table Container */}
      <div
        tabIndex={maxBodyHeight ? 0 : undefined}
        role={maxBodyHeight ? 'region' : undefined}
        aria-label={maxBodyHeight ? (title || 'Tabla de datos desplazable') : undefined}
        className={`w-full max-w-full ${
          maxBodyHeight
            ? 'overflow-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500/60'
            : 'overflow-x-auto touch-pan-x'
        } ${hideScrollbar ? 'no-scrollbar' : ''}`}
        style={maxBodyHeight ? { maxHeight: maxBodyHeight } : undefined}
      >
        <table className="w-full text-left border-collapse">
          <thead className={maxBodyHeight ? 'sticky top-0 z-10' : undefined}>
            <tr className={`${maxBodyHeight ? 'bg-slate-100' : 'bg-slate-100/80'} border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider`}>
              {columns.map((col) => (
                <th
                  key={col.key}
                  onClick={() => col.sortable && handleSort(col.key)}
                  className={`py-3 px-4 ${col.sortable ? 'cursor-pointer hover:bg-slate-200/60 select-none' : ''} ${
                    col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                  style={{ width: col.width }}
                >
                  <div className={`inline-flex items-center gap-1.5 ${col.align === 'center' ? 'justify-center' : col.align === 'right' ? 'justify-end' : 'justify-start'}`}>
                    <span>{col.header}</span>
                    {col.sortable && sortKey === col.key && (
                      <span>{sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}</span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {displayedData.length > 0 ? (
              displayedData.map((item, idx) => (
                <tr
                  key={keyExtractor ? (keyExtractor(item) || String(idx)) : ((item as any)?.id || String(idx))}
                  onClick={() => onRowClick && item && onRowClick(item)}
                  className={`hover:bg-slate-100/80 transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`py-3.5 px-4 ${
                        col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.render ? col.render(item) : (item as any)?.[col.key] ?? '-'}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center space-y-2">
                    {emptyIcon || <Database className="w-8 h-8 text-slate-300" />}
                    <p className="font-semibold text-slate-600 text-xs">{emptyMessage}</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer */}
      <div className="p-3 px-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
        <div>
          {isPaginated && sortedData.length > 0 ? (
            <span>
              Mostrando <strong>{startIndex + 1}–{endIndex}</strong> de <strong>{sortedData.length}</strong> registros
              {sortedData.length !== data.length && <> (filtrados de {data.length})</>}
            </span>
          ) : (
            <span>
              Mostrando <strong>{sortedData.length}</strong> de <strong>{data.length}</strong> registros
            </span>
          )}
        </div>

        {isPaginated && (
          <div className="flex items-center gap-3 flex-wrap justify-end">
            {pageSizeOptions.length > 1 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Filas:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => setItemsPerPage(Number(e.target.value))}
                  className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {pageSizeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                title="Página anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 py-1 text-[11px] font-bold text-slate-700">
                Página {safePage} de {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                title="Página siguiente"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
