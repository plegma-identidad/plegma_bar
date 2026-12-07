import React, { useEffect, useMemo, useState } from 'react';
import {
  Home,
  Menu,
  X,
  Search,
  LogOut,
  Store,
  UserCircle2,
  ChevronRight,
  Utensils,
  CreditCard,
  Clock,
  Kanban,
  FileText,
  Activity,
  DollarSign,
  BarChart3,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { isAppModuleKey } from '../data/appModules';
import { NAV_SECTIONS } from '../data/navSections';
import { CenterSwitcherDropdown } from './centers/CenterSwitcherDropdown';
import { AppModuleKey } from '../types';

interface MobileBottomNavProps {
  currentTab: string;
  activeModuleKey?: AppModuleKey | null;
  onNavigateTab: (tabId: string) => void;
  isMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  onCloseMenu: () => void;
}

interface QuickShortcut {
  id: AppModuleKey;
  label: string;
  icon: any;
}

const QUICK_SHORTCUT_CANDIDATES: QuickShortcut[] = [
  { id: 'ventas_pedidos', label: 'Comandas', icon: Utensils },
  { id: 'ventas_caja', label: 'Caja', icon: CreditCard },
  { id: 'rrhh-marcacion', label: 'Marcación', icon: Clock },
  { id: 'kanban', label: 'Compras', icon: Kanban },
  { id: 'inbox', label: 'Pedidos', icon: FileText },
  { id: 'gastos', label: 'Gastos', icon: DollarSign },
  { id: 'monitor_multicentro', label: 'Monitor', icon: Activity },
  { id: 'dashboard', label: 'Control', icon: BarChart3 },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  activeModuleKey,
  onNavigateTab,
  isMenuOpen,
  onToggleMobileMenu,
  onCloseMenu,
}) => {
  const { branding } = useApp();
  const { appUser, activeProfile, activeRoleName, canViewModule, logout } = useAuth();
  const [menuSearch, setMenuSearch] = useState('');

  const effectiveTab = activeModuleKey || currentTab;
  const isInicioActive = currentTab === 'mobile_home';

  const displayUserName = appUser?.name || 'Usuario';
  const displayProfileLabel = appUser?.isSuperAdmin
    ? 'Super Administrador'
    : activeProfile
    ? activeRoleName
      ? `${activeRoleName} · ${activeProfile.name}`
      : activeProfile.name
    : appUser?.profileName || 'Usuario';

  const strokeWidth = branding?.menuIconStrokeWidth ?? 2;

  // Hasta 3 accesos directos rápidos según los módulos realmente habilitados para el usuario
  const quickShortcuts = useMemo(() => {
    return QUICK_SHORTCUT_CANDIDATES.filter((item) => canViewModule(item.id)).slice(0, 3);
  }, [canViewModule]);

  // Todas las secciones y módulos habilitados (100% alineado con el menú Desktop)
  const visibleSections = useMemo(() => {
    const q = menuSearch
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return NAV_SECTIONS.map((section) => {
      const allowedItems = section.items.filter((item) =>
        isAppModuleKey(item.id) ? canViewModule(item.id) : true
      );

      const filteredItems = q
        ? allowedItems.filter((item) => {
            const haystack = `${section.label} ${item.label} ${item.shortLabel || ''} ${item.description}`
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase();
            return haystack.includes(q);
          })
        : allowedItems;

      return { ...section, items: filteredItems };
    }).filter((section) => section.items.length > 0);
  }, [canViewModule, menuSearch]);

  useEffect(() => {
    if (!isMenuOpen) {
      setMenuSearch('');
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMenu();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen, onCloseMenu]);

  const handleSelectItem = (tabId: string) => {
    onNavigateTab(tabId);
    onCloseMenu();
  };

  return (
    <>
      {/* Drawer Completo de Módulos Móvil (100% alineado con Desktop) */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex flex-col justify-end md:hidden"
          onClick={onCloseMenu}
        >
          <div
            style={{ backgroundColor: branding?.menuBgHex || '#0f172a' }}
            className="w-full max-h-[88vh] rounded-t-3xl border-t border-slate-800 shadow-2xl flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera del Menú Móvil */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/90 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#e84b73]/20 border border-[#e84b73]/40 text-[#ff7096] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm tracking-tight truncate">
                    Menú de Módulos
                  </h3>
                  <p className="text-[10px] text-slate-400 truncate">
                    {displayUserName} · {displayProfileLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onCloseMenu();
                    logout();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[11px] font-bold transition cursor-pointer"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
                <button
                  type="button"
                  onClick={onCloseMenu}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
                  aria-label="Cerrar menú"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Selector de Concesión + Buscador de Módulos */}
            <div className="px-4 py-3 border-b border-slate-800/80 space-y-2.5 bg-slate-900/50 shrink-0">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-300 font-semibold">
                  <UserCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Concesión activa:</span>
                </div>
                <CenterSwitcherDropdown placement="mobile" />
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Filtrar módulos o pantallas..."
                  className="w-full pl-8 pr-8 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#e84b73]"
                />
                {menuSearch && (
                  <button
                    type="button"
                    onClick={() => setMenuSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Lista Completa de Secciones y Módulos */}
            <div className="p-4 overflow-y-auto space-y-3 text-xs no-scrollbar pb-8">
              {visibleSections.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No se encontraron pantallas para "{menuSearch}".
                </div>
              ) : (
                visibleSections.map((section) => {
                  const SectionIcon = section.icon;
                  const isSectionActive = section.items.some(
                    (item) => item.id === effectiveTab || item.id === currentTab
                  );

                  return (
                    <div
                      key={section.id}
                      className={`p-3 rounded-2xl border transition-all ${
                        isSectionActive
                          ? 'bg-slate-900/90 border-amber-500/40 ring-1 ring-amber-500/15'
                          : 'bg-slate-900/50 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-800">
                        <div className="flex items-center gap-2">
                          <SectionIcon className="w-4 h-4 text-amber-400 shrink-0" />
                          <h4 className="font-extrabold text-[11px] text-white uppercase tracking-wider">
                            {section.label}
                          </h4>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400">
                          {section.items.length}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {section.items.map((item) => {
                          const ItemIcon = item.icon;
                          const isSubActive =
                            effectiveTab === item.id || currentTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectItem(item.id)}
                              className={`w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl text-left transition cursor-pointer ${
                                isSubActive
                                  ? 'bg-[#e84b73] text-white font-extrabold shadow-xs'
                                  : 'text-slate-200 hover:bg-slate-800/80 font-semibold'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <ItemIcon
                                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                                    isSubActive ? 'text-white' : 'text-slate-400'
                                  }`}
                                  strokeWidth={strokeWidth}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs leading-tight truncate">
                                    {item.label}
                                  </div>
                                  <div
                                    className={`text-[10px] leading-tight truncate mt-0.5 ${
                                      isSubActive ? 'text-rose-100' : 'text-slate-400'
                                    }`}
                                  >
                                    {item.description}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSubActive ? 'text-white' : 'text-slate-500'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barra Inferior Fija Móvil */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800/90 text-white flex items-center justify-around py-1.5 px-1.5 shadow-2xl md:hidden">
        {/* 1. Inicio */}
        <button
          type="button"
          onClick={() => {
            onCloseMenu();
            onNavigateTab('mobile_home');
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
            isInicioActive && !isMenuOpen
              ? 'text-amber-400 font-extrabold scale-105'
              : 'text-slate-400 font-medium hover:text-white'
          }`}
        >
          <Home className={`w-5 h-5 mb-0.5 ${isInicioActive && !isMenuOpen ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[10px] tracking-tight">Inicio</span>
        </button>

        {/* 2-4. Accesos rápidos según permisos del usuario */}
        {quickShortcuts.map((shortcut) => {
          const Icon = shortcut.icon;
          const isActive = !isMenuOpen && (effectiveTab === shortcut.id || currentTab === shortcut.id);
          return (
            <button
              key={shortcut.id}
              type="button"
              onClick={() => handleSelectItem(shortcut.id)}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
                isActive
                  ? 'text-amber-400 font-extrabold scale-105'
                  : 'text-slate-400 font-medium hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 mb-0.5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
              <span className="text-[10px] tracking-tight whitespace-nowrap">{shortcut.label}</span>
            </button>
          );
        })}

        {/* 5. Menú completo (siempre visible para acceder a TODOS los módulos permitidos) */}
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
            isMenuOpen
              ? 'text-[#ff7096] font-extrabold scale-105'
              : 'text-slate-400 font-medium hover:text-white'
          }`}
        >
          {isMenuOpen ? (
            <X className="w-5 h-5 mb-0.5 stroke-[2.5]" />
          ) : (
            <Menu className="w-5 h-5 mb-0.5 stroke-2" />
          )}
          <span className="text-[10px] tracking-tight">Menú</span>
        </button>
      </nav>
    </>
  );
};
