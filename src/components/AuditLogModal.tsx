import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { SearchableSelect } from './ui/SearchableSelect';
import {
  ShieldCheck,
  Calendar,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  User,
  Filter,
} from 'lucide-react';

const MAX_PAGE_SIZE = 15;

// Convierte un timestamp ISO a clave YYYY-MM-DD en zona horaria local
const toLocalDateKey = (timestamp: string): string => {
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const AuditLogModal: React.FC = () => {
  const { auditLogs, users } = useApp();

  const [selectedUser, setSelectedUser] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const tableScrollRef = useRef<HTMLDivElement>(null);

  // Ocultar barras de scroll del documento mientras se visualiza Auditoría
  useEffect(() => {
    document.documentElement.classList.add('no-scrollbar');
    document.body.classList.add('no-scrollbar');
    return () => {
      document.documentElement.classList.remove('no-scrollbar');
      document.body.classList.remove('no-scrollbar');
    };
  }, []);

  // Opciones buscables de usuarios (combinando usuarios en logs y usuarios del sistema)
  const userOptions = useMemo(() => {
    const namesMap = new Map<string, string>();

    auditLogs.forEach((log) => {
      const name = (log.userName || '').trim();
      if (name) {
        const key = name.toLowerCase();
        if (!namesMap.has(key)) namesMap.set(key, name);
      }
    });

    (users || []).forEach((u) => {
      const name = (u.name || '').trim();
      if (name) {
        const key = name.toLowerCase();
        if (!namesMap.has(key)) namesMap.set(key, name);
      }
    });

    return Array.from(namesMap.values())
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map((name) => ({
        value: name,
        label: name,
      }));
  }, [auditLogs, users]);

  // Filtrado de registros
  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (selectedUser) {
        const logUser = (log.userName || '').trim().toLowerCase();
        if (logUser !== selectedUser.toLowerCase()) return false;
      }

      if (selectedDate) {
        if (toLocalDateKey(log.timestamp) !== selectedDate) return false;
      }

      if (q) {
        const matchAction = (log.action || '').toLowerCase().includes(q);
        const matchEntity = (log.entityType || '').toLowerCase().includes(q);
        const matchDetails = (log.details || '').toLowerCase().includes(q);
        const matchUser = (log.userName || '').toLowerCase().includes(q);
        if (!matchAction && !matchEntity && !matchDetails && !matchUser) return false;
      }

      return true;
    });
  }, [auditLogs, selectedUser, selectedDate, searchQuery]);

  const hasActiveFilters = Boolean(selectedUser || selectedDate || searchQuery.trim());

  // Resetear a página 1 cuando cambian filtros
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedUser, selectedDate, searchQuery]);

  // Paginación de máximo 15 registros por página
  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / MAX_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * MAX_PAGE_SIZE;
  const endIndex = Math.min(startIndex + MAX_PAGE_SIZE, filteredLogs.length);

  const paginatedLogs = useMemo(
    () => filteredLogs.slice(startIndex, endIndex),
    [filteredLogs, startIndex, endIndex]
  );

  const handlePageChange = (page: number) => {
    const clamped = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(clamped);
    tableScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getVisiblePages = (): (number | '...')[] => {
    const pages: (number | '...')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push('...');
      const start = Math.max(2, safePage - 1);
      const end = Math.min(totalPages - 1, safePage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (safePage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <div className="flex flex-col gap-4 h-[calc(100vh-140px)] min-h-[480px] overflow-hidden">
      {/* Encabezado y Filtros */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-orange-500 shrink-0" />
              <span>Registro de Auditoría y Trazabilidad Operativa</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Historial inmutable de conteos, cambios de precios, emisiones de pedido y pagos registrados.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
              {filteredLogs.length} {filteredLogs.length === 1 ? 'registro' : 'registros'}
              {hasActiveFilters && ` de ${auditLogs.length}`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedUser('');
                  setSelectedDate('');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de Filtros: Usuario (buscable), Fecha y Búsqueda rápida */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1 uppercase tracking-wide">
              <User className="w-3.5 h-3.5 text-orange-500" />
              <span>Usuario</span>
            </label>
            <SearchableSelect
              options={userOptions}
              value={selectedUser}
              onChange={setSelectedUser}
              placeholder="Todos los usuarios"
              searchPlaceholder="Buscar usuario..."
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1 uppercase tracking-wide">
              <Calendar className="w-3.5 h-3.5 text-orange-500" />
              <span>Fecha</span>
            </label>
            <div className="relative">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full h-10 px-3 text-xs md:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl shadow-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-all"
              />
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="absolute right-8 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                  title="Quitar filtro de fecha"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1 uppercase tracking-wide">
              <Filter className="w-3.5 h-3.5 text-orange-500" />
              <span>Buscar acción o detalle</span>
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ej: precio, pedido, cliente..."
                className="w-full h-10 pl-9 pr-8 text-xs md:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-xl shadow-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabla con Scroll Interno Aislado (sin barras de scroll) y Paginación fija (máx. 15) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={tableScrollRef}
          className="flex-1 min-h-0 overflow-auto no-scrollbar overscroll-contain"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                <th className="p-3 whitespace-nowrap">Fecha / Hora</th>
                <th className="p-3 whitespace-nowrap">Usuario</th>
                <th className="p-3 whitespace-nowrap">Acción Registrada</th>
                <th className="p-3 whitespace-nowrap">Entidad</th>
                <th className="p-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-400">
                    {hasActiveFilters
                      ? 'No existen registros de auditoría que coincidan con los filtros seleccionados.'
                      : 'No existen registros de auditoría aún.'}
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors font-mono">
                    <td className="p-3 text-slate-500 text-[11px] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('es-AR')}
                    </td>
                    <td className="p-3 font-bold text-slate-800 whitespace-nowrap">
                      {log.userName}
                    </td>
                    <td className="p-3 font-extrabold text-orange-600 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="p-3 text-slate-600 uppercase font-semibold text-[10px] whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                        {log.entityType}
                      </span>
                    </td>
                    <td className="p-3 text-slate-700 font-sans">
                      {log.details || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de Paginación fija (máximo 15 registros por página) */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 shrink-0">
          <span>
            {filteredLogs.length > 0 ? (
              <>
                Mostrando <strong>{startIndex + 1}–{endIndex}</strong> de{' '}
                <strong>{filteredLogs.length}</strong> registros (máx. {MAX_PAGE_SIZE} por página)
              </>
            ) : (
              <>Mostrando <strong>0</strong> registros</>
            )}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(safePage - 1)}
              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Página anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {getVisiblePages().map((page, idx) =>
              page === '...' ? (
                <span key={`dots-${idx}`} className="px-1.5 text-slate-400">
                  …
                </span>
              ) : (
                <button
                  key={page}
                  type="button"
                  onClick={() => handlePageChange(page)}
                  className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    page === safePage
                      ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {page}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(safePage + 1)}
              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              title="Página siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
