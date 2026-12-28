import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  MapPin,
  Plus,
  Pencil,
  Check,
  X,
  Loader2,
  Star,
  Phone,
  UserCheck,
  Save,
  Search,
  ChevronLeft,
  ChevronRight,
  Layers,
  FileText,
  Copy,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useCenters } from '../../context/CenterContext';
import { centersService } from '../../services/centersService';
import { centerPricingService } from '../../services/centerPricingService';
import { centerMastersService } from '../../services/centerMastersService';
import { isCasaCentralCenter } from '../../lib/centerScope';
import { MasterExtensionBoard } from './MasterExtensionBoard';
import { Center, ConcessionType } from '../../types';

const PAGE_SIZE = 10;

export const CentersManagementView: React.FC = () => {
  const {
    showToast,
    allItems,
    allProviders,
    allProductionProducts,
    allSaleProducts,
    allCombos,
    refreshMasterExtensions,
  } = useApp();
  const { appUser, canEditModule } = useAuth();
  const { organization, allCenters, activeCenterId, selectCenter, refreshCenters } = useCenters();

  const canManage = Boolean(appUser?.isSuperAdmin || canEditModule('maestros-centros'));
  const [activeSubTab, setActiveSubTab] = useState<'concesiones' | 'precios'>('concesiones');

  // Form Razón Social
  const [orgForm, setOrgForm] = useState({
    legalName: '',
    tradeName: '',
    cuit: '',
    address: '',
    phone: '',
    email: '',
  });
  const [savingOrg, setSavingOrg] = useState(false);
  const [isEditingOrg, setIsEditingOrg] = useState(false);
  const [togglingCenterId, setTogglingCenterId] = useState<string | null>(null);

  // Filtro buscador + paginado de tabla de concesiones
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  // Modal Concesión
  const [centerModal, setCenterModal] = useState<{
    isOpen: boolean;
    id?: string;
    code: string;
    name: string;
    address: string;
    phone: string;
    managerName: string;
    isDefault: boolean;
    active: boolean;
    concessionType: ConcessionType;
    royaltyPercent: string;
    inheritsFiscalFromOrg: boolean;
    fiscalLegalName: string;
    fiscalTradeName: string;
    fiscalCuit: string;
    fiscalTaxCondition: string;
    fiscalPosNumber: string;
    fiscalAddress: string;
    saving: boolean;
  }>({
    isOpen: false,
    code: '',
    name: '',
    address: '',
    phone: '',
    managerName: '',
    isDefault: false,
    active: true,
    concessionType: 'Propia',
    royaltyPercent: '0',
    inheritsFiscalFromOrg: true,
    fiscalLegalName: '',
    fiscalTradeName: '',
    fiscalCuit: '',
    fiscalTaxCondition: 'Responsable Inscripto',
    fiscalPosNumber: '',
    fiscalAddress: '',
    saving: false,
  });

  useEffect(() => {
    if (organization) {
      setOrgForm({
        legalName: organization.legalName || '',
        tradeName: organization.tradeName || '',
        cuit: organization.cuit || '',
        address: organization.address || '',
        phone: organization.phone || '',
        email: organization.email || '',
      });
    }
  }, [organization]);

  // Reiniciar a página 1 al filtrar o buscar
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  // Solo concesiones reales: excluir Casa Central (se visualiza y edita en 1. Razón Social Madre)
  const concessionCenters = useMemo(
    () => allCenters.filter((c) => !isCasaCentralCenter(c)),
    [allCenters]
  );

  const filteredCenters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return concessionCenters.filter((c) => {
      if (statusFilter === 'active' && !c.active) return false;
      if (statusFilter === 'inactive' && c.active) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.managerName || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    });
  }, [concessionCenters, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCenters.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedCenters = filteredCenters.slice(startIdx, startIdx + PAGE_SIZE);

  const handleSaveOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgForm.legalName.trim()) {
      showToast('Ingresá la Razón Social.', 'warning');
      return;
    }

    setSavingOrg(true);
    try {
      const res = await centersService.saveOrganization({
        id: organization?.id,
        ...orgForm,
      });
      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo guardar la Razón Social.', 'danger');
        return;
      }
      await refreshCenters();
      setIsEditingOrg(false);
      showToast('Datos de la Razón Social actualizados.', 'success');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleCancelEditOrg = () => {
    if (organization) {
      setOrgForm({
        legalName: organization.legalName || '',
        tradeName: organization.tradeName || '',
        cuit: organization.cuit || '',
        address: organization.address || '',
        phone: organization.phone || '',
        email: organization.email || '',
      });
    }
    setIsEditingOrg(false);
  };

  const suggestNextCode = () => {
    let maxNum = 0;
    allCenters.forEach((c) => {
      const match = (c.code || '').trim().toUpperCase().match(/^CON-(\d+)$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    });
    const nextNum = Math.max(allCenters.length + 1, maxNum + 1);
    return `CON-${String(nextNum).padStart(2, '0')}`;
  };

  const openCenterModal = (center?: Center) => {
    const hasOwnPos = Boolean(center?.fiscalPosNumber && center.fiscalPosNumber.trim());
    const inherits = center ? (center.inheritsFiscalFromOrg ?? !hasOwnPos) : true;

    setCenterModal({
      isOpen: true,
      id: center?.id,
      code: center?.code || suggestNextCode(),
      name: center?.name || '',
      address: center?.address || '',
      phone: center?.phone || '',
      managerName: center?.managerName || '',
      isDefault: center?.isDefault ?? concessionCenters.length === 0,
      active: center?.active ?? true,
      concessionType: center?.concessionType || 'Propia',
      royaltyPercent: String(center?.royaltyPercent ?? 0),
      inheritsFiscalFromOrg: inherits,
      fiscalLegalName: center?.fiscalLegalName || organization?.legalName || '',
      fiscalTradeName: center?.fiscalTradeName || organization?.tradeName || organization?.legalName || '',
      fiscalCuit: center?.fiscalCuit || organization?.cuit || '',
      fiscalTaxCondition: center?.fiscalTaxCondition || 'Responsable Inscripto',
      fiscalPosNumber: center?.fiscalPosNumber || '',
      fiscalAddress: center?.fiscalAddress || center?.address || organization?.address || '',
      saving: false,
    });
  };

  const handleSaveCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization?.id) {
      showToast('Primero guardá los datos de la Razón Social Madre.', 'warning');
      return;
    }
    if (!centerModal.code.trim() || !centerModal.name.trim()) {
      showToast('Código y nombre de la concesión son obligatorios.', 'warning');
      return;
    }
    if (isCasaCentralCenter({ name: centerModal.name })) {
      showToast(
        'Casa Central se administra desde "1. Razón Social Madre" y no debe agregarse como concesión.',
        'warning'
      );
      return;
    }

    const isNewCenter = !centerModal.id;
    const posClean = centerModal.fiscalPosNumber.trim();
    // Si aún no tiene Punto de Venta propio o hereda de Casa Central, copiar datos fiscales desde Casa Central
    const shouldCopyFromOrg = centerModal.inheritsFiscalFromOrg || !posClean;

    const resolvedFiscalLegalName = shouldCopyFromOrg
      ? organization.legalName || centerModal.fiscalLegalName
      : centerModal.fiscalLegalName || organization.legalName;
    const resolvedFiscalTradeName = shouldCopyFromOrg
      ? organization.tradeName || organization.legalName || centerModal.fiscalTradeName
      : centerModal.fiscalTradeName || organization.tradeName;
    const resolvedFiscalCuit = shouldCopyFromOrg
      ? organization.cuit || centerModal.fiscalCuit
      : centerModal.fiscalCuit || organization.cuit;
    const resolvedFiscalAddress = shouldCopyFromOrg
      ? organization.address || centerModal.address || centerModal.fiscalAddress
      : centerModal.fiscalAddress || centerModal.address || organization.address;

    setCenterModal((prev) => ({ ...prev, saving: true }));
    const res = await centersService.saveCenter({
      id: centerModal.id,
      organizationId: organization.id,
      code: centerModal.code,
      name: centerModal.name,
      address: centerModal.address,
      phone: centerModal.phone,
      managerName: centerModal.managerName,
      isDefault: centerModal.isDefault,
      active: centerModal.active,
      concessionType: centerModal.concessionType,
      royaltyPercent: Number(centerModal.royaltyPercent) || 0,
      inheritsFiscalFromOrg: shouldCopyFromOrg,
      fiscalLegalName: resolvedFiscalLegalName,
      fiscalTradeName: resolvedFiscalTradeName,
      fiscalCuit: resolvedFiscalCuit,
      fiscalTaxCondition: centerModal.fiscalTaxCondition || 'Responsable Inscripto',
      fiscalPosNumber: posClean,
      fiscalAddress: resolvedFiscalAddress,
    });

    if (res.error || !res.data) {
      showToast(res.error || 'No se pudo guardar la concesión.', 'danger');
      setCenterModal((prev) => ({ ...prev, saving: false }));
      return;
    }

    // Al crear una concesión nueva, replicar inicialmente todo el universo maestro de Casa Central
    if (isNewCenter) {
      const currentSnapshot = await centerMastersService.getAllExtensions().catch(() => ({
        itemExtensions: [],
        providerExtensions: [],
        productionExtensions: [],
        productOverrides: [],
        missingTables: [],
      }));
      const houseCenter = allCenters.find((c) => isCasaCentralCenter(c));
      const cloneRes = await centerMastersService
        .cloneOrExtendMasters({
          sourceCenterId: houseCenter?.id || 'HOUSE',
          targetCenterIds: [res.data.id],
          includeItems: true,
          includeProviders: true,
          includeProductions: true,
          includeCatalog: true,
          includeDependencies: true,
          policy: 'missing_only',
          universe: {
            items: allItems || [],
            providers: allProviders || [],
            productions: allProductionProducts || [],
            saleProducts: allSaleProducts || [],
            combos: allCombos || [],
          },
          snapshot: currentSnapshot,
        })
        .catch(() => null);

      // Respaldo para Carta/Combos si migrations_extension_maestros.sql aún no fue ejecutado
      if (!cloneRes || !cloneRes.success) {
        await centerPricingService
          .copyFromHouseToCenter(res.data.id, allSaleProducts || [], allCombos || [], {
            overwriteExisting: false,
          })
          .catch(() => {});
      }
      await refreshMasterExtensions();
    }

    setCenterModal((prev) => ({ ...prev, isOpen: false, saving: false }));
    await refreshCenters();
    showToast(
      centerModal.id
        ? `Concesión "${res.data.name}" actualizada.`
        : `Concesión "${res.data.name}" creada con réplica inicial de maestros de Casa Central. Podés ajustarlos desde "Gestor de Maestros & Extensión".`,
      'success'
    );
  };

  const handleToggleCenterActive = async (center: Center) => {
    if (!canManage || togglingCenterId === center.id) return;
    const nextActive = !center.active;

    if (!nextActive && allCenters.filter((c) => c.active).length <= 1) {
      showToast('Debe quedar al menos un centro activo en el sistema.', 'warning');
      return;
    }

    setTogglingCenterId(center.id);
    try {
      const res = await centersService.saveCenter({
        id: center.id,
        organizationId: center.organizationId,
        code: center.code,
        name: center.name,
        address: center.address,
        phone: center.phone,
        managerName: center.managerName,
        isDefault: center.isDefault,
        active: nextActive,
        concessionType: center.concessionType,
        royaltyPercent: center.royaltyPercent,
        inheritsFiscalFromOrg: center.inheritsFiscalFromOrg,
        fiscalLegalName: center.fiscalLegalName,
        fiscalTradeName: center.fiscalTradeName,
        fiscalCuit: center.fiscalCuit,
        fiscalTaxCondition: center.fiscalTaxCondition,
        fiscalPosNumber: center.fiscalPosNumber,
        fiscalAddress: center.fiscalAddress,
      });

      if (res.error || !res.data) {
        showToast(res.error || 'No se pudo cambiar el estado de la concesión.', 'danger');
        return;
      }

      // Si se bloqueó la concesión actualmente seleccionada en sesión, cambiar a otro centro activo
      if (!nextActive && activeCenterId === center.id) {
        const fallback = allCenters.find((c) => c.active && c.id !== center.id);
        if (fallback) {
          selectCenter(fallback.id);
        }
      }

      await refreshCenters();
      showToast(
        nextActive
          ? `Concesión "${center.name}" activada.`
          : `Concesión "${center.name}" bloqueada (inactiva).`,
        nextActive ? 'success' : 'info'
      );
    } finally {
      setTogglingCenterId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#e84b73] flex items-center justify-center border border-rose-100">
              <Building2 className="w-5 h-5" />
            </div>
            <span>Razón Social Madre & Concesiones</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Administrá la razón social principal y todas las concesiones/sucursales operativas asociadas.
          </p>
        </div>

        {canManage && activeSubTab === 'concesiones' && (
          <button
            type="button"
            onClick={() => openCenterModal()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Concesión</span>
          </button>
        )}
      </div>

      {/* Navegación por Pestañas: Concesiones & Datos Fiscales | Comparativo de Precios */}
      <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs w-fit max-w-full overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveSubTab('concesiones')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'concesiones'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Concesiones & Datos Fiscales</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('precios')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'precios'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Gestor de Maestros & Extensión</span>
        </button>
      </div>

      {activeSubTab === 'precios' ? (
        <MasterExtensionBoard canManage={canManage} />
      ) : (
        <>

      {/* 1. Razón Social Madre */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
              1. Razón Social Madre
            </h3>
            <p className="text-xs text-slate-500">
              Entidad matriz que agrupa todas las concesiones y sus datos fiscales base.
            </p>
          </div>
          {canManage && !isEditingOrg && (
            <button
              type="button"
              onClick={() => setIsEditingOrg(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-2xs transition cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Pencil className="w-3.5 h-3.5 text-indigo-600" />
              <span>Editar Razón Social</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSaveOrganization} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Razón Social <span className="text-[#e84b73]">*</span>
              </label>
              <input
                type="text"
                value={orgForm.legalName}
                onChange={(e) => setOrgForm((p) => ({ ...p, legalName: e.target.value }))}
                disabled={!canManage || !isEditingOrg}
                placeholder="Ej: PLEGMA Gastronomía S.A."
                required
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200 focus:outline-none focus:border-[#e84b73]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Nombre Comercial / Fantasía
              </label>
              <input
                type="text"
                value={orgForm.tradeName}
                onChange={(e) => setOrgForm((p) => ({ ...p, tradeName: e.target.value }))}
                disabled={!canManage || !isEditingOrg}
                placeholder="Ej: PLEGMA"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200 focus:outline-none focus:border-[#e84b73]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                CUIT
              </label>
              <input
                type="text"
                value={orgForm.cuit}
                onChange={(e) => setOrgForm((p) => ({ ...p, cuit: e.target.value }))}
                disabled={!canManage || !isEditingOrg}
                placeholder="30-00000000-0"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200 focus:outline-none focus:border-[#e84b73]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Domicilio Fiscal
              </label>
              <input
                type="text"
                value={orgForm.address}
                onChange={(e) => setOrgForm((p) => ({ ...p, address: e.target.value }))}
                disabled={!canManage || !isEditingOrg}
                placeholder="Dirección principal"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200 focus:outline-none focus:border-[#e84b73]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Teléfono
              </label>
              <input
                type="text"
                value={orgForm.phone}
                onChange={(e) => setOrgForm((p) => ({ ...p, phone: e.target.value }))}
                disabled={!canManage || !isEditingOrg}
                placeholder="Teléfono de contacto"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200 focus:outline-none focus:border-[#e84b73]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Email Institucional
              </label>
              <input
                type="email"
                value={orgForm.email}
                onChange={(e) => setOrgForm((p) => ({ ...p, email: e.target.value }))}
                disabled={!canManage || !isEditingOrg}
                placeholder="administracion@plegma.com"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-700 disabled:border-slate-200 focus:outline-none focus:border-[#e84b73]"
              />
            </div>
          </div>

          {canManage && isEditingOrg && (
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelEditOrg}
                disabled={savingOrg}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-60 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
              <button
                type="submit"
                disabled={savingOrg}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-60 transition cursor-pointer"
              >
                {savingOrg ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Guardar Cambios</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* 2. Listado de Concesiones en Tabla con Buscador y Paginado (máx 10) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Toolbar de búsqueda y filtro */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
              2. Concesiones / Centros Asociados ({filteredCenters.length})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Mostrando hasta {PAGE_SIZE} registros por página.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#e84b73]"
            >
              <option value="all">Todas</option>
              <option value="active">Activas</option>
              <option value="inactive">Bloqueadas</option>
            </select>

            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por código, nombre, dirección o encargado..."
                className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#e84b73] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tabla */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-4">Concesión & Tipo</th>
                <th className="py-3 px-4">Datos Fiscales / PV</th>
                <th className="py-3 px-4">Encargado / Contacto</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Sesión</th>
                {canManage && <th className="py-3 px-4 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedCenters.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="py-10 text-center text-slate-400">
                    No se encontraron concesiones que coincidan con el filtro.
                  </td>
                </tr>
              ) : (
                paginatedCenters.map((center) => {
                  const isActiveSelection = activeCenterId === center.id;
                  return (
                    <tr
                      key={center.id}
                      className={`transition ${
                        isActiveSelection ? 'bg-rose-50/40' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-[#e84b73] border border-rose-100 font-mono text-[11px] font-bold">
                            {center.code}
                          </span>
                          {center.isDefault && (
                            <span
                              title="Concesión principal"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold"
                            >
                              <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                              Principal
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-slate-900">{center.name}</p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              center.concessionType === 'Franquicia'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : center.concessionType === 'Concesión'
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {center.concessionType || 'Propia'}
                          </span>
                          {Number(center.royaltyPercent || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              Canon {center.royaltyPercent}%
                            </span>
                          )}
                        </div>
                        {center.address ? (
                          <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{center.address}</span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 italic mt-0.5">Sin dirección</p>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {center.fiscalPosNumber ? (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold">
                                PV {center.fiscalPosNumber}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                Hereda Casa Central
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-slate-700 truncate max-w-[140px]">
                              {center.fiscalCuit || organization?.cuit || 'Sin CUIT'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 truncate max-w-[180px]">
                            {center.fiscalLegalName || organization?.legalName || '—'} ·{' '}
                            {center.fiscalTaxCondition || 'Resp. Inscripto'}
                          </p>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {center.managerName ? (
                          <p className="font-semibold text-slate-700 flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{center.managerName}</span>
                          </p>
                        ) : (
                          <p className="text-slate-400 italic">Sin encargado</p>
                        )}
                        {center.phone && (
                          <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{center.phone}</span>
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {canManage ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={center.active}
                              aria-label={`${center.active ? 'Bloquear' : 'Activar'} concesión ${center.name}`}
                              disabled={togglingCenterId === center.id}
                              onClick={() => handleToggleCenterActive(center)}
                              title={
                                center.active
                                  ? 'Activa — clic para bloquear/inactivar'
                                  : 'Bloqueada — clic para activar'
                              }
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e84b73] focus-visible:ring-offset-2 disabled:opacity-50 cursor-pointer ${
                                center.active ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ${
                                  center.active ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[11px] font-bold ${
                                center.active ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {togglingCenterId === center.id
                                ? 'Guardando...'
                                : center.active
                                ? 'Activa'
                                : 'Bloqueada'}
                            </span>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              center.active
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {center.active ? 'Activa' : 'Bloqueada'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {isActiveSelection ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#e84b73]">
                            <Check className="w-3.5 h-3.5" />
                            <span>Activa ahora</span>
                          </span>
                        ) : center.active ? (
                          <button
                            type="button"
                            onClick={() => {
                              selectCenter(center.id);
                              showToast(`Cambiaste a la concesión "${center.name}".`, 'info');
                            }}
                            className="text-[11px] font-bold text-slate-600 hover:text-[#e84b73] transition cursor-pointer"
                          >
                            Seleccionar →
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      {canManage && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openCenterModal(center)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 border border-transparent hover:border-indigo-200 text-[11px] font-bold transition cursor-pointer"
                              title="Editar concesión"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginado */}
        {filteredCenters.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 font-medium">
              Mostrando <strong>{startIdx + 1}</strong>–
              <strong>{Math.min(startIdx + PAGE_SIZE, filteredCenters.length)}</strong> de{' '}
              <strong>{filteredCenters.length}</strong> concesiones
            </span>

            <div className="inline-flex items-center gap-1.5 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>

              <span className="px-2.5 py-1 text-slate-600 font-bold">
                Página {safePage} de {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {/* Modal Crear / Editar Concesión */}
      {centerModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="font-extrabold text-slate-900 text-base">
                {centerModal.id ? 'Editar Concesión' : 'Nueva Concesión / Centro'}
              </h3>
              <button
                type="button"
                onClick={() => setCenterModal((p) => ({ ...p, isOpen: false }))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCenter} className="p-6 space-y-4 flex-1 min-h-0 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Código <span className="text-[#e84b73]">*</span>
                  </label>
                  <input
                    type="text"
                    value={centerModal.code}
                    onChange={(e) =>
                      setCenterModal((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                    }
                    placeholder="CON-02"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm font-bold uppercase focus:outline-none focus:border-[#e84b73]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Nombre de la Concesión <span className="text-[#e84b73]">*</span>
                  </label>
                  <input
                    type="text"
                    value={centerModal.name}
                    onChange={(e) => setCenterModal((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Ej: Concesión Club Norte"
                    required
                    autoFocus
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Dirección / Ubicación
                </label>
                <input
                  type="text"
                  value={centerModal.address}
                  onChange={(e) => setCenterModal((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Dirección del predio o local"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Encargado / Responsable
                  </label>
                  <input
                    type="text"
                    value={centerModal.managerName}
                    onChange={(e) => setCenterModal((p) => ({ ...p, managerName: e.target.value }))}
                    placeholder="Nombre del encargado"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={centerModal.phone}
                    onChange={(e) => setCenterModal((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="Teléfono del local"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                  />
                </div>
              </div>

              {/* Tipo de Concesión y Canon */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Tipo de Concesión
                  </label>
                  <select
                    value={centerModal.concessionType}
                    onChange={(e) =>
                      setCenterModal((p) => ({
                        ...p,
                        concessionType: e.target.value as ConcessionType,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold focus:outline-none focus:border-[#e84b73]"
                  >
                    <option value="Propia">Propia (Sucursal propia)</option>
                    <option value="Concesión">Concesión (Predio / Club / Empresa)</option>
                    <option value="Franquicia">Franquicia</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Canon / Comisión (%) — opcional
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={centerModal.royaltyPercent}
                    onChange={(e) =>
                      setCenterModal((p) => ({ ...p, royaltyPercent: e.target.value }))
                    }
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#e84b73]"
                  />
                </div>
              </div>

              {/* Datos Fiscales y Punto de Venta */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#e84b73]" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                      Datos Fiscales & Punto de Venta
                    </span>
                  </div>
                  {organization && (
                    <button
                      type="button"
                      onClick={() =>
                        setCenterModal((p) => ({
                          ...p,
                          inheritsFiscalFromOrg: true,
                          fiscalLegalName: organization.legalName || '',
                          fiscalTradeName: organization.tradeName || organization.legalName || '',
                          fiscalCuit: organization.cuit || '',
                          fiscalAddress: organization.address || p.address || '',
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-amber-400 text-[11px] font-bold text-slate-700 cursor-pointer"
                    >
                      <Copy className="w-3 h-3 text-amber-600" />
                      <span>Copiar de Casa Central</span>
                    </button>
                  )}
                </div>

                <label className="flex items-start gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={centerModal.inheritsFiscalFromOrg}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setCenterModal((p) => ({
                        ...p,
                        inheritsFiscalFromOrg: checked,
                        ...(checked && organization
                          ? {
                              fiscalLegalName: organization.legalName || '',
                              fiscalTradeName:
                                organization.tradeName || organization.legalName || '',
                              fiscalCuit: organization.cuit || '',
                              fiscalAddress: organization.address || p.address || '',
                            }
                          : {}),
                      }));
                    }}
                    className="mt-0.5 rounded border-slate-300 text-[#e84b73] focus:ring-[#e84b73]"
                  />
                  <span>
                    Aún no tiene punto de venta propio — copiar automáticamente datos fiscales desde{' '}
                    <strong>Casa Central</strong> (se puede modificar más adelante).
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Punto de Venta (PV)
                    </label>
                    <input
                      type="text"
                      value={centerModal.fiscalPosNumber}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCenterModal((p) => ({
                          ...p,
                          fiscalPosNumber: val,
                          inheritsFiscalFromOrg: val.trim() ? false : p.inheritsFiscalFromOrg,
                        }));
                      }}
                      placeholder="Ej: 0002 (vacío = Casa Central)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      CUIT Fiscal
                    </label>
                    <input
                      type="text"
                      value={centerModal.fiscalCuit}
                      disabled={centerModal.inheritsFiscalFromOrg}
                      onChange={(e) =>
                        setCenterModal((p) => ({ ...p, fiscalCuit: e.target.value }))
                      }
                      placeholder="30-00000000-0"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 text-xs focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Condición IVA
                    </label>
                    <select
                      value={centerModal.fiscalTaxCondition}
                      disabled={centerModal.inheritsFiscalFromOrg}
                      onChange={(e) =>
                        setCenterModal((p) => ({ ...p, fiscalTaxCondition: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 text-xs font-semibold focus:outline-none focus:border-[#e84b73]"
                    >
                      <option value="Responsable Inscripto">Responsable Inscripto</option>
                      <option value="Monotributo">Monotributo</option>
                      <option value="Exento">Exento</option>
                      <option value="Consumidor Final">Consumidor Final</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Razón Social Fiscal
                    </label>
                    <input
                      type="text"
                      value={centerModal.fiscalLegalName}
                      disabled={centerModal.inheritsFiscalFromOrg}
                      onChange={(e) =>
                        setCenterModal((p) => ({ ...p, fiscalLegalName: e.target.value }))
                      }
                      placeholder="Razón social facturación"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 text-xs focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Domicilio Fiscal
                    </label>
                    <input
                      type="text"
                      value={centerModal.fiscalAddress}
                      disabled={centerModal.inheritsFiscalFromOrg}
                      onChange={(e) =>
                        setCenterModal((p) => ({ ...p, fiscalAddress: e.target.value }))
                      }
                      placeholder="Domicilio fiscal"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 text-xs focus:outline-none focus:border-[#e84b73]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={centerModal.active}
                    onChange={(e) => setCenterModal((p) => ({ ...p, active: e.target.checked }))}
                    className="rounded border-slate-300 text-[#e84b73] focus:ring-[#e84b73]"
                  />
                  <span>Concesión activa</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={centerModal.isDefault}
                    onChange={(e) => setCenterModal((p) => ({ ...p, isDefault: e.target.checked }))}
                    className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Marcar como concesión principal</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCenterModal((p) => ({ ...p, isOpen: false }))}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={centerModal.saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {centerModal.saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Guardar Concesión</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
