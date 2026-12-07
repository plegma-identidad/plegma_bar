import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useCenters } from '../context/CenterContext';
import { isAppModuleKey } from '../data/appModules';
import { NAV_SECTIONS } from '../data/navSections';
import { CenterSwitcherDropdown } from './centers/CenterSwitcherDropdown';
import {
  Search,
  LogOut,
  Store,
  ChevronRight,
  ChevronDown,
  X,
  UserCircle2,
  MapPin,
  Globe,
  Settings,
} from 'lucide-react';

interface MobileHomeViewProps {
  onNavigateTab: (tabId: string) => void;
  onOpenSettings: () => void;
}

const SECTION_ACCENTS: Record<
  string,
  { badge: string; iconBg: string; cardBorder: string }
> = {
  gestion_operativa: {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    iconBg: 'bg-indigo-50 text-indigo-600',
    cardBorder: 'hover:border-indigo-300',
  },
  ventas: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    iconBg: 'bg-rose-50 text-[#e84b73]',
    cardBorder: 'hover:border-rose-300',
  },
  compras_comprobantes: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    iconBg: 'bg-amber-50 text-amber-600',
    cardBorder: 'hover:border-amber-300',
  },
  reportes_control: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    iconBg: 'bg-sky-50 text-sky-600',
    cardBorder: 'hover:border-sky-300',
  },
  recursos_humanos: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconBg: 'bg-emerald-50 text-emerald-600',
    cardBorder: 'hover:border-emerald-300',
  },
  maestros: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    iconBg: 'bg-slate-100 text-slate-700',
    cardBorder: 'hover:border-slate-300',
  },
};

export const MobileHomeView: React.FC<MobileHomeViewProps> = ({
  onNavigateTab,
  onOpenSettings,
}) => {
  const { branding, orders } = useApp();
  const { appUser, activeProfile, activeRoleName, canViewModule, logout } = useAuth();
  const { activeCenter, isConsolidatedView, accessibleCenters } = useCenters();

  const [searchOpen, setSearchOpen] = useState(false);
  const [moduleSearch, setModuleSearch] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const firstName = appUser?.name?.trim().split(' ')[0] || 'Usuario';
  const displayProfileLabel = appUser?.isSuperAdmin
    ? 'Super Administrador'
    : activeProfile
    ? activeRoleName
      ? `${activeRoleName} · ${activeProfile.name}`
      : activeProfile.name
    : appUser?.profileName || 'Usuario';

  const strokeWidth = branding?.menuIconStrokeWidth ?? 2;
  const companyName = branding?.companyName || 'PLEGMA Gastro';

  // Todas las secciones y módulos habilitados para el perfil (100% alineado con Desktop)
  const visibleSections = useMemo(() => {
    const q = moduleSearch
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
  }, [canViewModule, moduleSearch]);

  const toggleSection = (sectionId: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const canSeeInbox = canViewModule('inbox');
  const recentOrders = canSeeInbox ? orders.slice(0, 5) : [];

  return (
    <div className="pb-24 pt-2 px-1 max-w-lg mx-auto space-y-5 text-slate-900 font-sans md:hidden">
      {/* 1. Header Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {branding?.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt="Logo"
              className="w-9 h-9 rounded-xl object-cover border border-slate-200 shadow-sm shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-md shrink-0">
              <Store className="w-5 h-5" strokeWidth={strokeWidth} />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-extrabold text-sm tracking-tight text-slate-900 uppercase truncate">
              {companyName}
            </h1>
            <p className="text-[10px] text-slate-500 font-medium -mt-0.5 truncate">
              Abastecimiento & Gastronomía
            </p>
          </div>
        </div>

        {/* Top Right Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              if (searchOpen) setModuleSearch('');
            }}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              searchOpen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
            title="Buscar módulo"
          >
            {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          {canViewModule('kanban') && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              title="Horarios de recepción"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => logout()}
            className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-[#e84b73] hover:bg-rose-100 transition shadow-2xs cursor-pointer"
            title="Cerrar Sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Buscador rápido de módulos */}
      {searchOpen && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={moduleSearch}
            onChange={(e) => setModuleSearch(e.target.value)}
            placeholder="Buscar módulo o pantalla..."
            autoFocus
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-white border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#e84b73]/30 focus:border-[#e84b73]"
          />
          {moduleSearch && (
            <button
              type="button"
              onClick={() => setModuleSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* 2. Greeting + Active User & Concession Switcher Card */}
      <div className="bg-slate-900 text-white p-4 rounded-3xl shadow-lg border border-slate-800 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-black tracking-tight flex items-center gap-1.5">
              <span className="truncate">Hola, {firstName}</span>
            </h2>
            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-amber-300 font-semibold">
              <UserCircle2 className="w-3.5 h-3.5 text-[#ff7096] shrink-0" />
              <span className="truncate">{displayProfileLabel}</span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300 shrink-0">
            {isConsolidatedView ? (
              <>
                <Globe className="w-3 h-3 text-[#ff7096]" />
                <span>{accessibleCenters.length} centros</span>
              </>
            ) : (
              <>
                <MapPin className="w-3 h-3 text-amber-400" />
                <span className="truncate max-w-[100px]">{activeCenter?.code || 'Sucursal'}</span>
              </>
            )}
          </span>
        </div>

        {/* Selector de Concesión integrado en móvil */}
        <div className="pt-2 border-t border-slate-800">
          <CenterSwitcherDropdown placement="mobile" />
        </div>
      </div>

      {/* 3. Todos los Módulos y Secciones habilitados (alineado 100% con Desktop) */}
      <div className="space-y-4">
        {visibleSections.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            No se encontraron módulos que coincidan con <strong>"{moduleSearch}"</strong>.
          </div>
        ) : (
          visibleSections.map((section) => {
            const SectionIcon = section.icon;
            const isCollapsed = Boolean(collapsedSections[section.id]) && !moduleSearch.trim();
            const accent = SECTION_ACCENTS[section.id] || SECTION_ACCENTS.maestros;

            return (
              <div
                key={section.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/80 border-b border-slate-100 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${accent.iconBg}`}
                    >
                      <SectionIcon className="w-4 h-4" strokeWidth={strokeWidth} />
                    </span>
                    <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-800 truncate">
                      {section.label}
                    </h3>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${accent.badge}`}
                    >
                      {section.items.length}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      isCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                </button>

                {!isCollapsed && (
                  <div className="p-3 grid grid-cols-2 gap-2.5">
                    {section.items.map((item) => {
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onNavigateTab(item.id)}
                          className={`text-left p-3 rounded-xl border border-slate-200/90 bg-white ${accent.cardBorder} hover:shadow-xs active:scale-[0.98] transition flex flex-col justify-between gap-2 cursor-pointer`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${accent.iconBg}`}
                            >
                              <ItemIcon className="w-4 h-4" strokeWidth={strokeWidth} />
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                          </div>
                          <div>
                            <span className="text-xs font-extrabold text-slate-900 leading-tight block">
                              {item.shortLabel || item.label}
                            </span>
                            <span className="text-[10px] text-slate-500 leading-tight line-clamp-2 mt-0.5 block">
                              {item.description}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 4. Pedidos Recientes (solo si tiene permiso de Bandeja de Pedidos) */}
      {canSeeInbox && recentOrders.length > 0 && !moduleSearch.trim() && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-extrabold text-sm text-slate-900">Pedidos recientes</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inbox')}
              className="text-xs font-bold text-[#e84b73] hover:text-[#d83c65] flex items-center gap-0.5 cursor-pointer"
            >
              <span>Ver todos</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs divide-y divide-slate-100 text-xs">
            {recentOrders.map((ord, idx) => (
              <div
                key={ord.id}
                onClick={() => onNavigateTab('inbox')}
                className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-rose-50 text-[#e84b73] border border-rose-100 flex items-center justify-center font-bold text-xs shrink-0">
                    #{1258 - idx}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-900 truncate">{ord.providerName}</h4>
                    <p className="text-[11px] text-slate-500 font-medium truncate">
                      {ord.deliveryDay} • {ord.status}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-right shrink-0">
                  <span className="font-black text-[#e84b73] font-mono text-xs">
                    $ {ord.estimatedTotal.toLocaleString('es-AR')}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
