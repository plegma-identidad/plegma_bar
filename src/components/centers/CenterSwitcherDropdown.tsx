import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { MapPin, Globe, ChevronDown, Check, Building2 } from 'lucide-react';
import { useCenters } from '../../context/CenterContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../ui/ConfirmModal';
import { auditLogsService } from '../../services/auditLogsService';
import { Center } from '../../types';

interface CenterSwitcherDropdownProps {
  placement?: 'topbar' | 'sidebar' | 'mobile';
  collapsed?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const CenterSwitcherDropdown: React.FC<CenterSwitcherDropdownProps> = ({
  placement = 'topbar',
  collapsed = false,
  isOpen: controlledIsOpen,
  onOpenChange,
}) => {
  const { appUser } = useAuth();
  const {
    organization,
    accessibleCenters,
    activeCenterId,
    activeCenter,
    isConsolidatedView,
    isAdminProfile,
    allowConsolidatedInCurrentModule,
    activeModuleCenterScope,
    selectCenter,
  } = useCenters();

  const [pendingSwitchCenter, setPendingSwitchCenter] = useState<Center | null>(null);

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isControlled = typeof controlledIsOpen === 'boolean';
  const isOpen = isControlled ? controlledIsOpen : internalIsOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalIsOpen(next);
    }
    onOpenChange?.(next);
  };

  const containerRef = useRef<HTMLDivElement>(null);

  const canSwitch = accessibleCenters.length > 1 || allowConsolidatedInCurrentModule;

  useEffect(() => {
    if (!isOpen || isControlled) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setInternalIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInternalIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isControlled]);

  if (accessibleCenters.length === 0) return null;

  const currentLabel = isConsolidatedView
    ? 'Todas las Concesiones'
    : activeCenter?.name || 'Concesión';

  const currentCode = isConsolidatedView ? 'ALL' : activeCenter?.code;

  const handleSelect = (id: string | 'ALL') => {
    if (id === activeCenterId) {
      setOpen(false);
      return;
    }

    // Operarios (perfiles distintos de Administrador) deben confirmar explícitamente antes de cambiar de concesión
    if (!isAdminProfile && id !== 'ALL') {
      const target = accessibleCenters.find((c) => c.id === id);
      if (target) {
        setOpen(false);
        setPendingSwitchCenter(target);
        return;
      }
    }

    selectCenter(id);
    setOpen(false);
  };

  const handleConfirmOperatorSwitch = () => {
    if (!pendingSwitchCenter) return;
    const prevName = activeCenter?.name || 'Sin concesión';
    const nextCenter = pendingSwitchCenter;
    setPendingSwitchCenter(null);
    selectCenter(nextCenter.id);

    // Registrar cambio de concesión del operario en auditoría para trazabilidad
    if (appUser) {
      auditLogsService
        .create({
          userId: appUser.id,
          userName: appUser.name || appUser.email,
          action: 'Cambio de concesión (Operario)',
          entityType: 'system' as any,
          entityId: nextCenter.id,
          oldValue: prevName,
          newValue: nextCenter.name,
          details: `El operario cambió su concesión activa de "${prevName}" a "${nextCenter.name}" (${nextCenter.code}).`,
        })
        .catch(() => {});
    }
  };

  // Si solo tiene 1 concesión y no puede ver consolidado: badge elegante fijo
  if (!canSwitch) {
    return (
      <div
        className={`flex items-center ${
          collapsed ? 'justify-center p-2' : 'gap-2 px-3 py-1.5'
        } rounded-xl bg-slate-800/80 border border-slate-700/80 text-white`}
        title={currentLabel}
      >
        <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        {!collapsed && (
          <span className="text-xs font-bold truncate max-w-[160px]">{currentLabel}</span>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-dropdown-container="centers"
      className={`relative ${placement === 'sidebar' || placement === 'mobile' ? 'w-full' : ''}`}
    >
      <button
        type="button"
        onClick={() => setOpen(!isOpen)}
        title={currentLabel}
        className={`flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer border ${
          placement === 'sidebar'
            ? collapsed
              ? 'w-full justify-center p-2.5 rounded-xl'
              : 'w-full px-3 py-2 rounded-xl'
            : placement === 'mobile'
            ? 'w-full px-3 py-2 rounded-xl'
            : 'px-3 py-1.5 rounded-xl max-w-[230px] sm:max-w-[260px]'
        } ${
          isOpen
            ? 'bg-slate-800 border-[#e84b73] ring-2 ring-[#e84b73]/25 text-white shadow-md'
            : 'bg-slate-800/85 hover:bg-slate-800 border-slate-700/80 hover:border-slate-600 text-white'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
              isConsolidatedView
                ? 'bg-[#e84b73]/20 text-[#ff7096]'
                : 'bg-amber-400/15 text-amber-400'
            }`}
          >
            {isConsolidatedView ? (
              <Globe className="w-3.5 h-3.5" />
            ) : (
              <MapPin className="w-3.5 h-3.5" />
            )}
          </span>

          {!collapsed && (
            <div className="min-w-0 text-left leading-tight">
              <p className="text-[11px] sm:text-xs font-bold text-white truncate">
                {currentLabel}
              </p>
              {currentCode && placement === 'sidebar' && (
                <p className="text-[9px] text-slate-400 font-mono uppercase tracking-wider mt-0.5">
                  {isConsolidatedView ? `${accessibleCenters.length} concesiones` : currentCode}
                </p>
              )}
            </div>
          )}
        </div>

        {!collapsed && (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#ff7096]' : ''
            }`}
          />
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: placement === 'sidebar' ? 6 : -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement === 'sidebar' ? 6 : -6, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={`absolute z-50 bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-950/25 overflow-hidden text-slate-900 ${
              placement === 'sidebar'
                ? collapsed
                  ? 'w-72 left-full bottom-0 ml-2'
                  : 'w-72 left-0 bottom-full mb-2'
                : placement === 'mobile'
                ? 'left-0 right-0 w-full top-full mt-2'
                : 'w-72 max-w-[calc(100vw-2rem)] right-0 top-full mt-2'
            }`}
          >
            {/* Header Razón Social */}
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-[#e84b73] shrink-0" />
                <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider truncate">
                  {organization?.tradeName || organization?.legalName || 'Concesiones'}
                </span>
              </div>
              <span className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-500 shrink-0">
                {accessibleCenters.length}
              </span>
            </div>

            <div className="p-1.5 max-h-80 overflow-y-auto space-y-1">
              {activeModuleCenterScope === 'global' && (
                <div className="px-3 py-2 mb-1 rounded-xl bg-amber-50 border border-amber-200/80 text-[10px] font-semibold text-amber-800 leading-snug">
                  Esta pantalla es un <strong>catálogo compartido</strong> de la Razón Social. La concesión elegida se aplica al volver a módulos operativos.
                </div>
              )}

              {/* Opción Consolidada (solo disponible en pantallas analíticas / consolidables) */}
              {allowConsolidatedInCurrentModule && accessibleCenters.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelect('ALL')}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                      isConsolidatedView
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isConsolidatedView
                            ? 'bg-[#e84b73]/25 text-[#ff7096]'
                            : 'bg-rose-50 text-[#e84b73]'
                        }`}
                      >
                        <Globe className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">Todas las Concesiones</p>
                        <p
                          className={`text-[10px] truncate ${
                            isConsolidatedView ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          Vista consolidada ({accessibleCenters.length} centros)
                        </p>
                      </div>
                    </div>
                    {isConsolidatedView && <Check className="w-4 h-4 text-[#ff7096] shrink-0" />}
                  </button>

                  <div className="my-1 border-t border-slate-100" />
                </>
              )}

              {/* Lista de Concesiones */}
              {accessibleCenters.map((center) => {
                const isSelected = activeCenterId === center.id;
                return (
                  <button
                    key={center.id}
                    type="button"
                    onClick={() => handleSelect(center.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50/90 text-slate-900 ring-1 ring-[#e84b73]/30'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold shrink-0 border ${
                          isSelected
                            ? 'bg-[#e84b73] text-white border-[#e84b73]'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {center.code}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-xs truncate ${
                            isSelected ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'
                          }`}
                        >
                          {center.name}
                        </p>
                        {center.address && (
                          <p className="text-[10px] text-slate-400 truncate">{center.address}</p>
                        )}
                      </div>
                    </div>

                    {isSelected && <Check className="w-4 h-4 text-[#e84b73] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de confirmación obligatorio para operarios al cambiar de concesión */}
      {pendingSwitchCenter &&
        typeof document !== 'undefined' &&
        createPortal(
          <ConfirmModal
            isOpen={Boolean(pendingSwitchCenter)}
            type="warning"
            title="¿Cambiar de concesión?"
            message={`Actualmente estás trabajando en "${activeCenter?.name || 'tu concesión actual'}". ¿Estás seguro de cambiar a "${pendingSwitchCenter.name}" (${pendingSwitchCenter.code})? Todas las comandas, caja y stock pasarán a corresponder a la nueva concesión.`}
            confirmText={`Sí, pasar a ${pendingSwitchCenter.name}`}
            cancelText="Seguir en la actual"
            onConfirm={handleConfirmOperatorSwitch}
            onCancel={() => setPendingSwitchCenter(null)}
          />,
          document.body
        )}
    </div>
  );
};
