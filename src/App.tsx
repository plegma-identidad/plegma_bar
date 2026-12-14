import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Eye, Globe, Loader2, LogOut, Menu, ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CenterProvider, useCenters } from './context/CenterContext';
import { AppProvider, useApp } from './context/AppContext';
import { LoginView } from './components/LoginView';
import { PasswordChangeView } from './components/PasswordChangeView';
import { CenterSelectorView } from './components/CenterSelectorView';
import { MultiCenterMonitorView } from './components/centers/MultiCenterMonitorView';
import { StockTransfersView } from './components/centers/StockTransfersView';
import { getModuleCenterScope, isAppModuleKey } from './data/appModules';
import plegmaLogo from './assets/logo-plegma.png';
import { Navbar } from './components/Navbar';
import { KanbanBoard } from './components/KanbanBoard';
import { ProviderSheet } from './components/ProviderSheet';
import { StockCountModal } from './components/StockCountModal';
import { OrderReviewModal } from './components/OrderReviewModal';
import { OrderDocumentModal } from './components/OrderDocumentModal';
import { GoodsReceptionModal } from './components/GoodsReceptionModal';
import { OrderInbox } from './components/OrderInbox';
import { ItemMasterView } from './components/ItemMasterView';
import { PurchasingDashboard } from './components/PurchasingDashboard';
import { SettingsModal } from './components/SettingsModal';
import { AuditLogModal } from './components/AuditLogModal';
import { ProviderEditModal } from './components/ProviderEditModal';
import { MaestrosView } from './components/MaestrosView';
import { EmployeeMasterView } from './components/EmployeeMasterView';
import { ClockView } from './components/ClockView';
import { AdvancesConsumptionsView } from './components/AdvancesConsumptionsView';
import { PayrunsView } from './components/PayrunsView';
import { MobileHomeView } from './components/MobileHomeView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Toast } from './components/ui/Toast';
import { OfflineSyncBanner } from './components/ui/OfflineSyncBanner';
import { CurrentAccountView } from './components/CurrentAccountView';
import { CashControlView } from './components/CashControlView';
import { ReservationsView } from './components/ReservationsView';
import { SalesConfigView } from './components/SalesConfigView';
import { OrdersView } from './components/OrdersView';
import { ComandasPosView } from './components/ComandasPosView';
import { SaleProductsView } from './components/sales/SaleProductsView';
import { CombosView } from './components/combos/CombosView';
import { ProductionsView } from './components/productions/ProductionsView';
import { ExpensesView } from './components/expenses/ExpensesView';
import { KitchenDisplayView } from './components/kitchen/KitchenDisplayView';
import { useIsMobile } from './hooks/useIsMobile';
import { AppModuleKey, Provider, Order, StockCount } from './types';

function MainLayout() {
  const { providers, orders, branding, setActiveModuleKey, showToast } = useApp();
  const { appUser, canViewModule, getModuleAccess, firstAccessibleModule, refreshProfile, logout } = useAuth();
  const { isConsolidatedView, accessibleCenters, activeCenterId, activeModuleCenterScope, setActiveModuleCenterScope } = useCenters();
  const isMobile = useIsMobile(768);
  const isSidebar = branding?.navigationStyle === 'sidebar';

  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (activeCenterId === 'ALL' && canViewModule('monitor_multicentro')) {
      return 'monitor_multicentro';
    }
    if (window.innerWidth < 768) return 'mobile_home';
    return firstAccessibleModule || 'kanban';
  });

  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [selectedProviderForSheet, setSelectedProviderForSheet] = useState<Provider | null>(null);
  const [stockCountProvider, setStockCountProvider] = useState<Provider | null>(null);
  const [orderReviewProvider, setOrderReviewProvider] = useState<Provider | null>(null);
  const [orderToEdit, setOrderToEdit] = useState<Order | null>(null);
  const [activeOrderForDocument, setActiveOrderForDocument] = useState<Order | null>(null);
  const [receivingOrder, setReceivingOrder] = useState<Order | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<Provider | null | 'new'>(null);

  const [maestrosSubTab, setMaestrosSubTab] = useState<
    'clientes' | 'proveedores' | 'usuarios' | 'centros' | 'categorias' | 'depositos' | 'cuentas' | 'branding' | null
  >(null);

  const [rrhhSubTab, setRrhhSubTab] = useState<
    'empleados' | 'marcacion' | 'adelantos' | 'liquidaciones' | null
  >('empleados');

  const resolveCurrentModuleKey = (): AppModuleKey | null => {
    if (currentTab === 'mobile_home') return null;
    if (currentTab === 'maestros') {
      const candidate = maestrosSubTab ? `maestros-${maestrosSubTab}` : null;
      return candidate && isAppModuleKey(candidate) ? candidate : null;
    }
    if (currentTab === 'recursos_humanos') {
      const candidate = `rrhh-${rrhhSubTab || 'empleados'}`;
      return isAppModuleKey(candidate) ? candidate : null;
    }
    return isAppModuleKey(currentTab) ? currentTab : null;
  };

  const applyModuleNavigation = (tabId: string) => {
    if (tabId.startsWith('maestros-')) {
      const sub = tabId.replace('maestros-', '') as any;
      setMaestrosSubTab(sub);
      setCurrentTab('maestros');
    } else if (tabId.startsWith('rrhh-')) {
      const sub = tabId.replace('rrhh-', '') as any;
      setRrhhSubTab(sub);
      setCurrentTab('recursos_humanos');
    } else {
      if (tabId === 'maestros') {
        setMaestrosSubTab(null);
      } else if (tabId === 'recursos_humanos') {
        const firstRrhh = (['empleados', 'marcacion', 'adelantos', 'liquidaciones'] as const).find(
          (sub) => canViewModule(`rrhh-${sub}`)
        );
        setRrhhSubTab(firstRrhh || 'empleados');
      }
      setCurrentTab(tabId as any);
    }
  };

  const handleNavigateTab = (tabId: string) => {
    if (tabId === 'mobile_home' || tabId === 'maestros') {
      applyModuleNavigation(tabId);
      return;
    }

    if (isAppModuleKey(tabId) && !canViewModule(tabId)) {
      showToast('No tenés permiso para acceder a esta visualización.', 'warning');
      return;
    }

    applyModuleNavigation(tabId);
  };

  const activeModuleKey = resolveCurrentModuleKey();
  const activeModuleLevel = activeModuleKey ? getModuleAccess(activeModuleKey) : null;

  // Sincronizar módulo activo con AppContext y con CenterContext (para habilitar/ocultar "Todas las Concesiones")
  useEffect(() => {
    setActiveModuleKey(activeModuleKey);
    setActiveModuleCenterScope(getModuleCenterScope(activeModuleKey));
  }, [activeModuleKey, setActiveModuleKey, setActiveModuleCenterScope]);

  // Redirigir automáticamente si la vista actual no está habilitada para el perfil del usuario
  useEffect(() => {
    if (currentTab === 'mobile_home') return;
    if (!firstAccessibleModule) return;

    const currentKey = resolveCurrentModuleKey();
    if (currentKey && !canViewModule(currentKey)) {
      applyModuleNavigation(firstAccessibleModule);
    } else if (currentTab === 'maestros' && !maestrosSubTab) {
      const hasAnyMaestro = (
        [
          'maestros-clientes',
          'maestros-proveedores',
          'maestros-usuarios',
          'maestros-centros',
          'maestros-depositos',
          'maestros-cuentas',
          'maestros-branding',
        ] as AppModuleKey[]
      ).some((k) => canViewModule(k));
      if (!hasAnyMaestro) {
        applyModuleNavigation(firstAccessibleModule);
      }
    }
  }, [currentTab, maestrosSubTab, rrhhSubTab, firstAccessibleModule, canViewModule]);

  // Quick Action Handlers from Kanban
  const handleSelectProvider = (provider: Provider) => {
    setSelectedProviderForSheet(provider);
  };

  const handleStartStockCount = (provider: Provider) => {
    setSelectedProviderForSheet(null);
    setStockCountProvider(provider);
  };

  const handleStartOrderReview = (provider: Provider) => {
    setSelectedProviderForSheet(null);
    setOrderToEdit(null);
    setOrderReviewProvider(provider);
  };

  const handleEditOrder = (provider: Provider, order: Order) => {
    setSelectedProviderForSheet(null);
    setOrderToEdit(order);
    setOrderReviewProvider(provider);
  };

  const handleReceiveGoods = (provider: Provider, specificOrder?: Order) => {
    setSelectedProviderForSheet(null);
    const targetOrd =
      specificOrder ||
      orders
        .filter((o) => o.providerId === provider.id && (o.status === 'Pendiente de entrega' || o.status === 'Pedido confirmado'))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

    if (targetOrd) {
      setReceivingOrder(targetOrd);
    } else {
      alert('No existe un pedido pendiente de recepción para este proveedor.');
    }
  };

  const handleRecordPayment = (provider: Provider, specificOrder?: Order) => {
    setSelectedProviderForSheet(null);
    setCurrentTab('inbox');
  };

  const handleProceedFromCountToOrder = (count: StockCount) => {
    setStockCountProvider(null);
    const prov = providers.find((p) => p.id === count.providerId);
    if (prov) {
      setOrderToEdit(null);
      setOrderReviewProvider(prov);
    }
  };

  const handleOrderConfirmed = (newOrder: Order) => {
    setOrderReviewProvider(null);
    setOrderToEdit(null);
    setActiveOrderForDocument(newOrder);
  };

  return (
    <div
      id="app-root"
      style={{ backgroundColor: branding?.appBgHex || '#f8fafc' }}
      className={`min-h-screen w-full overflow-x-hidden font-sans text-slate-900 flex ${isSidebar ? 'flex-col md:flex-row' : 'flex-col'} antialiased transition-colors`}
    >
      {/* Top Navbar or Sidebar */}
      <div className="print:hidden contents">
        <Navbar
          currentTab={currentTab}
          setCurrentTab={handleNavigateTab}
          onOpenSettings={() => setIsSettingsOpen(true)}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          maestrosSubTab={maestrosSubTab}
          rrhhSubTab={rrhhSubTab}
        />
      </div>

      {/* Main Container View Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 lg:p-8 space-y-6 overflow-x-hidden pb-20 md:pb-6 print:hidden">
        {/* Banner de Conectividad / Lote Offline (visible solo sin internet o con cambios preguardados) */}
        {currentTab !== 'monitor_cocina' && (
          <OfflineSyncBanner />
        )}

        {/* Banner Vista Consolidada Multi-Centro */}
        {isConsolidatedView && (
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-xs font-medium shadow-xs">
            <Globe className="w-4 h-4 text-[#ff7096] shrink-0" />
            <span>
              <strong className="text-white">Vista Consolidada ({accessibleCenters.length} concesiones):</strong> estás visualizando métricas consolidadas de toda la razón social.
            </span>
          </div>
        )}

        {/* Banner Catálogo Compartido en módulos globales */}
        {!isConsolidatedView && activeModuleCenterScope === 'global' && accessibleCenters.length > 1 && (
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-medium">
            <Globe className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Catálogo compartido (Razón Social):</strong> los cambios que realices en esta pantalla aplican a todas las concesiones.
            </span>
          </div>
        )}

        {/* Banner Solo Lectura cuando el permiso efectivo de la vista es 'view' */}
        {activeModuleLevel === 'view' && (
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold">
            <Eye className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              <strong>Modo Solo Lectura:</strong> tu perfil permite visualizar esta pantalla pero no realizar modificaciones.
            </span>
          </div>
        )}

        {/* Estado vacío si el usuario no tiene ninguna visualización habilitada */}
        {!firstAccessibleModule ? (
          <div className="max-w-md mx-auto mt-16 bg-white rounded-2xl border border-slate-200 p-8 shadow-sm text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#e84b73] flex items-center justify-center mx-auto border border-rose-100">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-slate-900">Sin visualizaciones asignadas</h2>
              <p className="text-xs text-slate-500">
                Tu usuario ({appUser?.email}) no tiene pantallas habilitadas en su perfil actual. Contactá a un administrador para asignar un perfil o permisos.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => refreshProfile()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                <span>Reintentar</span>
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e84b73] hover:bg-[#d83c65] text-white text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* Mobile Sub-module Back Header Button */}
        {isMobile && currentTab !== 'mobile_home' && (
          <div className="md:hidden flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setCurrentTab('mobile_home')}
              className="flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 py-1.5 px-3 bg-rose-50 rounded-xl border border-rose-200 transition cursor-pointer"
            >
              <span>← Inicio</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 py-1.5 px-3 bg-white rounded-xl border border-slate-200 shadow-2xs transition cursor-pointer"
            >
              <Menu className="w-3.5 h-3.5 text-[#e84b73]" />
              <span>Módulos</span>
            </button>
          </div>
        )}

        {currentTab === 'mobile_home' && (
          <MobileHomeView
            onNavigateTab={handleNavigateTab}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {currentTab === 'kanban' && (
          <KanbanBoard
            onSelectProvider={handleSelectProvider}
            onStartStockCount={handleStartStockCount}
            onStartOrderReview={handleStartOrderReview}
            onEditOrder={handleEditOrder}
            onReceiveGoods={handleReceiveGoods}
            onRecordPayment={handleRecordPayment}
            onNewProvider={() => setEditingProvider('new')}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {currentTab === 'inbox' && (
          <OrderInbox
            onViewOrderDocument={(orderId) => {
              const ord = orders.find((o) => o.id === orderId);
              if (ord) setActiveOrderForDocument(ord);
            }}
            onEditOrder={handleEditOrder}
            onReceiveGoods={(prov, ord) => setReceivingOrder(ord)}
            onRecordPayment={(ord) => {
              // Direct payment inside inbox
            }}
            onNewOrder={(prov) => {
              setOrderToEdit(null);
              setOrderReviewProvider(prov);
            }}
          />
        )}

        {currentTab === 'gastos' && <ExpensesView />}

        {currentTab === 'items' && <ItemMasterView />}

        {currentTab === 'traslados' && <StockTransfersView />}

        {currentTab === 'producciones' && <ProductionsView />}

        {currentTab === 'ventas_carta' && <SaleProductsView />}

        {currentTab === 'ventas_combos' && <CombosView />}

        {currentTab === 'ventas_cc' && <CurrentAccountView />}

        {currentTab === 'ventas_caja' && <CashControlView />}

        {currentTab === 'ventas_reservas' && <ReservationsView />}

        {currentTab === 'sales_config' && <SalesConfigView />}

        {currentTab === 'ventas_pedidos' && (
          <ComandasPosView onNavigateToKds={() => setCurrentTab('cocina_kds')} />
        )}

        {currentTab === 'cocina_kds' && (
          <KitchenDisplayView onNavigateToPos={() => setCurrentTab('ventas_pedidos')} />
        )}

        {currentTab === 'monitor_multicentro' && (
          <MultiCenterMonitorView
            onEnterCenter={(_centerId, targetTab) => handleNavigateTab(targetTab || 'kanban')}
          />
        )}

        {currentTab === 'dashboard' && <PurchasingDashboard />}

        {currentTab === 'audit' && <AuditLogModal />}

        {currentTab === 'recursos_humanos' && (
          <>
            {(!rrhhSubTab || rrhhSubTab === 'empleados') && <EmployeeMasterView />}
            {rrhhSubTab === 'marcacion' && <ClockView />}
            {rrhhSubTab === 'adelantos' && <AdvancesConsumptionsView />}
            {rrhhSubTab === 'liquidaciones' && <PayrunsView />}
          </>
        )}

        {currentTab === 'maestros' && (
          <MaestrosView
            onNavigateToItems={() => setCurrentTab('items')}
            onOpenNewProvider={() => setEditingProvider('new')}
            initialSubView={maestrosSubTab}
          />
        )}
          </>
        )}
      </main>

      {/* MODAL 1: Provider Sheet (Ficha Operativa del Proveedor) */}
      {selectedProviderForSheet && (
        <ProviderSheet
          provider={selectedProviderForSheet}
          onClose={() => setSelectedProviderForSheet(null)}
          onStartStockCount={() => handleStartStockCount(selectedProviderForSheet)}
          onStartOrderReview={() => handleStartOrderReview(selectedProviderForSheet)}
          onEditOrder={(ord) => handleEditOrder(selectedProviderForSheet, ord)}
          onReceiveGoods={() => handleReceiveGoods(selectedProviderForSheet)}
          onRecordPayment={() => handleRecordPayment(selectedProviderForSheet)}
          onViewOrderDocument={(orderId) => {
            const ord = orders.find((o) => o.id === orderId);
            if (ord) setActiveOrderForDocument(ord);
          }}
        />
      )}

      {/* MODAL 2: Streamlined Stock Count Screen */}
      {stockCountProvider && (
        <StockCountModal
          provider={stockCountProvider}
          onClose={() => setStockCountProvider(null)}
          onProceedToOrder={handleProceedFromCountToOrder}
        />
      )}

      {/* MODAL 3: Order Review & Confirmation (Create or Edit Confirmed Order) */}
      {orderReviewProvider && (
        <OrderReviewModal
          provider={orderReviewProvider}
          orderToEdit={orderToEdit}
          onClose={() => {
            setOrderReviewProvider(null);
            setOrderToEdit(null);
          }}
          onOrderConfirmed={handleOrderConfirmed}
        />
      )}

      {/* MODAL 4: Order Printable PDF / Image Preview Document */}
      {activeOrderForDocument && (
        <OrderDocumentModal
          order={activeOrderForDocument}
          onClose={() => setActiveOrderForDocument(null)}
        />
      )}

      {/* MODAL 5: Goods Reception (Ingreso de Mercadería) */}
      {receivingOrder && (
        <GoodsReceptionModal
          order={receivingOrder}
          onClose={() => setReceivingOrder(null)}
        />
      )}

      {/* MODAL 6: Settings (Horarios de Recepción) */}
      {isSettingsOpen && <SettingsModal onClose={() => setIsSettingsOpen(false)} />}

      {/* MODAL 7: Provider Creation / Edit */}
      {editingProvider && (
        <ProviderEditModal
          providerToEdit={editingProvider === 'new' ? null : editingProvider}
          onClose={() => setEditingProvider(null)}
        />
      )}

      {/* Global Toast Notifications */}
      <Toast />

      {/* Fixed Mobile Bottom Navigation Bar + Full Modules Drawer */}
      <MobileBottomNav
        currentTab={currentTab}
        activeModuleKey={activeModuleKey}
        onNavigateTab={handleNavigateTab}
        isMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        onCloseMenu={() => setIsMobileMenuOpen(false)}
      />
    </div>
  );
}

function CenterGate() {
  const { appUser } = useAuth();
  const { isLoadingCenters, needsCenterSelection, accessibleCenters } = useCenters();

  if (!appUser) {
    return null;
  }

  if (isLoadingCenters) {
    return (
      <div className="min-h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center gap-5 px-4">
        <img
          src={plegmaLogo}
          alt="PLEGMA"
          className="h-14 w-auto object-contain select-none"
          draggable={false}
        />
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#e84b73]" />
          <span>Cargando concesiones...</span>
        </div>
      </div>
    );
  }

  if (needsCenterSelection || accessibleCenters.length === 0) {
    return <CenterSelectorView />;
  }

  return (
    <motion.div
      key="auth-app"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="min-h-screen w-full"
    >
      <AppProvider>
        <MainLayout />
      </AppProvider>
    </motion.div>
  );
}

function AuthGate() {
  const { session, appUser, isInitializing, isPasswordRecovery } = useAuth();

  if (isInitializing) {
    return (
      <motion.div
        key="auth-loading"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25 }}
        className="min-h-screen w-full bg-[#f8fafc] flex flex-col items-center justify-center gap-5 px-4"
      >
        <img
          src={plegmaLogo}
          alt="PLEGMA"
          className="h-14 w-auto object-contain select-none"
          draggable={false}
        />
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#e84b73]" />
          <span>Verificando sesión...</span>
        </div>
      </motion.div>
    );
  }

  if (!session || !appUser) {
    return <LoginView key="auth-login" />;
  }

  if (isPasswordRecovery || appUser.mustChangePassword) {
    return (
      <PasswordChangeView
        key="auth-password-change"
        mode={isPasswordRecovery ? 'recovery' : 'first-login'}
      />
    );
  }

  return (
    <CenterProvider key={`auth-centers-${appUser.id}`}>
      <CenterGate />
    </CenterProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
