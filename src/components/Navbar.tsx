import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { isAppModuleKey } from '../data/appModules';
import { NAV_SECTIONS, NavSection, NavSubItem } from '../data/navSections';
import { CenterSwitcherDropdown } from './centers/CenterSwitcherDropdown';
import {
  RotateCcw,
  Store,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  UserCircle2,
} from 'lucide-react';

export type { NavSection, NavSubItem };

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onOpenSettings: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  maestrosSubTab?: string | null;
  rrhhSubTab?: string | null;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  onOpenSettings,
  maestrosSubTab,
  rrhhSubTab,
}) => {
  const { receptionHours, resetToDefaults, branding } = useApp();
  const { appUser, activeProfile, activeRoleName, canViewModule, logout } = useAuth();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isTopNavCollapsed, setIsTopNavCollapsed] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Cerrar cualquier desplegable abierto (módulos o concesiones) al hacer clic fuera o presionar Escape
  useEffect(() => {
    if (!activeDropdown) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-dropdown-container]')) return;
      setActiveDropdown(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDropdown(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeDropdown]);

  const visibleSections = useMemo(() => {
    return NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        isAppModuleKey(item.id) ? canViewModule(item.id) : true
      ),
    })).filter((section) => section.items.length > 0);
  }, [canViewModule]);

  const [expandedSidebarSections, setExpandedSidebarSections] = useState<Record<string, boolean>>({
    gestion_operativa: true,
    ventas: true,
    compras_comprobantes: true,
    reportes_control: true,
    recursos_humanos: true,
    maestros: true,
  });

  const toggleSidebarSection = (sectionId: string) => {
    setExpandedSidebarSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const displayUserName = appUser?.name || 'Usuario';
  const displayProfileLabel = appUser?.isSuperAdmin
    ? 'Super Administrador'
    : activeProfile
    ? activeRoleName
      ? `${activeRoleName} · ${activeProfile.name}`
      : activeProfile.name
    : appUser?.profileName || 'Sin perfil';

  const isSidebar = branding?.navigationStyle === 'sidebar';
  const strokeWidth = branding?.menuIconStrokeWidth ?? 2;

  const menuContainerStyle: React.CSSProperties = {
    backgroundColor: branding?.menuBgHex || '#0f172a',
    color: branding?.menuTextHex || '#94a3b8',
    fontFamily: branding?.menuFontFamily ? `'${branding.menuFontFamily}', sans-serif` : 'inherit',
  };

  const getNavItemStyle = (isActive: boolean): React.CSSProperties => {
    if (isActive) {
      return {
        backgroundColor: branding?.menuActiveBgHex || '#f59e0b',
        color: branding?.menuActiveTextHex || '#0f172a',
        fontWeight: 'bold',
      };
    }
    return {
      color: branding?.menuTextHex || '#94a3b8',
    };
  };

  const getNavIconColor = (isActive: boolean): string | undefined => {
    if (isActive) {
      return branding?.menuActiveIconHex || branding?.menuActiveTextHex || undefined;
    }
    return branding?.menuIconHex || branding?.menuTextHex || undefined;
  };

  const getSubmenuIconColor = (isActive: boolean): string | undefined => {
    if (isActive) {
      return branding?.submenuActiveIconHex || branding?.menuActiveIconHex || branding?.menuActiveTextHex || undefined;
    }
    return branding?.submenuIconHex || branding?.menuIconHex || branding?.menuTextHex || undefined;
  };

  const effectiveTab =
    currentTab === 'maestros' && maestrosSubTab
      ? `maestros-${maestrosSubTab}`
      : currentTab === 'recursos_humanos' && rrhhSubTab
      ? `rrhh-${rrhhSubTab}`
      : currentTab;

  // Active section helper
  const currentSection = visibleSections.find((sec) =>
    sec.items.some((item) => item.id === currentTab)
  ) || visibleSections[0];

  // SIDEBAR NAVIGATION MODE
  if (isSidebar) {
    return (
      <aside
        style={menuContainerStyle}
        className={`w-full ${
          isSidebarCollapsed ? 'md:w-20' : 'md:w-64'
        } border-b md:border-b-0 md:border-r border-slate-800 md:min-h-screen p-3 md:p-4 flex flex-col justify-between shrink-0 shadow-xl z-40 transition-all duration-300 ease-in-out`}
      >
        <div className="space-y-5">
          {/* Header del Sidebar */}
          {!isSidebarCollapsed ? (
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800/80 transition-all duration-300">
              <div className="flex items-center gap-3 overflow-hidden">
                {branding?.logoUrl ? (
                  <img
                    src={branding.logoUrl}
                    alt="Logo"
                    className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/20 shadow-md"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center font-bold text-white shadow-lg shadow-orange-500/20 shrink-0">
                    <Store className="w-5 h-5" strokeWidth={strokeWidth} />
                  </div>
                )}
                <div className="transition-opacity duration-300 whitespace-nowrap">
                  <h1 className="font-bold text-base tracking-tight leading-none" style={{ color: branding?.menuTextHex || '#ffffff' }}>
                    PLEGMA Gastro
                  </h1>
                  <p className="text-[11px] opacity-75 font-medium mt-1">
                    Abastecimiento & Stock
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsSidebarCollapsed(true)}
                className="p-2 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition-all duration-200 border border-slate-700/60 shrink-0"
                title="Colapsar menú lateral"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 pb-3 border-b border-slate-800/80 transition-all duration-300">
              {branding?.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt="Logo"
                  className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/20 shadow-md"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center font-bold text-white shadow-lg shadow-orange-500/20 shrink-0">
                  <Store className="w-5 h-5" strokeWidth={strokeWidth} />
                </div>
              )}
              <button
                onClick={() => setIsSidebarCollapsed(false)}
                className="w-8 h-8 rounded-xl bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition-all duration-200 border border-slate-700/60 flex items-center justify-center shrink-0"
                title="Expandir menú lateral"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Grouped Navigation Sections - Cascading Accordion */}
          <nav className="space-y-3 pt-1">
            {visibleSections.map((section) => {
              const SectionIcon = section.icon;
              const isSectionActive =
                section.id === currentTab ||
                section.items.some((item) => item.id === effectiveTab || item.id === currentTab);
              const isExpanded = expandedSidebarSections[section.id];

              return (
                <div key={section.id} className="space-y-1">
                  {!isSidebarCollapsed ? (
                    <div>
                      {/* Cascading Section Header Button */}
                      <button
                        onClick={() => {
                          if (section.items.length === 1) {
                            setCurrentTab(section.items[0].id);
                          } else {
                            toggleSidebarSection(section.id);
                          }
                        }}
                        style={getNavItemStyle(isSectionActive)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all duration-200 ${
                          isSectionActive
                            ? 'shadow-xs border border-white/20'
                            : 'hover:opacity-100 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <SectionIcon className="w-4 h-4 shrink-0" style={{ color: getNavIconColor(isSectionActive) }} strokeWidth={strokeWidth} />
                          <span className="truncate">{section.label}</span>
                        </div>
                        {section.items.length > 1 && (
                          <ChevronDown
                            style={{ color: getNavIconColor(isSectionActive) }}
                            className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        )}
                      </button>

                      {/* Cascading Submenu Options (Indented Branch) */}
                      {(isExpanded || section.items.length === 1) && (
                        <div
                          style={{ borderLeftColor: branding?.menuActiveBgHex || '#f59e0b' }}
                          className="ml-3.5 pl-2.5 border-l-2 space-y-1 mt-1.5 transition-all"
                        >
                          {section.items.map((item) => {
                            const ItemIcon = item.icon;
                            const isActive = currentTab === item.id || effectiveTab === item.id;

                            return (
                              <button
                                key={item.id}
                                onClick={() => setCurrentTab(item.id)}
                                style={getNavItemStyle(isActive)}
                                title={item.label}
                                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-200 ${
                                  isActive
                                    ? 'shadow-md shadow-amber-500/20'
                                    : 'hover:opacity-100 hover:bg-white/10'
                                }`}
                              >
                                <ItemIcon className="w-4 h-4 shrink-0" style={{ color: getSubmenuIconColor(isActive) }} strokeWidth={strokeWidth} />
                                <span className="whitespace-nowrap truncate">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Collapsed Sidebar Flyout */
                    <div className="space-y-1.5">
                      {section.items.map((item) => {
                        const ItemIcon = item.icon;
                        const isActive = currentTab === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => setCurrentTab(item.id)}
                            style={getNavItemStyle(isActive)}
                            title={`${section.label} > ${item.label}`}
                            className={`w-full flex items-center justify-center p-2.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                              isActive ? 'shadow-md shadow-amber-500/20' : 'hover:opacity-100 hover:bg-white/10'
                            }`}
                          >
                            <ItemIcon className="w-4.5 h-4.5 shrink-0" />
                          </button>
                        );
                      })}
                      <div className="w-full border-t border-slate-800/80 my-1" />
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Footer Actions */}
        <div className="space-y-2.5 pt-4 border-t border-slate-800/80 mt-6">

          {/* Active Concession / Center Selector */}
          <CenterSwitcherDropdown placement="sidebar" collapsed={isSidebarCollapsed} />

          {/* Authenticated User Info */}
          <div
            className={`flex items-center ${
              isSidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-3 py-2'
            } bg-slate-800/60 rounded-xl border border-slate-700/60 transition-all duration-200`}
            title={`${displayUserName} — ${displayProfileLabel}`}
          >
            <UserCircle2 className="w-5 h-5 text-[#e84b73] shrink-0" />
            {!isSidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {displayUserName}
                </p>
                <p className="text-[10px] text-amber-300/90 font-semibold truncate leading-tight mt-0.5">
                  {displayProfileLabel}
                </p>
              </div>
            )}
          </div>

          {/* Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className={`w-full flex items-center justify-center gap-2 ${
              isSidebarCollapsed ? 'p-2.5' : 'py-2 px-3'
            } rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 hover:text-white text-xs font-semibold transition-all duration-200 border border-rose-500/30 disabled:opacity-60 cursor-pointer`}
            title="Cerrar sesión"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>{isLoggingOut ? 'Saliendo...' : 'Cerrar sesión'}</span>}
          </button>

          {/* Reset System Button */}
          <button
            onClick={() => {
              if (window.confirm('¿Reiniciar todos los datos a la configuración inicial del sistema?')) {
                resetToDefaults();
              }
            }}
            className={`w-full flex items-center justify-center gap-2 ${
              isSidebarCollapsed ? 'p-2.5' : 'py-2 px-3'
            } rounded-xl bg-slate-800/40 text-xs opacity-75 hover:opacity-100 hover:bg-slate-800 transition-all duration-200 border border-slate-800`}
            style={{ color: branding?.menuTextHex || '#94a3b8' }}
            title="Restablecer datos de prueba"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Resetear Datos</span>}
          </button>
        </div>
      </aside>
    );
  }

  // TOPBAR NAVIGATION MODE — 2-TIER RESPONSIVE HEADER (Zero overlap at any zoom level)
  return (
    <header
      style={menuContainerStyle}
      className="hidden md:block border-b border-slate-800 sticky top-0 z-50 shadow-md transition-colors"
    >
      {/* TIER 1: Brand + Concession Switcher + User + Actions */}
      <div className="w-full max-w-[1600px] mx-auto px-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
          {/* Logo & Brand Left */}
          <div className="flex items-center gap-3 shrink-0">
            {branding?.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt="Logo"
                className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/20 shadow-md"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center font-bold text-white shadow-lg shadow-orange-500/20 shrink-0">
                <Store className="w-5 h-5" strokeWidth={strokeWidth} />
              </div>
            )}
            <div className="min-w-0">
              <h1
                className="font-bold text-base tracking-tight leading-none whitespace-nowrap"
                style={{ color: branding?.menuTextHex || '#ffffff' }}
              >
                PLEGMA Gastro
              </h1>
              <p className="text-[11px] opacity-70 font-medium whitespace-nowrap mt-0.5 hidden sm:block">
                Abastecimiento, Compras & Stock
              </p>
            </div>
          </div>

          {/* Actions Right (Concesión, Usuario, Cerrar sesión, Reset) */}
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {/* Active Concession Selector / Badge */}
            <CenterSwitcherDropdown
              placement="topbar"
              isOpen={activeDropdown === '__centers__'}
              onOpenChange={(open) => setActiveDropdown(open ? '__centers__' : null)}
            />

            {/* Authenticated User Pill */}
            <div
              className="flex items-center gap-2 bg-slate-800/90 px-2.5 py-1.5 rounded-xl border border-slate-700 max-w-[200px]"
              title={`${displayUserName} — ${displayProfileLabel}`}
            >
              <UserCircle2 className="w-4 h-4 text-[#e84b73] shrink-0" />
              <div className="min-w-0 leading-tight">
                <p className="text-[11px] font-bold text-white truncate">
                  {displayUserName}
                </p>
                <p className="text-[9px] text-amber-300 font-semibold truncate">
                  {displayProfileLabel}
                </p>
              </div>
            </div>

            {/* Logout Button */}
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 hover:text-white border border-rose-500/30 text-[11px] font-bold transition disabled:opacity-60 cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">{isLoggingOut ? 'Saliendo...' : 'Salir'}</span>
            </button>

            {/* Reset Button */}
            <button
              onClick={() => {
                if (window.confirm('¿Reiniciar todos los datos a la configuración inicial del sistema?')) {
                  resetToDefaults();
                }
              }}
              className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition cursor-pointer"
              title="Restablecer datos de prueba"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* TIER 2: Main Module Navigation Tabs (wraps cleanly on zoom, never overlaps) */}
      <div className="border-t border-white/10 bg-black/15">
        <div className="w-full max-w-[1600px] mx-auto px-4 lg:px-6">
          <div className="flex flex-wrap items-center gap-1.5 py-1.5 relative">
            {visibleSections.map((section, idx) => {
              const SectionIcon = section.icon;
              const isSectionActive =
                section.id === currentTab ||
                section.items.some((item) => item.id === effectiveTab || item.id === currentTab);
              const isDropdownOpen = activeDropdown === section.id;
              const alignRight = idx >= visibleSections.length - 1;

              return (
                <div key={section.id} data-dropdown-container="modules" className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (section.items.length === 1) {
                        setCurrentTab(section.items[0].id);
                        setActiveDropdown(null);
                      } else {
                        setActiveDropdown(isDropdownOpen ? null : section.id);
                      }
                    }}
                    style={getNavItemStyle(isSectionActive)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                      isSectionActive
                        ? 'shadow-md shadow-black/15'
                        : 'hover:opacity-85'
                    }`}
                  >
                    <SectionIcon className="w-4 h-4 shrink-0" style={{ color: getNavIconColor(isSectionActive) }} strokeWidth={strokeWidth} />
                    <span>{section.label}</span>
                    {section.items.length > 1 && (
                      <ChevronDown
                        style={{ color: getNavIconColor(isSectionActive) }}
                        className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                          isDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </button>

                  {/* Dropdown Menu for Sections with multiple items */}
                  {section.items.length > 1 && isDropdownOpen && (
                    <div
                      className={`absolute ${alignRight ? 'right-0' : 'left-0'} mt-1 w-64 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-60 animate-fadeIn space-y-1`}
                    >
                      {section.items.map((item) => {
                        const ItemIcon = item.icon;
                        const isSubActive = currentTab === item.id || effectiveTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setCurrentTab(item.id);
                              setActiveDropdown(null);
                            }}
                            onClick={() => {
                              setCurrentTab(item.id);
                              setActiveDropdown(null);
                            }}
                            style={getNavItemStyle(isSubActive)}
                            className={`w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition cursor-pointer ${
                              isSubActive
                                ? 'shadow-xs border border-white/10'
                                : 'hover:opacity-80'
                            }`}
                          >
                            <ItemIcon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: getSubmenuIconColor(isSubActive) }} strokeWidth={strokeWidth} />
                            <div>
                              <div className="font-bold text-xs">{item.label}</div>
                              <div className="text-[10px] opacity-80 leading-tight">
                                {item.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* OFF-CANVAS MOBILE DRAWER / OVERLAY PANEL */}
      {!isTopNavCollapsed && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-3 sm:p-6 md:hidden animate-fadeIn">
          <div
            style={{ backgroundColor: branding?.menuBgHex || '#0f172a' }}
            className="w-full max-h-[85vh] rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden text-white"
          >
            {/* Drawer Header */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-amber-400" />
                <h3 className="font-extrabold text-sm tracking-tight">Menú de Módulos & Gestión</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTopNavCollapsed(true)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
              >
                ✕
              </button>
            </div>

            {/* Drawer Content Body */}
            <div className="p-4 overflow-y-auto space-y-4 text-xs no-scrollbar">
              {visibleSections.map((section) => {
                const SectionIcon = section.icon;
                const isSectionActive = section.items.some((item) => item.id === currentTab);

                return (
                  <div
                    key={section.id}
                    className={`p-3 rounded-2xl border transition-all ${
                      isSectionActive
                        ? 'bg-slate-900/90 border-amber-500/50 ring-1 ring-amber-500/20'
                        : 'bg-slate-900/50 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2 pb-1.5 border-b border-slate-800">
                      <SectionIcon className="w-4 h-4 text-amber-400" />
                      <h4 className="font-extrabold text-xs text-white uppercase tracking-wider">
                        {section.label}
                      </h4>
                    </div>

                    <div className="space-y-1">
                      {section.items.map((item) => {
                        const ItemIcon = item.icon;
                        const isSubActive = currentTab === item.id || effectiveTab === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => {
                              setCurrentTab(item.id);
                              setIsTopNavCollapsed(true);
                            }}
                            style={getNavItemStyle(isSubActive)}
                            className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left text-xs font-bold transition ${
                              isSubActive
                                ? 'shadow-xs'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            <ItemIcon className="w-4 h-4 shrink-0" style={{ color: getSubmenuIconColor(isSubActive) }} strokeWidth={strokeWidth} />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
