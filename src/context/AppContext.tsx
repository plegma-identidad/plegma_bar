import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useCenters } from './CenterContext';
import {
  Provider,
  Item,
  ProviderItemRelation,
  Order,
  StockCount,
  ReceptionHoursConfig,
  PriceHistoryEntry,
  ExpenseRecord,
  AuditLog,
  ProcessState,
  UserRole,
  AppModuleKey,
  DayOfWeek,
  UserPermissions,
  AppUser,
  BrandingConfig,
  Employee,
  HourlyRateLog,
  ClockRecord,
  EmployeeConsumption,
  EmployeeAdvance,
  Payrun,
  PayrunEmployeeDetail,
  PayrunEmployeeCenterBreakdown,
  PayrunDeduction,
  ToastType,
  ToastNotification,
  CashShift,
  CashLine,
  CashMovement,
  MasterCashBox,
  OperativeCashBox,
  TurnoType,
  CashWithdrawalPayload,
  ReservationStatus,
  RestaurantTable,
  Reservation,
  ReservationLog,
  SiteConfig,
  RestaurantTableConfig,
  SaleTypeConfig,
  OrderStatus,
  SaleOrderItem,
  OrderBillingInfo,
  SaleOrder,
  ProductOptionGroup,
  ProductOption,
  ConfigOption,
  CurrentAccountMovement,
  Receipt,
  Client,
  SaleProduct,
  ProductionProduct,
  Combo,
  CenterRecipeSubstitution,
} from '../types';
import { configService } from '../services/configService';
import { providersService } from '../services/providersService';
import { itemsService } from '../services/itemsService';
import { clientsService } from '../services/clientsService';
import { posConfigService } from '../services/posConfigService';
import { employeesService } from '../services/employeesService';
import { offlineSyncService, isLikelyNetworkError } from '../services/offlineSyncService';
import { usersService } from '../services/usersService';
import { saleOrdersService } from '../services/saleOrdersService';
import { cashService } from '../services/cashService';
import { currentAccountService } from '../services/currentAccountService';
import { auditLogsService } from '../services/auditLogsService';
import { saleProductsService } from '../services/saleProductsService';
import { productionsService } from '../services/productionsService';
import { combosService } from '../services/combosService';
import { storageService } from '../services/storageService';
import { purchaseOrdersService } from '../services/purchaseOrdersService';
import { expensesService } from '../services/expensesService';
import { kitchenService } from '../services/kitchenService';
import { centerMastersService, AllMasterExtensionsSnapshot } from '../services/centerMastersService';
import {
  centerRecipeSubstitutionsService,
  resolveEffectiveProductionForCenter,
  resolveEffectiveSaleProductForCenter,
} from '../services/centerRecipeSubstitutionsService';
import {
  INITIAL_PROVIDERS,
  INITIAL_ITEMS,
  INITIAL_PROVIDER_ITEMS,
  INITIAL_ORDERS,
  INITIAL_RECEPTION_HOURS,
  INITIAL_PRICE_HISTORY,
  INITIAL_AUDIT_LOGS,
  INITIAL_EMPLOYEES,
  INITIAL_CLOCK_RECORDS,
  INITIAL_EMPLOYEE_ADVANCES,
  INITIAL_PAYRUNS,
  DEFAULT_POSITIONS,
  DEFAULT_PROFILES,
  INITIAL_ITEM_CATEGORIES,
  INITIAL_ITEM_SUBCATEGORIES,
  INITIAL_ITEM_UNITS,
  INITIAL_EMPLOYEE_CONSUMPTIONS,
} from '../data/initialData';
import {
  INITIAL_MASTER_CASH_BOXES,
  INITIAL_CASH_SHIFTS,
  INITIAL_CASH_LINES,
  INITIAL_CASH_MOVEMENTS,
} from '../data/cashData';
import {
  INITIAL_RESTAURANT_TABLES,
  INITIAL_RESERVATIONS,
} from '../data/reservationData';
import {
  INITIAL_SITE_CONFIGS,
  INITIAL_TABLE_CONFIGS,
  INITIAL_SALE_TYPE_CONFIGS,
} from '../data/salesConfigData';
import {
  INITIAL_SALE_ORDERS,
  SALE_PRODUCT_CATALOG,
  INITIAL_OPTION_GROUPS,
} from '../data/ordersData';
import {
  INITIAL_CC_CLIENTS,
  INITIAL_CC_MOVEMENTS,
  INITIAL_RECEIPTS,
} from '../data/currentAccountData';

const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, UserPermissions> = {
  admin: {
    canCreate: true,
    canEdit: true,
    canDelete: true,
    canInlineCreate: true,
    canApprovePayment: true,
    canManageUsers: true,
  },
  compras: {
    canCreate: true,
    canEdit: true,
    canDelete: false,
    canInlineCreate: true,
    canApprovePayment: false,
    canManageUsers: false,
  },
  recepcion: {
    canCreate: true,
    canEdit: false,
    canDelete: false,
    canInlineCreate: false,
    canApprovePayment: false,
    canManageUsers: false,
  },
  caja: {
    canCreate: false,
    canEdit: true,
    canDelete: false,
    canInlineCreate: false,
    canApprovePayment: true,
    canManageUsers: false,
  },
};

interface AppContextType {
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  users: AppUser[];
  addUser: (user: AppUser) => void;
  updateUser: (user: AppUser) => void;
  deleteUser: (userId: string) => void;
  updateUserCustomPermissions: (userId: string, perms: Partial<UserPermissions>) => void;
  activeUserId: string;
  setActiveUserId: (id: string) => void;
  rolePermissions: Record<UserRole, UserPermissions>;
  activeModuleKey: AppModuleKey | null;
  setActiveModuleKey: (moduleKey: AppModuleKey | null) => void;
  hasPermission: (permission: keyof UserPermissions) => boolean;
  updateRolePermissions: (role: UserRole, newPerms: Partial<UserPermissions>) => void;
  providers: Provider[];
  allProviders: Provider[];
  addProvider: (provider: Provider) => Promise<Provider | null>;
  updateProvider: (provider: Provider) => Promise<Provider | null>;
  deleteProvider: (providerId: string) => Promise<boolean>;
  clients: Client[];
  addOrUpdateClient: (client: Client) => Promise<void>;
  deleteClient: (clientId: string) => Promise<void>;
  items: Item[];
  allItems: Item[];
  allProductionProducts: ProductionProduct[];
  allSaleProducts: SaleProduct[];
  allCombos: Combo[];
  masterExtensions: AllMasterExtensionsSnapshot;
  refreshMasterExtensions: () => Promise<void>;
  recipeSubstitutions: CenterRecipeSubstitution[];
  recipeSubstitutionsMissingTable: boolean;
  refreshRecipeSubstitutions: () => Promise<void>;
  deleteItem: (itemId: string) => void;
  providerItems: ProviderItemRelation[];
  orders: Order[];
  stockCounts: StockCount[];
  receptionHours: ReceptionHoursConfig;
  priceHistory: PriceHistoryEntry[];
  expenses: ExpenseRecord[];
  auditLogs: AuditLog[];
  branding: BrandingConfig;
  updateBranding: (newConfig: Partial<BrandingConfig>) => void;
  itemCategories: ConfigOption[];
  itemSubcategories: ConfigOption[];
  itemUnits: ConfigOption[];
  clientDestinations: ConfigOption[];
  orderQuickNotes: ConfigOption[];
  kitchens: ConfigOption[];
  setItemCategories: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setItemSubcategories: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setItemUnits: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setClientDestinations: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setOrderQuickNotes: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setKitchens: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  employees: Employee[];
  addOrUpdateEmployee: (emp: Employee) => void;
  toggleEmployeeStatus: (employeeId: string) => void;
  addHourlyRateLog: (employeeId: string, newRate: number, notes?: string) => void;
  specialHoursPercentage: number;
  updateSpecialHoursPercentage: (percentage: number) => void;
  clockRecords: ClockRecord[];
  allClockRecords: ClockRecord[];
  clockIn: (dni: string) => { success: boolean; message: string; record?: ClockRecord };
  clockOut: (dni: string) => { success: boolean; message: string; record?: ClockRecord };
  correctClockRecord: (id: string, checkIn: string, checkOut: string, reason: string) => void;
  voidClockRecord: (id: string, reason: string) => void;
  deleteClockRecord: (id: string) => void;
  employeeConsumptions: EmployeeConsumption[];
  addEmployeeConsumptionFromReceipt: (consumption: EmployeeConsumption) => void;
  employeeAdvances: EmployeeAdvance[];
  addOrUpdateAdvance: (adv: EmployeeAdvance) => void;
  voidAdvance: (advanceId: string) => void;
  payruns: Payrun[];
  createPayrun: (startDate: string, endDate: string, periodName?: string) => { success: boolean; message: string; payrun?: Payrun };
  markEmployeePaid: (payrunId: string, employeeId: string, paymentMethod: string, cashRegister: string) => void;
  unmarkEmployeePaid: (payrunId: string, employeeId: string) => void;
  voidPayrun: (payrunId: string) => void;

  // Cash Control
  cashShifts: CashShift[];
  cashLines: CashLine[];
  cashMovements: CashMovement[];
  masterCashBoxes: MasterCashBox[];
  operativeCashBoxes: OperativeCashBox[];
  openCashShift: (shift: TurnoType, initialLines?: { boxType: string; initialAmount: number }[], notes?: string) => Promise<{ success: boolean; message: string; shift?: CashShift }>;
  addCashLine: (shiftId: string, boxType: string, initialAmount: number) => Promise<{ success: boolean; message: string; line?: CashLine }>;
  recordCashMovement: (movement: Omit<CashMovement, 'id' | 'dateTime' | 'userId' | 'userName'>) => Promise<void>;
  withdrawCashToMaster: (payload: CashWithdrawalPayload) => Promise<{ success: boolean; message: string }>;
  transferCashBetweenLines: (payload: { sourceLineId: string; targetLineId: string; amount: number; notes?: string }) => Promise<{ success: boolean; message: string }>;
  closeCashLine: (lineId: string, realAmount: number, differenceNotes?: string) => Promise<{ success: boolean; message: string }>;
  closeCashShift: (shiftId: string) => Promise<{ success: boolean; message: string }>;
  closeCashShiftBlind: (
    shiftId: string,
    declaredLines: { lineId: string; realAmount: number; notes?: string }[],
    shiftClosingNotes?: string
  ) => Promise<{ success: boolean; message: string; totalDifference?: number }>;
  reconcileCashShift: (shiftId: string) => Promise<{ success: boolean; message: string }>;
  voidCashShift: (shiftId: string, reason: string) => Promise<{ success: boolean; message: string }>;
  addOrUpdateOperativeCashBox: (box: Partial<OperativeCashBox>) => Promise<{ success: boolean; message: string; box?: OperativeCashBox }>;
  toggleOperativeCashBoxActive: (id: string, active: boolean) => Promise<{ success: boolean; message: string }>;
  deleteOperativeCashBox: (id: string) => Promise<{ success: boolean; message: string }>;
  addOrUpdateMasterCashBox: (box: Partial<MasterCashBox>) => Promise<{ success: boolean; message: string; box?: MasterCashBox }>;
  toggleMasterCashBoxActive: (id: string, active: boolean) => Promise<{ success: boolean; message: string }>;
  deleteMasterCashBox: (id: string) => Promise<{ success: boolean; message: string }>;

  // Reservations Control
  restaurantTables: RestaurantTable[];
  reservations: Reservation[];
  addReservation: (data: Omit<Reservation, 'id' | 'createdAt' | 'createdByUserId' | 'createdByUserName' | 'status'>) => { success: boolean; message: string; reservation?: Reservation };
  updateReservation: (reservation: Reservation) => { success: boolean; message: string };
  cancelReservation: (reservationId: string, cancelReason: string) => { success: boolean; message: string };
  markReservationFulfilled: (reservationId: string, okNotes?: string) => { success: boolean; message: string };
  checkOverbooking: (tableId: string, dateTime: string, excludeReservationId?: string) => boolean;

  // Sales Configuration (Mesas, Tipos de Venta, Sitios)
  siteConfigs: SiteConfig[];
  tableConfigs: RestaurantTableConfig[];
  saleTypeConfigs: SaleTypeConfig[];
  addSiteConfig: (site: Omit<SiteConfig, 'id'>) => { success: boolean; message: string };
  updateSiteConfig: (site: SiteConfig) => { success: boolean; message: string };
  toggleSiteStatus: (siteId: string) => { success: boolean; message: string };
  deleteSiteConfig: (siteId: string) => { success: boolean; message: string };
  addTableConfig: (table: Omit<RestaurantTableConfig, 'id' | 'isFree'>) => { success: boolean; message: string };
  updateTableConfig: (table: RestaurantTableConfig) => { success: boolean; message: string };
  toggleTableStatus: (tableId: string) => { success: boolean; message: string };
  toggleTableFree: (tableId: string) => { success: boolean; message: string };
  deleteTableConfig: (tableId: string) => { success: boolean; message: string };
  addSaleTypeConfig: (st: Omit<SaleTypeConfig, 'id'>) => { success: boolean; message: string };
  updateSaleTypeConfig: (st: SaleTypeConfig) => { success: boolean; message: string };
  toggleSaleTypeStatus: (stId: string) => { success: boolean; message: string };
  deleteSaleTypeConfig: (stId: string) => { success: boolean; message: string };

  // Sale Orders (Pedidos y Ventas)
  saleOrders: SaleOrder[];
  refreshSaleOrders: () => Promise<void>;
  createSaleOrder: (data: Omit<SaleOrder, 'id' | 'orderNumber' | 'createdAt' | 'status' | 'createdByUserId' | 'createdByUserName' | 't1CreatedAt'>) => Promise<{ success: boolean; message: string; order?: SaleOrder }>;
  updateSaleOrder: (order: SaleOrder) => Promise<{ success: boolean; message: string }>;
  generateComandaPDF: (orderId: string) => Promise<{ success: boolean; message: string; pdfUrl?: string }>;
  updateSaleOrderStatus: (orderId: string, status: OrderStatus) => Promise<{ success: boolean; message: string }>;
  processOrderBilling: (orderId: string, billing: Omit<OrderBillingInfo, 'billedAt' | 'ticketNumber'>) => Promise<{ success: boolean; message: string; ticketNumber?: string }>;
  cancelSaleOrder: (orderId: string, reason?: string) => Promise<{ success: boolean; message: string }>;

  // Grupos de Opciones y Modificadores (Comandas v2.0)
  productOptionGroups: ProductOptionGroup[];
  addProductOptionGroup: (group: ProductOptionGroup) => { success: boolean; message: string };
  addOptionToGroup: (groupId: string, option: ProductOption) => { success: boolean; message: string };
  deleteOptionFromGroup: (groupId: string, optionId: string) => { success: boolean; message: string };
  toggleOptionGroupActive: (groupId: string) => { success: boolean; message: string };
  toggleGroupSelectionType: (groupId: string) => { success: boolean; message: string };

  // Productos de Venta (Carta) y Producciones
  saleProducts: SaleProduct[];
  productionProducts: ProductionProduct[];
  addOrUpdateSaleProduct: (product: Partial<SaleProduct>) => Promise<{ success: boolean; message: string; product?: SaleProduct }>;
  deleteSaleProduct: (productId: string) => Promise<{ success: boolean; message: string }>;
  toggleSaleProductActive: (productId: string) => Promise<{ success: boolean; message: string }>;
  duplicateSaleProduct: (productId: string) => Promise<{ success: boolean; message: string; product?: SaleProduct }>;
  addOrUpdateProductionProduct: (product: Partial<ProductionProduct>) => Promise<{ success: boolean; message: string; product?: ProductionProduct }>;
  deleteProductionProduct: (productId: string) => Promise<{ success: boolean; message: string }>;
  toggleProductionProductActive: (productId: string) => Promise<{ success: boolean; message: string }>;
  duplicateProductionProduct: (productId: string) => Promise<{ success: boolean; message: string; product?: ProductionProduct }>;

  // Combos (Ventas > Combos)
  combos: Combo[];
  addOrUpdateCombo: (combo: Partial<Combo>) => Promise<{ success: boolean; message: string; combo?: Combo }>;
  deleteCombo: (comboId: string) => Promise<{ success: boolean; message: string }>;
  toggleComboActive: (comboId: string) => Promise<{ success: boolean; message: string }>;
  duplicateCombo: (comboId: string) => Promise<{ success: boolean; message: string; combo?: Combo }>;

  // Categorías y Subcategorías de Carta
  saleCategories: ConfigOption[];
  saleSubcategories: ConfigOption[];
  setSaleCategories: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setSaleSubcategories: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  saveSaleCategories: (action: React.SetStateAction<ConfigOption[]>) => Promise<void>;
  saveSaleSubcategories: (action: React.SetStateAction<ConfigOption[]>) => Promise<void>;

  // Opciones Configurables de Producción
  productionCategories: ConfigOption[];
  productionSubcategories: ConfigOption[];
  productionUnits: ConfigOption[];
  productionWarehouses: ConfigOption[];
  setProductionCategories: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setProductionSubcategories: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setProductionUnits: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  setProductionWarehouses: React.Dispatch<React.SetStateAction<ConfigOption[]>>;
  saveProductionCategories: (action: React.SetStateAction<ConfigOption[]>) => Promise<void>;
  saveProductionSubcategories: (action: React.SetStateAction<ConfigOption[]>) => Promise<void>;
  saveProductionUnits: (action: React.SetStateAction<ConfigOption[]>) => Promise<void>;
  saveProductionWarehouses: (action: React.SetStateAction<ConfigOption[]>) => Promise<void>;

  // Cuentas Corrientes State
  ccMovements: CurrentAccountMovement[];
  setCcMovements: React.Dispatch<React.SetStateAction<CurrentAccountMovement[]>>;
  ccReceipts: Receipt[];
  setCcReceipts: React.Dispatch<React.SetStateAction<Receipt[]>>;

  toast: ToastNotification | null;
  showToast: (message: string, type?: ToastType) => void;
  hideToast: () => void;

  // Actions
  getProviderState: (providerId: string) => ProcessState;
  getProviderActiveOrder: (providerId: string) => Order | undefined;
  getProviderActiveCount: (providerId: string) => StockCount | undefined;
  reorderProviderInDay: (providerId: string, day: DayOfWeek, direction: 'up' | 'down') => void;
  moveProviderToPosition: (
    draggedProviderId: string,
    sourceDay: DayOfWeek,
    targetDay: DayOfWeek,
    targetProviderId?: string
  ) => void;
  updateProviderDays: (providerId: string, orderDays: DayOfWeek[], deliveryDays: DayOfWeek[]) => void;

  // Stock Counts
  saveStockCount: (count: StockCount) => void;

  // Orders
  createOrder: (order: Order) => void;
  updateOrder: (order: Order) => Promise<void>;
  updateOrderStatus: (orderId: string, newStatus: ProcessState) => void;
  deleteOrder: (orderId: string) => Promise<void>;
  clearAllOrders: () => Promise<void>;

  // Reception
  receiveGoods: (
    orderId: string,
    receivedItems: { itemId: string; receivedQty: number; price?: number }[],
    notes: string,
    invoiceNumber: string,
    deliveryType: 'completa' | 'parcial',
    paymentStatus: Order['paymentStatus'],
    paymentDetails?: {
      amount: number;
      method: Order['paymentMethod'];
      account: string;
      receiptNumber?: string;
    }
  ) => void;

  // Payments
  recordPayment: (
    orderId: string,
    amount: number,
    method: NonNullable<Order['paymentMethod']>,
    account: string,
    receiptNumber?: string
  ) => void;

  // Items & Providers CRUD
  updateReceptionHours: (config: ReceptionHoursConfig) => void;
  addOrUpdateProvider: (provider: Provider) => Promise<Provider | null>;
  addOrUpdateItem: (
    item: Item,
    providerRelations?: Partial<ProviderItemRelation>[]
  ) => Promise<{ ok: boolean; item?: Item; error?: string }>;

  // Reset
  resetToDefaults: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'gastronomic_erp_state_clean_v1';

// Helper para obtener el timestamp local en formato YYYY-MM-DD HH:mm
const getLocalDatetimeString = () => {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Helper para obtener fecha local YYYY-MM-DD
const getLocalDateString = () => {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { appUser, getModuleAccess, canEditModule } = useAuth();
  const { activeCenterId, activeCenter, defaultCenterId, allCenters } = useCenters();

  const matchesActiveCenter = (recordCenterId?: string): boolean => {
    if (!activeCenterId || activeCenterId === 'ALL') return true;
    const effectiveRecordCenter = recordCenterId || defaultCenterId || undefined;
    return effectiveRecordCenter === activeCenterId;
  };

  const getEffectiveCenterMeta = () => {
    const cid =
      activeCenter?.id ||
      (activeCenterId && activeCenterId !== 'ALL' ? activeCenterId : null) ||
      defaultCenterId ||
      undefined;
    const cname =
      activeCenter?.name ||
      allCenters.find((c) => c.id === cid)?.name ||
      allCenters.find((c) => c.isDefault)?.name ||
      'Casa Central';
    return { centerId: cid, centerName: cname };
  };
  const [userRole, setUserRole] = useState<UserRole>(appUser?.role || 'admin');
  const [activeUserId, setActiveUserId] = useState<string>(appUser?.id || '');
  const [activeModuleKey, setActiveModuleKey] = useState<AppModuleKey | null>(null);
  const [users, setUsers] = useState<AppUser[]>(() => (appUser ? [appUser] : []));

  // Sincronizar usuario autenticado desde AuthContext
  useEffect(() => {
    if (appUser) {
      setActiveUserId(appUser.id);
      setUserRole(appUser.isSuperAdmin ? 'admin' : appUser.role || 'caja');
    }
  }, [appUser]);
  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, UserPermissions>>(DEFAULT_ROLE_PERMISSIONS);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [masterExtensions, setMasterExtensions] = useState<AllMasterExtensionsSnapshot>({
    itemExtensions: [],
    providerExtensions: [],
    productionExtensions: [],
    productOverrides: [],
    missingTables: [],
  });

  const [recipeSubstitutions, setRecipeSubstitutions] = useState<CenterRecipeSubstitution[]>([]);
  const [recipeSubstitutionsMissingTable, setRecipeSubstitutionsMissingTable] = useState(false);

  const refreshMasterExtensions = useCallback(async () => {
    const snap = await centerMastersService.getAllExtensions();
    setMasterExtensions(snap);
  }, []);

  const refreshRecipeSubstitutions = useCallback(async () => {
    const res = await centerRecipeSubstitutionsService.getAll();
    setRecipeSubstitutions(res.data);
    setRecipeSubstitutionsMissingTable(res.missingTable);
  }, []);
  const [providerItems, setProviderItems] = useState<ProviderItemRelation[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [allStockCounts, setAllStockCounts] = useState<StockCount[]>([]);
  const stockCounts = allStockCounts.filter((c) => matchesActiveCenter(c.centerId));
  const [receptionHours, setReceptionHours] = useState<ReceptionHoursConfig>(INITIAL_RECEPTION_HOURS);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryEntry[]>(INITIAL_PRICE_HISTORY);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [itemCategories, setItemCategories] = useState<ConfigOption[]>([]);
  const [itemSubcategories, setItemSubcategories] = useState<ConfigOption[]>([]);
  const [itemUnits, setItemUnits] = useState<ConfigOption[]>([]);
  const [saleCategories, setSaleCategories] = useState<ConfigOption[]>([]);
  const [saleSubcategories, setSaleSubcategories] = useState<ConfigOption[]>([]);
  const [productionCategories, setProductionCategories] = useState<ConfigOption[]>([]);
  const [productionSubcategories, setProductionSubcategories] = useState<ConfigOption[]>([]);
  const [productionUnits, setProductionUnits] = useState<ConfigOption[]>([]);
  const [productionWarehouses, setProductionWarehouses] = useState<ConfigOption[]>([]);
  const [clientDestinations, setClientDestinations] = useState<ConfigOption[]>([]);
  const DEFAULT_ORDER_QUICK_NOTES: ConfigOption[] = [
    { id: 'qnote-1', name: 'Sin sal', active: true },
    { id: 'qnote-2', name: 'Sin cebolla', active: true },
    { id: 'qnote-3', name: 'A punto', active: true },
    { id: 'qnote-4', name: 'Bien cocido', active: true },
    { id: 'qnote-5', name: 'Jugoso', active: true },
    { id: 'qnote-6', name: 'Salsa aparte', active: true },
    { id: 'qnote-7', name: 'Con hielo', active: true },
    { id: 'qnote-8', name: 'Sin hielo', active: true },
    { id: 'qnote-9', name: 'Para compartir', active: true },
    { id: 'qnote-10', name: 'Para llevar', active: true },
  ];
  const [orderQuickNotes, setOrderQuickNotes] = useState<ConfigOption[]>(DEFAULT_ORDER_QUICK_NOTES);
  const DEFAULT_KITCHENS: ConfigOption[] = [
    { id: 'kitch-1', name: 'Cocina Principal', active: true },
    { id: 'kitch-2', name: 'Parrilla / Plancha', active: true },
    { id: 'kitch-3', name: 'Pizzería', active: true },
    { id: 'kitch-4', name: 'Barra / Cafetería', active: true },
  ];
  const [kitchens, setKitchens] = useState<ConfigOption[]>(DEFAULT_KITCHENS);

  // Limpiar localStorage legado de opciones de configuración, proveedores, clientes, insumos, empleados, usuarios, comandas, caja, CC y consumos
  useEffect(() => {
    try {
      localStorage.removeItem('plegma_orders');
      localStorage.removeItem('plegma_cached_expenses');
      localStorage.removeItem('gastronomic_erp_state_clean_v1');
      localStorage.removeItem('plegma_item_categories');
      localStorage.removeItem('plegma_item_subcategories');
      localStorage.removeItem('plegma_item_units');
      localStorage.removeItem('plegma_providers');
      localStorage.removeItem('plegma_clients');
      localStorage.removeItem('plegma_items');
      localStorage.removeItem('plegma_provider_items');
      localStorage.removeItem('plegma_employees');
      localStorage.removeItem('plegma_users');
      localStorage.removeItem('plegma_sale_orders');
      localStorage.removeItem('plegma_master_cash_boxes');
      localStorage.removeItem('plegma_cash_shifts');
      localStorage.removeItem('plegma_cash_lines');
      localStorage.removeItem('plegma_cash_movements');
      localStorage.removeItem('plegma_cc_movements');
      localStorage.removeItem('plegma_cc_receipts');
      localStorage.removeItem('plegma_employee_consumptions');
      localStorage.removeItem('plegma_audit_logs');
    } catch (e) { }
  }, []);

  // Sincronización de centro activo con el motor Offline-First (Opción A)
  const saleProductsRef = React.useRef<SaleProduct[]>([]);

  useEffect(() => {
    if (activeCenterId) {
      offlineSyncService.setActiveCenter(activeCenterId);
    }
    offlineSyncService.registerCatalogProvider(() => saleProductsRef.current);
  }, [activeCenterId]);

  useEffect(() => {
    const unsubscribe = offlineSyncService.subscribeData(async (ev) => {
      if (activeCenterId && ev.centerId !== activeCenterId) return;
      if (ev.type === 'SYNC_COMPLETED') {
        try {
          const fetched = await saleOrdersService.getAll();
          setSaleOrders(fetched);
          offlineSyncService.saveSnapshotPatch({ saleOrders: fetched }, activeCenterId || undefined);
          showToast('Conectividad restablecida: lote de cambios sincronizado con Supabase.', 'success');
        } catch (err) {
          console.warn('No se pudo refrescar comandas tras sincronización:', err);
        }
      } else if (ev.type === 'SNAPSHOT_UPDATED') {
        const status = offlineSyncService.getStatus(activeCenterId || undefined);
        if (!status.isOnline || status.pendingCount > 0) {
          const snap = offlineSyncService.getSnapshot(activeCenterId || undefined);
          if (snap?.saleOrders) {
            setSaleOrders(snap.saleOrders);
          }
        }
      }
    });
    return () => unsubscribe();
  }, [activeCenterId]);

  // Carga inicial desde Supabase para Módulos 1, 2, 3, 4, 6, 7, 8, 9 y 10
  useEffect(() => {
    const fetchInitialDataFromSupabase = async () => {
      // 1. Hidratación inmediata desde memoria local (Snapshot Offline-First)
      const localSnap = offlineSyncService.getSnapshot(activeCenterId || undefined);
      if (localSnap) {
        if (localSnap.saleOrders?.length) setSaleOrders(localSnap.saleOrders);
        if (localSnap.saleProducts?.length) setSaleProducts(localSnap.saleProducts);
        if (localSnap.combos?.length) setCombos(localSnap.combos);
        if (localSnap.kitchens?.length) setKitchens(localSnap.kitchens);
        if (localSnap.orderQuickNotes?.length) setOrderQuickNotes(localSnap.orderQuickNotes);
        if (localSnap.cashShifts?.length) setCashShifts(localSnap.cashShifts);
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        offlineSyncService.markOffline();
        return;
      }

      try {
        // Si quedaron cambios preguardados de una sesión offline anterior, enviarlos primero antes de leer Supabase
        if (offlineSyncService.getQueue(activeCenterId || undefined).length > 0) {
          await offlineSyncService.flushQueue(activeCenterId || undefined, localSnap?.saleProducts || []);
        }

        const [cats, subcats, units, saleCats, saleSubc, provs, fetchedItems, fetchedRelations, fetchedClients, fetchedEmps, fetchedUsers, fetchedSaleOrders, fetchedMasterBoxes, fetchedOpBoxes, fetchedShifts, fetchedLines, fetchedMovements, fetchedCcMovements, fetchedReceipts, fetchedEmployeeConsumptions, fetchedAuditLogs, fetchedSaleProducts, fetchedProductionProducts, prodCats, prodSubc, prodUnits, prodWh, fetchedCombos, fetchedPurchaseOrders, fetchedClientDests, fetchedQuickNotes, fetchedKitchens, fetchedMasterExts, fetchedRecipeSubs] = await Promise.all([
          configService.getByType('category'),
          configService.getByType('subcategory'),
          configService.getByType('unit'),
          configService.getByType('sale_category'),
          configService.getByType('sale_subcategory'),
          providersService.getAll(),
          itemsService.getAll(),
          itemsService.getProviderRelations(),
          clientsService.getAll(),
          employeesService.getAll(),
          usersService.getUsers(),
          saleOrdersService.getAll(),
          cashService.getMasterCashBoxes(),
          cashService.getOperativeCashBoxes(),
          cashService.getShifts(),
          cashService.getLines(),
          cashService.getMovements(),
          currentAccountService.getMovements(),
          currentAccountService.getReceipts(),
          currentAccountService.getEmployeeConsumptions(),
          auditLogsService.getAll(),
          saleProductsService.getAll(),
          productionsService.getAll(),
          configService.getByType('production_category'),
          configService.getByType('production_subcategory'),
          configService.getByType('production_unit'),
          configService.getByType('production_warehouse'),
          combosService.getAll(),
          purchaseOrdersService.getAll(),
          configService.getByType('client_destination'),
          configService.getByType('order_quick_note'),
          configService.getByType('kitchen'),
          centerMastersService.getAllExtensions(),
          centerRecipeSubstitutionsService.getAll(),
        ]);
        setItemCategories(cats);
        setItemSubcategories(subcats);
        setItemUnits(units);
        setClientDestinations(fetchedClientDests || []);
        setOrderQuickNotes(
          fetchedQuickNotes && fetchedQuickNotes.length > 0
            ? fetchedQuickNotes
            : DEFAULT_ORDER_QUICK_NOTES
        );
        setKitchens(
          fetchedKitchens && fetchedKitchens.length > 0 ? fetchedKitchens : DEFAULT_KITCHENS
        );
        setSaleCategories(saleCats && saleCats.length > 0 ? saleCats : [
          { id: 'scat-1', name: 'Hamburguesas', active: true },
          { id: 'scat-2', name: 'Pizzas', active: true },
          { id: 'scat-3', name: 'Cafetería', active: true },
          { id: 'scat-4', name: 'Bebidas', active: true },
          { id: 'scat-5', name: 'Pastas', active: true },
          { id: 'scat-6', name: 'Entradas & Minutas', active: true },
          { id: 'scat-7', name: 'Postres', active: true },
          { id: 'scat-8', name: 'Combos & Promos', active: true },
          { id: 'scat-9', name: 'Varios', active: true },
        ]);
        setSaleSubcategories(saleSubc && saleSubc.length > 0 ? saleSubc : [
          { id: 'ssub-1', name: 'Clásicas', active: true },
          { id: 'ssub-2', name: 'Especiales', active: true },
          { id: 'ssub-3', name: 'Smash Burgers', active: true },
          { id: 'ssub-4', name: 'Tradicionales', active: true },
          { id: 'ssub-5', name: 'Gaseosas', active: true },
          { id: 'ssub-6', name: 'Cervezas', active: true },
          { id: 'ssub-7', name: 'Tragos & Coctelería', active: true },
          { id: 'ssub-8', name: 'Vinos', active: true },
          { id: 'ssub-9', name: 'General', active: true },
        ]);

        setProductionCategories(prodCats && prodCats.length > 0 ? prodCats : [
          { id: 'pcat-1', name: 'Producciones cárnicas', active: true },
          { id: 'pcat-2', name: 'Panadería', active: true },
          { id: 'pcat-3', name: 'Salsas', active: true },
          { id: 'pcat-4', name: 'Guarniciones', active: true },
          { id: 'pcat-5', name: 'Pastas', active: true },
          { id: 'pcat-6', name: 'Cafetería & Barra', active: true },
          { id: 'pcat-7', name: 'Postres & Dulces', active: true },
          { id: 'pcat-8', name: 'Varios', active: true },
        ]);
        setProductionSubcategories(prodSubc && prodSubc.length > 0 ? prodSubc : [
          { id: 'psub-1', name: 'Milanesas', active: true },
          { id: 'psub-2', name: 'Hamburguesas', active: true },
          { id: 'psub-3', name: 'Carnes Braseadas', active: true },
          { id: 'psub-4', name: 'Pollo', active: true },
          { id: 'psub-5', name: 'Pescados', active: true },
          { id: 'psub-6', name: 'Pizzas', active: true },
          { id: 'psub-7', name: 'Panes Brioche', active: true },
          { id: 'psub-8', name: 'Focaccias', active: true },
          { id: 'psub-9', name: 'Salsas Caseras', active: true },
          { id: 'psub-10', name: 'Emulsiones & Mayonesas', active: true },
          { id: 'psub-11', name: 'Reducciones & Fondos', active: true },
          { id: 'psub-12', name: 'Papas & Fritos', active: true },
          { id: 'psub-13', name: 'Verduras Cocidas', active: true },
          { id: 'psub-14', name: 'Purés', active: true },
          { id: 'psub-15', name: 'Ensaladas', active: true },
          { id: 'psub-16', name: 'Pastas Rellenas', active: true },
          { id: 'psub-17', name: 'Pastas Largas', active: true },
          { id: 'psub-18', name: 'Ñoquis', active: true },
          { id: 'psub-19', name: 'Jarabes & Almíbares', active: true },
          { id: 'psub-20', name: 'Infusiones', active: true },
          { id: 'psub-21', name: 'Tortas', active: true },
          { id: 'psub-22', name: 'General', active: true },
        ]);
        setProductionUnits(prodUnits && prodUnits.length > 0 ? prodUnits : [
          { id: 'punit-1', name: 'kg', active: true },
          { id: 'punit-2', name: 'u', active: true },
          { id: 'punit-3', name: 'lt', active: true },
          { id: 'punit-4', name: 'g', active: true },
          { id: 'punit-5', name: 'ml', active: true },
          { id: 'punit-6', name: 'porción', active: true },
        ]);
        setProductionWarehouses(prodWh && prodWh.length > 0 ? prodWh : [
          { id: 'pwh-1', name: 'Freezer Producción', active: true },
          { id: 'pwh-2', name: 'Cámara Fría', active: true },
          { id: 'pwh-3', name: 'Depósito Seco', active: true },
          { id: 'pwh-4', name: 'Cocina Principal', active: true },
          { id: 'pwh-5', name: 'Barra', active: true },
          { id: 'pwh-6', name: 'Almacén General', active: true },
        ]);
        const scopedClients =
          activeCenterId && activeCenterId !== 'ALL'
            ? fetchedClients.filter(
                (c) => c.allCenters !== false || (c.assignedCenterIds || []).includes(activeCenterId)
              )
            : fetchedClients;

        const scopedEmployees =
          activeCenterId && activeCenterId !== 'ALL'
            ? fetchedEmps.filter(
                (e) => e.allCenters !== false || (e.assignedCenterIds || []).includes(activeCenterId)
              )
            : fetchedEmps;

        setProviders(provs);
        setItems(fetchedItems);
        setMasterExtensions(fetchedMasterExts);
        setRecipeSubstitutions(fetchedRecipeSubs.data);
        setRecipeSubstitutionsMissingTable(fetchedRecipeSubs.missingTable);
        setProviderItems(fetchedRelations);
        setClients(scopedClients);
        setEmployees(scopedEmployees);
        setUsers(fetchedUsers);
        setSaleOrders(fetchedSaleOrders);
        setMasterCashBoxes(fetchedMasterBoxes);
        setOperativeCashBoxes(fetchedOpBoxes);
        setCashShifts(fetchedShifts);
        setCashLines(fetchedLines);
        setCashMovements(fetchedMovements);
        setCcMovementsState(fetchedCcMovements);
        setCcReceiptsState(fetchedReceipts);
        setEmployeeConsumptions(fetchedEmployeeConsumptions);
        setAuditLogs(fetchedAuditLogs);
        setSaleProducts(fetchedSaleProducts);
        setProductionProducts(fetchedProductionProducts);
        setCombos(fetchedCombos);
        setOrders(fetchedPurchaseOrders || []);

        // Guardar snapshot operativo actualizado en memoria local para continuidad ante cortes de internet
        offlineSyncService.markOnline();
        offlineSyncService.saveSnapshotPatch(
          {
            saleOrders: fetchedSaleOrders,
            saleProducts: fetchedSaleProducts,
            combos: fetchedCombos,
            cashShifts: fetchedShifts,
            kitchens: fetchedKitchens && fetchedKitchens.length > 0 ? fetchedKitchens : undefined,
            orderQuickNotes: fetchedQuickNotes && fetchedQuickNotes.length > 0 ? fetchedQuickNotes : undefined,
          },
          activeCenterId || undefined
        );
      } catch (err) {
        console.error('Error al cargar datos iniciales de Supabase:', err);
        if (isLikelyNetworkError(err)) {
          offlineSyncService.markOffline();
        }
      }
    };

    if (activeCenterId) {
      fetchInitialDataFromSupabase();
    }
  }, [activeCenterId]);

  const saveClientDestinations = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = clientDestinations;
    const next = typeof action === 'function' ? action(prev) : action;
    setClientDestinations(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('dest-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('dest-')) {
          await configService.create('client_destination', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('client_destination');
      setClientDestinations(fresh);
    } catch (e) {
      console.error('Error al sincronizar destinos de clientes con Supabase:', e);
    }
  };

  const saveOrderQuickNotes = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = orderQuickNotes;
    const next = typeof action === 'function' ? action(prev) : action;
    setOrderQuickNotes(next);

    const isUuid = (id: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && isUuid(p.id)) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (!isUuid(item.id)) {
          await configService.create('order_quick_note', item.name.trim(), item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name.trim(), active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('order_quick_note');
      if (fresh.length > 0 || next.length === 0) {
        setOrderQuickNotes(fresh);
      }
    } catch (e) {
      console.error('Error al sincronizar notas rápidas con Supabase:', e);
    }
  };

  const saveKitchens = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = kitchens;
    const next = typeof action === 'function' ? action(prev) : action;
    setKitchens(next);

    const isUuid = (id: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && isUuid(p.id)) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (!isUuid(item.id)) {
          await configService.create('kitchen', item.name.trim(), item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name.trim(), active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('kitchen');
      if (fresh.length > 0 || next.length === 0) {
        setKitchens(fresh);
      }
    } catch (e) {
      console.error('Error al sincronizar maestro de cocinas con Supabase:', e);
    }
  };

  const saveItemCategories = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = itemCategories;
    const next = typeof action === 'function' ? action(prev) : action;
    setItemCategories(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('cat-leg-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('cat-leg-')) {
          await configService.create('category', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('category');
      if (fresh.length > 0) setItemCategories(fresh);
    } catch (e) {
      console.error('Error al sincronizar categorías con Supabase:', e);
    }
  };

  const saveItemSubcategories = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = itemSubcategories;
    const next = typeof action === 'function' ? action(prev) : action;
    setItemSubcategories(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('scat-leg-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('scat-leg-')) {
          await configService.create('subcategory', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('subcategory');
      if (fresh.length > 0) setItemSubcategories(fresh);
    } catch (e) {
      console.error('Error al sincronizar subcategorías con Supabase:', e);
    }
  };

  const saveItemUnits = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = itemUnits;
    const next = typeof action === 'function' ? action(prev) : action;
    setItemUnits(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('unit-leg-') && !p.id.startsWith('opt-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('unit-leg-')) {
          await configService.create('unit', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('unit');
      if (fresh.length > 0) setItemUnits(fresh);
    } catch (e) {
      console.error('Error al sincronizar unidades con Supabase:', e);
    }
  };

  const saveSaleCategories = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = saleCategories;
    const next = typeof action === 'function' ? action(prev) : action;
    setSaleCategories(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('scat-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('scat-')) {
          await configService.create('sale_category', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('sale_category');
      if (fresh.length > 0) setSaleCategories(fresh);
    } catch (e) {
      console.error('Error al sincronizar categorías de carta con Supabase:', e);
    }
  };

  const saveSaleSubcategories = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = saleSubcategories;
    const next = typeof action === 'function' ? action(prev) : action;
    setSaleSubcategories(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('ssub-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('ssub-')) {
          await configService.create('sale_subcategory', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('sale_subcategory');
      if (fresh.length > 0) setSaleSubcategories(fresh);
    } catch (e) {
      console.error('Error al sincronizar subcategorías de carta con Supabase:', e);
    }
  };


  const saveProductionCategories = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = productionCategories;
    const next = typeof action === 'function' ? action(prev) : action;
    setProductionCategories(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('pcat-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('pcat-')) {
          await configService.create('production_category', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('production_category');
      if (fresh.length > 0) setProductionCategories(fresh);
    } catch (e) {
      console.error('Error al sincronizar categorías de producción con Supabase:', e);
    }
  };

  const saveProductionSubcategories = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = productionSubcategories;
    const next = typeof action === 'function' ? action(prev) : action;
    setProductionSubcategories(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('psub-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('psub-')) {
          await configService.create('production_subcategory', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('production_subcategory');
      if (fresh.length > 0) setProductionSubcategories(fresh);
    } catch (e) {
      console.error('Error al sincronizar subcategorías de producción con Supabase:', e);
    }
  };

  const saveProductionUnits = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = productionUnits;
    const next = typeof action === 'function' ? action(prev) : action;
    setProductionUnits(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('punit-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('punit-')) {
          await configService.create('production_unit', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('production_unit');
      if (fresh.length > 0) setProductionUnits(fresh);
    } catch (e) {
      console.error('Error al sincronizar unidades de producción con Supabase:', e);
    }
  };

  const saveProductionWarehouses = async (action: React.SetStateAction<ConfigOption[]>) => {
    const prev = productionWarehouses;
    const next = typeof action === 'function' ? action(prev) : action;
    setProductionWarehouses(next);

    try {
      const prevMap = new Map<string, ConfigOption>(prev.map((o) => [o.id, o]));
      const nextIds = new Set(next.map((o) => o.id));

      for (const p of prev) {
        if (!nextIds.has(p.id) && !p.id.startsWith('opt-') && !p.id.startsWith('pwh-')) {
          await configService.delete(p.id);
        }
      }

      for (const item of next) {
        if (item.id.startsWith('opt-') || item.id.startsWith('pwh-')) {
          await configService.create('production_warehouse', item.name, item.active);
        } else if (prevMap.has(item.id)) {
          const old = prevMap.get(item.id)!;
          if (old.name !== item.name || old.active !== item.active) {
            await configService.update(item.id, { name: item.name, active: item.active });
          }
        }
      }

      const fresh = await configService.getByType('production_warehouse');
      if (fresh.length > 0) setProductionWarehouses(fresh);
    } catch (e) {
      console.error('Error al sincronizar almacenes de producción con Supabase:', e);
    }
  };

  const addOrUpdateEmployee = async (emp: Employee) => {
    const saved = await employeesService.save(emp);
    if (saved) {
      setEmployees((prev) => {
        const idx = prev.findIndex((e) => e.id === emp.id || e.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      logAudit('Guardar Empleado', 'cliente', saved.id, saved.name);
    }
  };

  const toggleEmployeeStatus = async (employeeId: string) => {
    const target = employees.find((e) => e.id === employeeId);
    if (!target) return;
    const updated = { ...target, active: !target.active };
    const saved = await employeesService.save(updated);
    if (saved) {
      setEmployees((prev) =>
        prev.map((e) => (e.id === employeeId ? saved : e))
      );
    }
  };

  const deleteEmployee = async (employeeId: string) => {
    const success = await employeesService.delete(employeeId);
    if (success) {
      setEmployees((prev) => prev.filter((e) => e.id !== employeeId));
    }
  };

  const addHourlyRateLog = (employeeId: string, newRate: number, notes?: string) => {
    setEmployees((prev) =>
      prev.map((e) => {
        if (e.id !== employeeId) return e;
        const oldRate = e.hourlyRate;
        const pct = oldRate > 0 ? ((newRate - oldRate) / oldRate) * 100 : 0;
        const newLog: HourlyRateLog = {
          id: 'log-' + Date.now(),
          employeeId,
          timestamp: getLocalDatetimeString(),
          oldPrice: oldRate,
          newPrice: newRate,
          percentageIncrease: Number(pct.toFixed(2)),
          modifiedBy: 'ADMINISTRADOR',
          notes,
        };
        return {
          ...e,
          hourlyRate: newRate,
          hourlyRateLogs: [newLog, ...(e.hourlyRateLogs || [])],
        };
      })
    );
  };

  const [specialHoursPercentage, setSpecialHoursPercentage] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('plegma_special_hours_percentage');
      if (saved) return Number(saved);
    } catch (e) { }
    return 50;
  });

  const updateSpecialHoursPercentage = (percentage: number) => {
    const val = Math.max(0, Number(percentage) || 0);
    setSpecialHoursPercentage(val);
    try {
      localStorage.setItem('plegma_special_hours_percentage', String(val));
    } catch (e) { }
  };

  const [allClockRecords, setAllClockRecords] = useState<ClockRecord[]>(() => {
    try {
      const saved = localStorage.getItem('plegma_clock_records');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_CLOCK_RECORDS;
  });

  const clockRecords = allClockRecords.filter(
    (r) =>
      matchesActiveCenter(r.checkInCenterId || r.centerId) ||
      (r.checkOutCenterId ? matchesActiveCenter(r.checkOutCenterId) : false)
  );

  useEffect(() => {
    try {
      localStorage.setItem('plegma_clock_records', JSON.stringify(allClockRecords));
    } catch (e) { }
  }, [allClockRecords]);

  const clockIn = (dni: string) => {
    const cleanDni = dni.trim();
    const emp = employees.find((e) => e.dni === cleanDni);
    if (!emp) {
      return { success: false, message: `No se encontró ningún empleado registrado con el DNI ${cleanDni}.` };
    }
    if (!emp.active) {
      return { success: false, message: `El empleado ${emp.name} se encuentra INACTIVO en la plantilla.` };
    }
    if (!emp.enableClockIn) {
      return { success: false, message: `El empleado ${emp.name} no tiene habilitada la marcación de horas.` };
    }

    const openRecord = allClockRecords.find(
      (r) => r.dni === cleanDni && r.state === 'Abierta'
    );
    if (openRecord) {
      const openWhere = openRecord.centerName ? ` en ${openRecord.centerName}` : '';
      return {
        success: false,
        message: `El empleado ${emp.name} ya posee una marcación ABIERTA${openWhere} desde las ${openRecord.checkIn.substring(11)}. Registre la salida primero.`,
        record: openRecord,
      };
    }

    const nowStr = getLocalDatetimeString();
    const centerMeta = getEffectiveCenterMeta();
    const newRecord: ClockRecord = {
      id: 'clk-' + Date.now(),
      employeeId: emp.id,
      dni: emp.dni,
      employeeName: emp.name,
      checkIn: nowStr,
      hourlyRate: emp.hourlyRate || 0,
      state: 'Abierta',
      centerId: centerMeta.centerId,
      centerName: centerMeta.centerName,
      checkInCenterId: centerMeta.centerId,
      checkInCenterName: centerMeta.centerName,
    };

    setAllClockRecords((prev) => [newRecord, ...prev]);
    return {
      success: true,
      message: `Entrada registrada en ${centerMeta.centerName} para ${emp.name} a las ${nowStr.substring(11)}.`,
      record: newRecord,
    };
  };

  const clockOut = (dni: string) => {
    const cleanDni = dni.trim();
    const emp = employees.find((e) => e.dni === cleanDni);
    if (!emp) {
      return { success: false, message: `No se encontró ningún empleado registrado con el DNI ${cleanDni}.` };
    }

    // Buscar marcación abierta en CUALQUIER concesión para ligar entrada y salida aunque el operario se haya trasladado
    const openRecord = allClockRecords.find((r) => r.dni === cleanDni && r.state === 'Abierta');
    if (!openRecord) {
      return {
        success: false,
        message: `El empleado ${emp.name} no posee ninguna marcación ABIERTA pendiente de salida.`,
      };
    }

    const nowStr = getLocalDatetimeString();
    const outCenterMeta = getEffectiveCenterMeta();
    const inCenterName = openRecord.checkInCenterName || openRecord.centerName || 'Casa Central';

    const tIn = new Date(openRecord.checkIn.replace(' ', 'T')).getTime();
    const tOut = new Date(nowStr.replace(' ', 'T')).getTime();
    const diffMs = Math.max(0, tOut - tIn);
    const hoursDecimal = Number((diffMs / (1000 * 60 * 60)).toFixed(2));
    const totalCost = Number((hoursDecimal * openRecord.hourlyRate).toFixed(2));

    const updatedRecord: ClockRecord = {
      ...openRecord,
      checkInCenterId: openRecord.checkInCenterId || openRecord.centerId,
      checkInCenterName: inCenterName,
      checkOut: nowStr,
      checkOutCenterId: outCenterMeta.centerId,
      checkOutCenterName: outCenterMeta.centerName,
      hoursWorked: hoursDecimal,
      totalCost,
      state: 'Cerrada',
    };

    setAllClockRecords((prev) =>
      prev.map((r) => (r.id === openRecord.id ? updatedRecord : r))
    );

    const movedAcrossCenters =
      (openRecord.checkInCenterId || openRecord.centerId) &&
      outCenterMeta.centerId &&
      (openRecord.checkInCenterId || openRecord.centerId) !== outCenterMeta.centerId;

    return {
      success: true,
      message: movedAcrossCenters
        ? `Salida registrada en ${outCenterMeta.centerName} (entrada en ${inCenterName}) para ${emp.name}. Jornada total: ${hoursDecimal} hs.`
        : `Salida registrada en ${outCenterMeta.centerName} para ${emp.name}. Jornada total: ${hoursDecimal} hs.`,
      record: updatedRecord,
    };
  };

  const correctClockRecord = (id: string, checkIn: string, checkOut: string, reason: string) => {
    setAllClockRecords((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;

        let hoursDecimal = r.hoursWorked;
        let totalCost = r.totalCost;

        if (checkIn && checkOut) {
          const tIn = new Date(checkIn.replace(' ', 'T')).getTime();
          const tOut = new Date(checkOut.replace(' ', 'T')).getTime();
          const diffMs = Math.max(0, tOut - tIn);
          hoursDecimal = Number((diffMs / (1000 * 60 * 60)).toFixed(2));
          totalCost = Number((hoursDecimal * r.hourlyRate).toFixed(2));
        }

        return {
          ...r,
          checkIn,
          checkOut: checkOut || undefined,
          hoursWorked: hoursDecimal,
          totalCost,
          state: 'Corregida',
          modifiedBy: 'ADMINISTRADOR',
          modificationReason: reason,
          modifiedAt: getLocalDatetimeString(),
        };
      })
    );
  };

  const voidClockRecord = (id: string, reason: string) => {
    setAllClockRecords((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
            ...r,
            state: 'Anulada',
            modifiedBy: 'ADMINISTRADOR',
            modificationReason: reason,
            modifiedAt: getLocalDatetimeString(),
          }
          : r
      )
    );
  };

  const deleteClockRecord = (id: string) => {
    setAllClockRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const [employeeConsumptions, setEmployeeConsumptions] = useState<EmployeeConsumption[]>([]);

  const addEmployeeConsumptionFromReceipt = async (consumption: EmployeeConsumption) => {
    const saved = await currentAccountService.addEmployeeConsumption(consumption);
    const finalEc = saved || { ...consumption, id: 'ec-' + Date.now() };
    setEmployeeConsumptions((prev) => [finalEc, ...prev]);
  };

  const [allEmployeeAdvances, setAllEmployeeAdvances] = useState<EmployeeAdvance[]>(() => {
    try {
      const saved = localStorage.getItem('plegma_employee_advances');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_EMPLOYEE_ADVANCES;
  });

  const employeeAdvances = allEmployeeAdvances.filter((a) => matchesActiveCenter(a.centerId));

  useEffect(() => {
    try {
      localStorage.setItem('plegma_employee_advances', JSON.stringify(allEmployeeAdvances));
    } catch (e) { }
  }, [allEmployeeAdvances]);

  const addOrUpdateAdvance = (adv: EmployeeAdvance) => {
    const centerMeta = getEffectiveCenterMeta();
    const stampedAdv: EmployeeAdvance = {
      ...adv,
      centerId: adv.centerId || centerMeta.centerId,
      centerName: adv.centerName || centerMeta.centerName,
    };
    setAllEmployeeAdvances((prev) => {
      const idx = prev.findIndex((a) => a.id === stampedAdv.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = stampedAdv;
        return copy;
      }
      return [stampedAdv, ...prev];
    });
  };

  const voidAdvance = (advanceId: string) => {
    setAllEmployeeAdvances((prev) =>
      prev.map((a) => (a.id === advanceId ? { ...a, status: 'Anulado', pendingBalance: 0 } : a))
    );
  };

  const [payruns, setPayruns] = useState<Payrun[]>(() => {
    try {
      const saved = localStorage.getItem('plegma_payruns');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_PAYRUNS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('plegma_payruns', JSON.stringify(payruns));
    } catch (e) { }
  }, [payruns]);

  // Cuentas Corrientes State & Persistence
  const [ccMovements, setCcMovementsState] = useState<CurrentAccountMovement[]>([]);
  const [ccReceipts, setCcReceiptsState] = useState<Receipt[]>([]);

  const setCcMovements: React.Dispatch<React.SetStateAction<CurrentAccountMovement[]>> = async (action) => {
    const prev = ccMovements;
    const next = typeof action === 'function' ? action(prev) : action;
    setCcMovementsState(next);

    try {
      const prevMap = new Map<string, CurrentAccountMovement>(prev.map((m) => [m.id, m]));
      let changed = false;

      for (const item of next) {
        const isTempId = item.id.startsWith('mov-');
        if (!prevMap.has(item.id)) {
          // Solo insertar movimientos verdaderamente nuevos
          await currentAccountService.addMovement(item);
          changed = true;
        } else if (!isTempId) {
          const old = prevMap.get(item.id)!;
          if (old.lineState !== item.lineState) {
            await currentAccountService.updateMovementState(item.id, item.lineState);
            changed = true;
          }
        }
      }

      if (changed) {
        const fresh = await currentAccountService.getMovements();
        setCcMovementsState(fresh);
      }
    } catch (e) {
      console.error('Error al sincronizar movimientos de CC con Supabase:', e);
    }
  };

  const setCcReceipts: React.Dispatch<React.SetStateAction<Receipt[]>> = async (action) => {
    const prev = ccReceipts;
    const next = typeof action === 'function' ? action(prev) : action;
    setCcReceiptsState(next);

    try {
      const prevMap = new Map<string, Receipt>(prev.map((r) => [r.id, r]));
      const nextIds = new Set(next.map((r) => r.id));
      let changed = false;

      // Eliminar recibos quitados del estado
      for (const oldRec of prev) {
        if (!nextIds.has(oldRec.id)) {
          await currentAccountService.deleteReceipt(oldRec.id);
          changed = true;
        }
      }

      // Insertar nuevos o actualizar modificados
      for (const item of next) {
        if (!prevMap.has(item.id)) {
          await currentAccountService.saveReceipt(item);
          changed = true;
        } else {
          const old = prevMap.get(item.id)!;
          const movementsChanged =
            JSON.stringify(old.movementIds || []) !== JSON.stringify(item.movementIds || []);
          if (
            old.status !== item.status ||
            old.billedAt !== item.billedAt ||
            old.totalAmount !== item.totalAmount ||
            movementsChanged
          ) {
            await currentAccountService.saveReceipt(item);
            changed = true;
          }
        }
      }

      if (changed) {
        const fresh = await currentAccountService.getReceipts();
        setCcReceiptsState(fresh);
      }
    } catch (e) {
      console.error('Error al sincronizar recibos con Supabase:', e);
    }
  };

  const createPayrun = (startDate: string, endDate: string, customPeriodName?: string) => {
    if (!startDate || !endDate) {
      return { success: false, message: 'Debe ingresar fecha y hora de inicio y fin.' };
    }
    if (new Date(endDate) <= new Date(startDate)) {
      return { success: false, message: 'La fecha de fin debe ser posterior a la fecha de inicio.' };
    }

    const activeEmps = employees.filter((e) => e.active);
    if (activeEmps.length === 0) {
      return { success: false, message: 'No hay empleados activos en la nómina.' };
    }

    const sourceClockRecords = activeCenterId === 'ALL' ? allClockRecords : clockRecords;
    const sourceAdvances = activeCenterId === 'ALL' ? allEmployeeAdvances : employeeAdvances;
    const defaultCenterName =
      allCenters.find((c) => c.id === defaultCenterId)?.name || 'Casa Central';

    const details: PayrunEmployeeDetail[] = activeEmps.map((emp) => {
      const empClocks = sourceClockRecords.filter(
        (c) =>
          c.employeeId === emp.id &&
          c.state !== 'Anulada' &&
          c.checkIn >= startDate &&
          c.checkIn <= endDate
      );

      const totalHoursDecimal = empClocks.reduce((sum, c) => sum + (c.hoursWorked || 0), 0);
      const hoursInt = Math.floor(totalHoursDecimal);
      const minsInt = Math.round((totalHoursDecimal - hoursInt) * 60);
      const hoursWorkedStr = `${String(hoursInt).padStart(2, '0')}:${String(minsInt).padStart(2, '0')}:00`;

      const hourlyRate = emp.hourlyRate || 3000;
      const grossAmount = Number((totalHoursDecimal * hourlyRate).toFixed(2));

      // Desglose por concesión donde fichó el empleado
      const breakdownMap = new Map<string, PayrunEmployeeCenterBreakdown>();
      empClocks.forEach((c) => {
        const cid = c.centerId || defaultCenterId || 'default';
        const cname =
          c.centerName ||
          allCenters.find((center) => center.id === cid)?.name ||
          defaultCenterName;
        const prev = breakdownMap.get(cid) || {
          centerId: cid,
          centerName: cname,
          hoursDecimal: 0,
          shiftsCount: 0,
          grossAmount: 0,
        };
        const h = Number(c.hoursWorked || 0);
        prev.hoursDecimal = Number((prev.hoursDecimal + h).toFixed(2));
        prev.shiftsCount += 1;
        prev.grossAmount = Number((prev.grossAmount + h * (c.hourlyRate || hourlyRate)).toFixed(2));
        breakdownMap.set(cid, prev);
      });
      const centerBreakdown = Array.from(breakdownMap.values());

      const deductions: PayrunDeduction[] = [];

      const empConsumptions = employeeConsumptions.filter(
        (c) => c.employeeId === emp.id && c.status === 'Pendiente'
      );
      empConsumptions.forEach((c) => {
        deductions.push({
          id: 'ded-' + c.id,
          concept: 'Consumo de Empleado',
          detail: `Pedido #${c.orderNumber}`,
          amount: c.amount,
          sourceId: c.id,
        });
      });

      const empAdvances = sourceAdvances.filter(
        (a) => a.employeeId === emp.id && (a.status === 'Pendiente' || a.status === 'En descuento')
      );
      empAdvances.forEach((adv) => {
        const pendingInst = adv.installments.find((i) => i.status === 'Pendiente');
        if (pendingInst) {
          deductions.push({
            id: 'ded-' + adv.id + '-' + pendingInst.installmentNumber,
            concept: 'Adelanto de Sueldo',
            detail: `${pendingInst.installmentNumber}/${adv.installmentsCount} cuota`,
            amount: pendingInst.amount,
            sourceId: adv.id,
          });
        }
      });

      const totalDeductions = Number(
        deductions.reduce((sum, d) => sum + d.amount, 0).toFixed(2)
      );

      const netAmount = Math.max(0, Number((grossAmount - totalDeductions).toFixed(2)));

      return {
        employeeId: emp.id,
        employeeName: emp.name,
        dni: emp.dni,
        position: emp.position,
        hoursWorkedStr: totalHoursDecimal > 0 ? hoursWorkedStr : '00:00:00',
        hoursWorkedDecimal: totalHoursDecimal,
        hourlyRate,
        grossAmount,
        deductions,
        totalDeductions,
        netAmount,
        paidAmount: 0,
        pendingAmount: netAmount,
        status: 'Pendiente',
        centerBreakdown,
      };
    });

    const totalToPay = Number(details.reduce((sum, d) => sum + d.netAmount, 0).toFixed(2));
    const nowStr = getLocalDatetimeString();

    const newPayrunRecord: Payrun = {
      id: 'payrun-' + Date.now(),
      periodName: customPeriodName || `Período ${startDate.split(' ')[0]} al ${endDate.split(' ')[0]}`,
      startDate,
      endDate,
      employeeCount: activeEmps.length,
      totalToPay,
      totalPaid: 0,
      totalPending: totalToPay,
      status: 'Pendiente',
      employeesDetails: details,
      createdAt: nowStr,
    };

    setPayruns((prev) => [newPayrunRecord, ...prev]);
    return { success: true, message: 'Liquidación creada exitosamente.', payrun: newPayrunRecord };
  };

  const markEmployeePaid = (
    payrunId: string,
    employeeId: string,
    paymentMethod: string,
    cashRegister: string
  ) => {
    const nowStr = getLocalDatetimeString();
    const targetPayrun = payruns.find((p) => p.id === payrunId);
    const targetEmp = targetPayrun?.employeesDetails.find((d) => d.employeeId === employeeId);

    setPayruns((prev) =>
      prev.map((pr) => {
        if (pr.id !== payrunId) return pr;

        const updatedDetails = pr.employeesDetails.map((det) => {
          if (det.employeeId !== employeeId) return det;
          return {
            ...det,
            status: 'Pagado' as const,
            paidAmount: det.netAmount,
            pendingAmount: 0,
            paymentMethod,
            cashRegister,
            paymentDate: nowStr,
          };
        });

        const totalPaid = Number(updatedDetails.reduce((sum, d) => sum + d.paidAmount, 0).toFixed(2));
        const totalPending = Number((pr.totalToPay - totalPaid).toFixed(2));
        const status = totalPending <= 0 ? 'Liquidada' : totalPaid > 0 ? 'En curso' : 'Pendiente';

        return {
          ...pr,
          totalPaid,
          totalPending: Math.max(0, totalPending),
          status,
          employeesDetails: updatedDetails,
        };
      })
    );

    // Integración con Bandeja Unificada de Gastos (Origen: 'Sueldos')
    if (targetEmp) {
      const matchedBox = operativeCashBoxes.find(
        (b) => b.name.toLowerCase() === cashRegister.toLowerCase() || b.id === cashRegister
      );

      expensesService.recordSalaryExpense({
        payrunId,
        employeeId,
        employeeName: targetEmp.employeeName,
        amount: targetEmp.netAmount,
        paymentDate: nowStr,
        cashBoxId: matchedBox?.id,
        cashBoxName: cashRegister,
        paidByUserName: `Usuario (${userRole.toUpperCase()})`,
        notes: `Liquidación ${targetPayrun?.periodName || payrunId} - Método: ${paymentMethod}`,
      });
    }
  };

  const unmarkEmployeePaid = (payrunId: string, employeeId: string) => {
    setPayruns((prev) =>
      prev.map((pr) => {
        if (pr.id !== payrunId) return pr;

        const updatedDetails = pr.employeesDetails.map((det) => {
          if (det.employeeId !== employeeId) return det;
          return {
            ...det,
            status: 'Pendiente' as const,
            paidAmount: 0,
            pendingAmount: det.netAmount,
            paymentMethod: undefined,
            cashRegister: undefined,
            paymentDate: undefined,
          };
        });

        const totalPaid = Number(updatedDetails.reduce((sum, d) => sum + d.paidAmount, 0).toFixed(2));
        const totalPending = Number((pr.totalToPay - totalPaid).toFixed(2));
        const status = totalPaid === 0 ? 'Pendiente' : totalPending > 0 ? 'En curso' : 'Liquidada';

        return {
          ...pr,
          totalPaid,
          totalPending,
          status,
          employeesDetails: updatedDetails,
        };
      })
    );

    // Anular el gasto asociado en la Bandeja Unificada de Gastos
    expensesService.voidExpenseByReferenceId(
      `salary_${payrunId}_${employeeId}`,
      'Pago de haberes desmarcado desde panel de liquidaciones de RRHH',
      `Usuario (${userRole.toUpperCase()})`
    );
  };

  const voidPayrun = (payrunId: string) => {
    const target = payruns.find((p) => p.id === payrunId);
    if (target) {
      target.employeesDetails.forEach((emp) => {
        if (emp.status === 'Pagado') {
          expensesService.voidExpenseByReferenceId(
            `salary_${payrunId}_${emp.employeeId}`,
            `Liquidación anulada: ${target.periodName || payrunId}`,
            `Usuario (${userRole.toUpperCase()})`
          );
        }
      });
    }

    setPayruns((prev) =>
      prev.map((pr) => (pr.id === payrunId ? { ...pr, status: 'Anulada' } : pr))
    );
  };

  // ----------------------------------------------------
  // CONTROL DE CAJA
  // ----------------------------------------------------
  const [masterCashBoxes, setMasterCashBoxes] = useState<MasterCashBox[]>([]);
  const [operativeCashBoxes, setOperativeCashBoxes] = useState<OperativeCashBox[]>([]);
  const [cashShifts, setCashShifts] = useState<CashShift[]>([]);
  const [cashLines, setCashLines] = useState<CashLine[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);

  // Helper date string with seconds
  const getNowStr = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  const openCashShift = async (shift: TurnoType, initialLines?: { boxType: string; initialAmount: number }[], notes?: string): Promise<{ success: boolean; message: string; shift?: CashShift }> => {
    const activeShift = cashShifts.find((s) => s.status === 'Abierta');
    if (activeShift) {
      return { success: false, message: `Ya existe una caja de turno abierta (${activeShift.name}). Debe cerrarla primero.` };
    }

    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStr = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    const shiftName = `${shift.toUpperCase()} ${dateStr}`;
    const activeUser = users.find((u) => u.id === activeUserId);

    const shiftToSave: CashShift = {
      id: '',
      shift,
      createdAt: getNowStr(),
      name: shiftName,
      status: 'Abierta',
      openedByUserId: activeUserId,
      openedByUserName: activeUser?.name || 'Usuario Autenticado',
      notes,
    };

    const savedShift = await cashService.saveShift(shiftToSave);
    const finalShift = savedShift || { ...shiftToSave, id: 'shift-' + Date.now() };

    setCashShifts((prev) => [finalShift, ...prev]);

    if (initialLines && initialLines.length > 0) {
      const createdLines: CashLine[] = [];
      const createdMovements: CashMovement[] = [];

      for (const l of initialLines) {
        const lineToSave: CashLine = {
          id: '',
          shiftId: finalShift.id,
          boxType: l.boxType,
          initialAmount: l.initialAmount,
          ticketsTotal: 0,
          expensesTotal: 0,
          withdrawalsTotal: 0,
          theoreticalAmount: l.initialAmount,
          status: 'Abierta',
          openedByUserId: activeUserId,
          openedByUserName: activeUser?.name || 'Usuario Autenticado',
        };

        const savedLine = await cashService.saveLine(lineToSave);
        const finalLine = savedLine || { ...lineToSave, id: 'line-' + Date.now() + Math.random() };
        createdLines.push(finalLine);

        if (l.initialAmount > 0) {
          const initMovToSave: CashMovement = {
            id: '',
            lineId: finalLine.id,
            shiftId: finalShift.id,
            dateTime: getNowStr(),
            type: 'Apertura',
            origin: 'Saldo Inicial',
            amount: l.initialAmount,
            userId: activeUserId,
            userName: activeUser?.name || 'Usuario Autenticado',
            notes: `Monto inicial de apertura para ${l.boxType}`,
          };

          const savedMov = await cashService.addMovement(initMovToSave);
          if (savedMov) createdMovements.push(savedMov);
        }
      }

      setCashLines((prev) => [...createdLines, ...prev]);
      if (createdMovements.length > 0) {
        setCashMovements((prev) => [...createdMovements, ...prev]);
      }
    }

    return { success: true, message: `Caja de turno "${shiftName}" abierta correctamente.`, shift: finalShift };
  };

  const addCashLine = async (shiftId: string, boxType: string, initialAmount: number): Promise<{ success: boolean; message: string; line?: CashLine }> => {
    const targetShift = cashShifts.find((s) => s.id === shiftId);
    if (!targetShift) return { success: false, message: 'No se encontró la caja de turno.' };
    if (targetShift.status !== 'Abierta') return { success: false, message: 'La caja de turno no está abierta.' };

    const existingLine = cashLines.find((l) => l.shiftId === shiftId && l.boxType.toLowerCase() === boxType.toLowerCase() && l.status !== 'Conciliada');
    if (existingLine && existingLine.status === 'Abierta') {
      return { success: false, message: `Ya existe una línea abierta para "${boxType}" en esta caja.` };
    }

    const activeUser = users.find((u) => u.id === activeUserId);

    const lineToSave: CashLine = {
      id: '',
      shiftId,
      boxType,
      initialAmount,
      ticketsTotal: 0,
      expensesTotal: 0,
      withdrawalsTotal: 0,
      theoreticalAmount: initialAmount,
      status: 'Abierta',
    };

    const savedLine = await cashService.saveLine(lineToSave);
    const newLine = savedLine || { ...lineToSave, id: 'line-' + Date.now() };

    setCashLines((prev) => [...prev, newLine]);

    if (initialAmount > 0) {
      const initMov: CashMovement = {
        id: '',
        lineId: newLine.id,
        shiftId,
        dateTime: getNowStr(),
        type: 'Apertura',
        origin: 'Saldo Inicial',
        amount: initialAmount,
        userId: activeUserId,
        userName: activeUser?.name || 'Usuario Autenticado',
        notes: `Monto inicial de apertura para ${boxType}`,
      };

      const savedMov = await cashService.addMovement(initMov);
      if (savedMov) {
        setCashMovements((prev) => [savedMov, ...prev]);
      }
    }

    return { success: true, message: `Línea "${boxType}" agregada a la caja correctamente.`, line: newLine };
  };

  const recordCashMovement = async (movement: Omit<CashMovement, 'id' | 'dateTime' | 'userId' | 'userName'>): Promise<void> => {
    const targetLine = cashLines.find((l) => l.id === movement.lineId);
    if (!targetLine || targetLine.status !== 'Abierta') {
      console.warn('No se puede imputar movimientos a una línea de caja cerrada o inexistente.');
      return;
    }

    const activeUser = users.find((u) => u.id === activeUserId);
    const nowStr = getNowStr();

    const movToSave: CashMovement = {
      ...movement,
      id: '',
      dateTime: nowStr,
      userId: activeUserId,
      userName: activeUser?.name || 'Usuario Autenticado',
    };

    const savedMov = await cashService.addMovement(movToSave);
    const finalMov = savedMov || { ...movToSave, id: 'cm-' + Date.now() };

    setCashMovements((prev) => [finalMov, ...prev]);

    let ticketsTotal = targetLine.ticketsTotal;
    let expensesTotal = targetLine.expensesTotal;
    let withdrawalsTotal = targetLine.withdrawalsTotal;

    if (movement.type === 'Ingreso' || movement.type === 'Ticket' || (movement.type === 'Ajuste' && movement.amount > 0)) {
      ticketsTotal += Math.abs(movement.amount);
    } else if (movement.type === 'Salida' || movement.type === 'Gasto' || movement.type === 'Consumo' || (movement.type === 'Ajuste' && movement.amount < 0)) {
      expensesTotal += Math.abs(movement.amount);
    } else if (movement.type === 'Retiro' || movement.type === 'Traspaso') {
      if (movement.amount < 0) {
        withdrawalsTotal += Math.abs(movement.amount);
      } else {
        ticketsTotal += Math.abs(movement.amount);
      }
    }

    const theoreticalAmount = targetLine.initialAmount + ticketsTotal - expensesTotal - withdrawalsTotal;

    const updatedLine: CashLine = {
      ...targetLine,
      ticketsTotal,
      expensesTotal,
      withdrawalsTotal,
      theoreticalAmount,
    };

    await cashService.saveLine(updatedLine);

    setCashLines((prev) =>
      prev.map((l) => (l.id === movement.lineId ? updatedLine : l))
    );
  };

  const withdrawCashToMaster = async ({ lineId, amount, masterBoxId, notes }: CashWithdrawalPayload): Promise<{ success: boolean; message: string }> => {
    const targetLine = cashLines.find((l) => l.id === lineId);
    if (!targetLine || targetLine.status !== 'Abierta') {
      return { success: false, message: 'No se pueden efectuar retiros desde una línea de caja cerrada.' };
    }

    const targetMaster = masterCashBoxes.find((mb) => mb.id === masterBoxId);
    if (!targetMaster) {
      return { success: false, message: 'Debe seleccionar una Caja Maestra de destino válida.' };
    }

    if (amount <= 0) {
      return { success: false, message: 'Ingrese un monto de retiro superior a cero.' };
    }

    const activeUser = users.find((u) => u.id === activeUserId);
    const nowStr = getNowStr();

    const withdrawMov: CashMovement = {
      id: '',
      lineId: targetLine.id,
      shiftId: targetLine.shiftId,
      dateTime: nowStr,
      type: 'Retiro',
      origin: `Retiro A ${targetMaster.name}`,
      voucherNumber: `RET-${Date.now().toString().slice(-5)}`,
      amount: -Math.abs(amount),
      userId: activeUserId,
      userName: activeUser?.name || 'Usuario Autenticado',
      notes,
      targetMasterBoxId: masterBoxId,
    };

    const savedMov = await cashService.addMovement(withdrawMov);
    const finalMov = savedMov || { ...withdrawMov, id: 'cm-' + Date.now() };

    setCashMovements((prev) => [finalMov, ...prev]);

    const withdrawalsTotal = targetLine.withdrawalsTotal + Math.abs(amount);
    const theoreticalAmount = targetLine.initialAmount + targetLine.ticketsTotal - targetLine.expensesTotal - withdrawalsTotal;
    const updatedLine: CashLine = {
      ...targetLine,
      withdrawalsTotal,
      theoreticalAmount,
    };

    await cashService.saveLine(updatedLine);

    setCashLines((prev) =>
      prev.map((l) => (l.id === lineId ? updatedLine : l))
    );

    const newBalance = targetMaster.currentBalance + Math.abs(amount);
    await cashService.updateMasterCashBoxBalance(masterBoxId, newBalance);

    setMasterCashBoxes((prev) =>
      prev.map((mb) => (mb.id === masterBoxId ? { ...mb, currentBalance: newBalance } : mb))
    );

    return { success: true, message: `Retiro de $${amount.toLocaleString('es-AR')} a ${targetMaster.name} registrado con éxito.` };
  };

  const transferCashBetweenLines = async (payload: { sourceLineId: string; targetLineId: string; amount: number; notes?: string }): Promise<{ success: boolean; message: string }> => {
    const sourceLine = cashLines.find((l) => l.id === payload.sourceLineId);
    const targetLine = cashLines.find((l) => l.id === payload.targetLineId);
    if (!sourceLine || sourceLine.status !== 'Abierta') {
      return { success: false, message: 'La línea de caja de origen no está abierta.' };
    }
    if (!targetLine || targetLine.status !== 'Abierta') {
      return { success: false, message: 'La línea de caja de destino no está abierta.' };
    }
    if (payload.amount <= 0) {
      return { success: false, message: 'Ingrese un monto a transferir válido superior a cero.' };
    }

    const activeUser = users.find((u) => u.id === activeUserId);
    const nowStr = getNowStr();

    const sourceMov: CashMovement = {
      id: '',
      lineId: sourceLine.id,
      shiftId: sourceLine.shiftId,
      dateTime: nowStr,
      type: 'Retiro',
      origin: `Traspaso A ${targetLine.boxType}`,
      voucherNumber: `TRF-${Date.now().toString().slice(-5)}`,
      amount: -Math.abs(payload.amount),
      userId: activeUserId,
      userName: activeUser?.name || 'Usuario Autenticado',
      notes: payload.notes,
      targetLineId: targetLine.id,
    };

    const targetMov: CashMovement = {
      id: '',
      lineId: targetLine.id,
      shiftId: targetLine.shiftId,
      dateTime: nowStr,
      type: 'Apertura',
      origin: `Traspaso Desde ${sourceLine.boxType}`,
      voucherNumber: `TRF-${Date.now().toString().slice(-5)}`,
      amount: Math.abs(payload.amount),
      userId: activeUserId,
      userName: activeUser?.name || 'Usuario Autenticado',
      notes: payload.notes,
      targetLineId: sourceLine.id,
    };

    const savedSource = await cashService.addMovement(sourceMov);
    const savedTarget = await cashService.addMovement(targetMov);

    setCashMovements((prev) => [
      savedTarget || { ...targetMov, id: 'cm-' + (Date.now() + 1) },
      savedSource || { ...sourceMov, id: 'cm-' + Date.now() },
      ...prev,
    ]);

    const sourceWithdrawals = sourceLine.withdrawalsTotal + Math.abs(payload.amount);
    const sourceTheoretical = sourceLine.initialAmount + sourceLine.ticketsTotal - sourceLine.expensesTotal - sourceWithdrawals;
    const updatedSource: CashLine = {
      ...sourceLine,
      withdrawalsTotal: sourceWithdrawals,
      theoreticalAmount: sourceTheoretical,
    };

    const targetTickets = targetLine.ticketsTotal + Math.abs(payload.amount);
    const targetTheoretical = targetLine.initialAmount + targetTickets - targetLine.expensesTotal - targetLine.withdrawalsTotal;
    const updatedTarget: CashLine = {
      ...targetLine,
      ticketsTotal: targetTickets,
      theoreticalAmount: targetTheoretical,
    };

    await cashService.saveLine(updatedSource);
    await cashService.saveLine(updatedTarget);

    setCashLines((prev) =>
      prev.map((l) => (l.id === sourceLine.id ? updatedSource : l.id === targetLine.id ? updatedTarget : l))
    );

    return { success: true, message: `Transferencia de $${payload.amount.toLocaleString('es-AR')} de ${sourceLine.boxType} a ${targetLine.boxType} realizada con éxito.` };
  };

  const closeCashLine = async (lineId: string, realAmount: number, differenceNotes?: string): Promise<{ success: boolean; message: string }> => {
    const targetLine = cashLines.find((l) => l.id === lineId);
    if (!targetLine) return { success: false, message: 'Línea de caja no encontrada.' };

    if (realAmount === undefined || realAmount === null || isNaN(realAmount)) {
      return { success: false, message: 'Debe ingresar el Monto Real Cierre previamente.' };
    }

    const theoreticalAmount = targetLine.initialAmount + targetLine.ticketsTotal - targetLine.expensesTotal - targetLine.withdrawalsTotal;
    const difference = realAmount - theoreticalAmount;
    const nowStr = getNowStr();
    const activeUser = users.find((u) => u.id === activeUserId);

    if (difference !== 0 && (!differenceNotes || !differenceNotes.trim())) {
      return { success: false, message: 'Al existir diferencia entre el monto real y el teórico, la observación es OBLIGATORIA.' };
    }

    const updatedLine: CashLine = {
      ...targetLine,
      theoreticalAmount,
      realAmount,
      difference,
      differenceNotes: differenceNotes?.trim(),
      status: 'Cerrada' as const,
      closedAt: nowStr,
    };

    await cashService.saveLine(updatedLine);

    setCashLines((prev) =>
      prev.map((l) => (l.id === lineId ? updatedLine : l))
    );

    if (difference !== 0) {
      const auditLog: AuditLog = {
        id: 'aud-' + Date.now(),
        timestamp: nowStr,
        userId: activeUserId,
        userName: activeUser?.name || 'Usuario Autenticado',
        action: 'Cierre de Línea con Diferencia',
        entityType: 'pago',
        entityId: lineId,
        oldValue: `Teórico: $${theoreticalAmount}`,
        newValue: `Real: $${realAmount}`,
        details: `Diferencia detectada en línea ${targetLine.boxType}: $${difference} (${difference > 0 ? 'Sobrante' : 'Faltante'}).`,
      };
      setAuditLogs((prev) => [auditLog, ...prev]);
    }

    return { success: true, message: `Línea de caja "${targetLine.boxType}" cerrada correctamente.` };
  };

  const closeCashShift = async (shiftId: string): Promise<{ success: boolean; message: string }> => {
    const targetShift = cashShifts.find((s) => s.id === shiftId);
    if (!targetShift) return { success: false, message: 'Caja de turno no encontrada.' };

    const shiftLines = cashLines.filter((l) => l.shiftId === shiftId);
    if (shiftLines.length === 0) {
      return { success: false, message: 'La caja de turno no posee líneas registradas.' };
    }

    const openLines = shiftLines.filter((l) => l.status === 'Abierta');
    if (openLines.length > 0) {
      return {
        success: false,
        message: `No se puede cerrar la Caja de Turno. Existen ${openLines.length} línea(s) en estado "Abierta" (${openLines.map((l) => l.boxType).join(', ')}). Debe cerrarlas primero.`,
      };
    }

    const totalDiff = shiftLines.reduce((acc, l) => acc + (l.difference || 0), 0);
    const nowStr = getNowStr();

    const updatedShift: CashShift = {
      ...targetShift,
      status: 'Cerrada' as const,
      closedAt: nowStr,
      totalDifference: totalDiff,
    };

    await cashService.saveShift(updatedShift);

    setCashShifts((prev) =>
      prev.map((s) => (s.id === shiftId ? updatedShift : s))
    );

    return { success: true, message: `Caja de turno "${targetShift.name}" cerrada correctamente.` };
  };

  // Cierre atómico de Turno en Ciego (cierra todas las líneas con los montos reales declarados sin exposición previa del teórico)
  const closeCashShiftBlind = async (
    shiftId: string,
    declaredLines: { lineId: string; realAmount: number; notes?: string }[],
    shiftClosingNotes?: string
  ): Promise<{ success: boolean; message: string; totalDifference?: number }> => {
    const targetShift = cashShifts.find((s) => s.id === shiftId);
    if (!targetShift) return { success: false, message: 'Caja de turno no encontrada.' };

    const shiftLines = cashLines.filter((l) => l.shiftId === shiftId);
    if (shiftLines.length === 0) {
      return { success: false, message: 'La caja de turno no posee cajas registradas.' };
    }

    const declaredMap = new Map<string, { realAmount: number; notes?: string }>(
      declaredLines.map((d) => [d.lineId, { realAmount: d.realAmount, notes: d.notes }])
    );

    // Validar que todas las cajas abiertas tengan un monto real numérico declarado
    for (const line of shiftLines) {
      if (line.status === 'Abierta') {
        const decl = declaredMap.get(line.id);
        if (!decl || decl.realAmount === undefined || decl.realAmount === null || isNaN(decl.realAmount) || decl.realAmount < 0) {
          return {
            success: false,
            message: `Debe ingresar un monto real válido (>= $0) para la caja "${line.boxType}".`,
          };
        }
      }
    }

    const nowStr = getNowStr();
    const activeUser = users.find((u) => u.id === activeUserId);
    const updatedLinesMap = new Map<string, CashLine>();
    let totalDiff = 0;

    for (const line of shiftLines) {
      if (line.status === 'Abierta') {
        const decl = declaredMap.get(line.id)!;
        const theoreticalAmount =
          line.initialAmount + line.ticketsTotal - line.expensesTotal - line.withdrawalsTotal;
        const difference = decl.realAmount - theoreticalAmount;
        totalDiff += difference;

        const updatedLine: CashLine = {
          ...line,
          theoreticalAmount,
          realAmount: decl.realAmount,
          difference,
          differenceNotes: decl.notes?.trim() || undefined,
          status: 'Cerrada',
          closedAt: nowStr,
        };

        await cashService.saveLine(updatedLine);
        updatedLinesMap.set(line.id, updatedLine);

        if (difference !== 0) {
          const createdLog = await auditLogsService.create({
            timestamp: nowStr,
            userId: activeUserId,
            userName: activeUser?.name || 'Administrador',
            action: 'Cierre en Ciego con Diferencia',
            entityType: 'pago',
            entityId: line.id,
            oldValue: `Teórico: $${theoreticalAmount}`,
            newValue: `Real: $${decl.realAmount} (Dif: ${difference > 0 ? '+' : ''}$${difference})`,
            details: `Cierre a ciegas de caja "${line.boxType}" en turno "${targetShift.name}".${decl.notes ? ` Obs: ${decl.notes.trim()}` : ''}`,
          });
          setAuditLogs((prev) => [createdLog, ...prev]);
        }
      } else {
        totalDiff += line.difference || 0;
      }
    }

    setCashLines((prev) => prev.map((l) => updatedLinesMap.get(l.id) || l));

    const combinedNotes = [targetShift.notes, shiftClosingNotes?.trim() ? `Cierre: ${shiftClosingNotes.trim()}` : '']
      .filter(Boolean)
      .join(' | ');

    const updatedShift: CashShift = {
      ...targetShift,
      status: 'Cerrada',
      closedAt: nowStr,
      totalDifference: totalDiff,
      notes: combinedNotes || targetShift.notes,
    };

    await cashService.saveShift(updatedShift);
    setCashShifts((prev) => prev.map((s) => (s.id === shiftId ? updatedShift : s)));

    return {
      success: true,
      totalDifference: totalDiff,
      message: `Turno "${targetShift.name}" cerrado en ciego correctamente. Ya puede consultar el detalle y movimientos de cada caja.`,
    };
  };

  const reconcileCashShift = async (shiftId: string): Promise<{ success: boolean; message: string }> => {
    const targetShift = cashShifts.find((s) => s.id === shiftId);
    if (!targetShift) return { success: false, message: 'Caja de turno no encontrada.' };

    const activeUser = users.find((u) => u.id === activeUserId);
    const nowStr = getNowStr();

    const updatedShift: CashShift = {
      ...targetShift,
      status: 'Conciliada' as const,
      reconciledAt: nowStr,
      reconciledByUserName: activeUser?.name || 'Usuario Autenticado',
    };

    await cashService.saveShift(updatedShift);

    setCashShifts((prev) =>
      prev.map((s) => (s.id === shiftId ? updatedShift : s))
    );

    const shiftLines = cashLines.filter((l) => l.shiftId === shiftId);
    for (const line of shiftLines) {
      const updatedLine: CashLine = { ...line, status: 'Conciliada' };
      await cashService.saveLine(updatedLine);
    }

    setCashLines((prev) =>
      prev.map((l) => (l.shiftId === shiftId ? { ...l, status: 'Conciliada' as const } : l))
    );

    return { success: true, message: `Caja de turno "${targetShift.name}" conciliada exitosamente.` };
  };

  const voidCashShift = async (shiftId: string, reason: string): Promise<{ success: boolean; message: string }> => {
    const targetShift = cashShifts.find((s) => s.id === shiftId);
    if (!targetShift) return { success: false, message: 'Caja de turno no encontrada.' };

    const updatedShift: CashShift = {
      ...targetShift,
      status: 'Anulada' as const,
      voidReason: reason,
    };

    await cashService.saveShift(updatedShift);

    setCashShifts((prev) =>
      prev.map((s) => (s.id === shiftId ? updatedShift : s))
    );

    return { success: true, message: `Caja de turno "${targetShift.name}" anulada.` };
  };

  const addOrUpdateOperativeCashBox = async (box: Partial<OperativeCashBox>): Promise<{ success: boolean; message: string; box?: OperativeCashBox }> => {
    if (!box.name?.trim()) return { success: false, message: 'El nombre de la caja operativa es obligatorio.' };
    const saved = await cashService.saveOperativeCashBox(box);
    if (!saved) return { success: false, message: 'Error al guardar la caja operativa en Supabase.' };

    setOperativeCashBoxes((prev) => {
      const idx = prev.findIndex((b) => b.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved];
    });
    return { success: true, message: `Caja operativa "${saved.name}" guardada correctamente.`, box: saved };
  };

  const toggleOperativeCashBoxActive = async (id: string, active: boolean): Promise<{ success: boolean; message: string }> => {
    const ok = await cashService.toggleOperativeCashBoxActive(id, active);
    if (!ok) return { success: false, message: 'Error al cambiar estado de la caja operativa.' };
    setOperativeCashBoxes((prev) => prev.map((b) => (b.id === id ? { ...b, active } : b)));
    return { success: true, message: `Caja operativa ${active ? 'activada' : 'desactivada'} correctamente.` };
  };

  const deleteOperativeCashBox = async (id: string): Promise<{ success: boolean; message: string }> => {
    const targetBox = operativeCashBoxes.find((b) => b.id === id);
    const boxName = targetBox?.name?.toLowerCase() || '';
    const isUsed = cashLines.some((l) => l.boxType.toLowerCase() === boxName);
    if (isUsed) {
      await cashService.toggleOperativeCashBoxActive(id, false);
      setOperativeCashBoxes((prev) => prev.map((b) => (b.id === id ? { ...b, active: false } : b)));
      return { success: true, message: 'La caja operativa tiene registros históricos de turnos, por lo que fue desactivada para preservar la auditoría.' };
    }
    const ok = await cashService.deleteOperativeCashBox(id);
    if (!ok) return { success: false, message: 'Error al eliminar la caja operativa.' };
    setOperativeCashBoxes((prev) => prev.filter((b) => b.id !== id));
    return { success: true, message: 'Caja operativa eliminada correctamente.' };
  };

  const addOrUpdateMasterCashBox = async (box: Partial<MasterCashBox>): Promise<{ success: boolean; message: string; box?: MasterCashBox }> => {
    if (!box.name?.trim()) return { success: false, message: 'El nombre de la caja maestra es obligatorio.' };
    const saved = await cashService.saveMasterCashBox(box);
    if (!saved) return { success: false, message: 'Error al guardar la caja maestra en Supabase.' };

    setMasterCashBoxes((prev) => {
      const idx = prev.findIndex((b) => b.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [...prev, saved];
    });
    return { success: true, message: `Caja maestra "${saved.name}" guardada correctamente.`, box: saved };
  };

  const toggleMasterCashBoxActive = async (id: string, active: boolean): Promise<{ success: boolean; message: string }> => {
    const ok = await cashService.toggleMasterCashBoxActive(id, active);
    if (!ok) return { success: false, message: 'Error al cambiar estado de la caja maestra.' };
    setMasterCashBoxes((prev) => prev.map((b) => (b.id === id ? { ...b, active } : b)));
    return { success: true, message: `Caja maestra ${active ? 'activada' : 'desactivada'} correctamente.` };
  };

  const deleteMasterCashBox = async (id: string): Promise<{ success: boolean; message: string }> => {
    const hasMovements = cashMovements.some((m) => m.targetMasterBoxId === id);
    if (hasMovements) {
      await cashService.toggleMasterCashBoxActive(id, false);
      setMasterCashBoxes((prev) => prev.map((b) => (b.id === id ? { ...b, active: false } : b)));
      return { success: true, message: 'La caja maestra tiene retiros históricos registrados, por lo que fue desactivada para preservar la auditoría.' };
    }
    const ok = await cashService.deleteMasterCashBox(id);
    if (!ok) return { success: false, message: 'Error al eliminar la caja maestra.' };
    setMasterCashBoxes((prev) => prev.filter((b) => b.id !== id));
    return { success: true, message: 'Caja maestra eliminada correctamente.' };
  };

  // ----------------------------------------------------
  // RESERVAS DE MESAS (AISLADAS POR CONCESIÓN)
  // ----------------------------------------------------
  const [restaurantTables, setRestaurantTables] = useState<RestaurantTable[]>([]);

  const [allReservations, setAllReservations] = useState<Reservation[]>(() => {
    try {
      const saved = localStorage.getItem('plegma_reservations');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_RESERVATIONS;
  });

  const reservations = allReservations.filter((r) => matchesActiveCenter(r.centerId));

  useEffect(() => {
    try {
      localStorage.setItem('plegma_reservations', JSON.stringify(allReservations));
    } catch (e) { }
  }, [allReservations]);

  // [A04] Transición a Histórica: cron/effect que cambia 'Confirmada' pasadas a 'Histórica'
  useEffect(() => {
    const checkPastReservations = () => {
      const now = new Date();
      setAllReservations((prev) => {
        let changed = false;
        const updated = prev.map((res) => {
          if (res.status === 'Confirmada') {
            const resTime = new Date(res.dateTime.replace(' ', 'T'));
            if (!isNaN(resTime.getTime()) && resTime < now) {
              changed = true;
              return { ...res, status: 'Histórica' as const };
            }
          }
          return res;
        });
        return changed ? updated : prev;
      });
    };

    checkPastReservations();
    const interval = setInterval(checkPastReservations, 60000); // Re-check every minute
    return () => clearInterval(interval);
  }, []);

  // [A06] Control de Overbooking (Doble Reserva en misma mesa +/- 2 horas)
  const checkOverbooking = (tableId: string, dateTimeStr: string, excludeReservationId?: string): boolean => {
    const targetTime = new Date(dateTimeStr.replace(' ', 'T')).getTime();
    if (isNaN(targetTime)) return false;

    const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

    return reservations.some((r) => {
      if (r.id === excludeReservationId) return false;
      if (r.tableId !== tableId) return false;
      if (r.status !== 'Confirmada') return false;

      const existingTime = new Date(r.dateTime.replace(' ', 'T')).getTime();
      if (isNaN(existingTime)) return false;

      const diff = Math.abs(targetTime - existingTime);
      return diff < TWO_HOURS_MS;
    });
  };

  const addReservation = (data: Omit<Reservation, 'id' | 'createdAt' | 'createdByUserId' | 'createdByUserName' | 'status'>) => {
    // [R01] Obligatoriedad de Fecha/Hora
    if (!data.dateTime || !data.dateTime.trim()) {
      return { success: false, message: 'Debe ingresar la Fecha y Hora de la reserva (R01).' };
    }

    // [R02] Obligatoriedad de Mesa
    if (!data.tableId) {
      return { success: false, message: 'Debe asignar una mesa válida de la lista (R02).' };
    }

    // [R03] Obligatoriedad de Comensales
    if (!data.guestsCount || data.guestsCount < 1) {
      return { success: false, message: 'La cantidad de comensales debe ser de al menos 1 persona (R03).' };
    }

    // [A06] Control de Overbooking
    if (checkOverbooking(data.tableId, data.dateTime)) {
      const table = restaurantTables.find((t) => t.id === data.tableId);
      return {
        success: false,
        message: `Overbooking bloqueado (A06): La mesa "${table?.name || data.tableName}" ya posee una reserva confirmada en un rango cercano a la hora solicitada.`,
      };
    }

    const activeUser = users.find((u) => u.id === activeUserId);
    const nowStr = getNowStr();
    const centerMeta = getEffectiveCenterMeta();

    const newRes: Reservation = {
      ...data,
      id: 'res-' + Date.now(),
      status: 'Confirmada', // [A01] Estado inicial Confirmada
      createdByUserId: activeUserId, // [A02] Auditoría de Carga
      createdByUserName: activeUser?.name || 'Usuario Autenticado',
      createdAt: nowStr, // [A03] Timestamp SYS
      centerId: centerMeta.centerId,
      centerName: centerMeta.centerName,
    };

    setAllReservations((prev) => [newRes, ...prev]);
    return { success: true, message: `Reserva para "${data.clientName}" registrada exitosamente.`, reservation: newRes };
  };

  const updateReservation = (updatedRes: Reservation) => {
    const target = reservations.find((r) => r.id === updatedRes.id);
    if (!target) return { success: false, message: 'Reserva no encontrada.' };

    // [R05] Inmutabilidad de Históricas (Salvo admin)
    if (target.status === 'Histórica' && userRole !== 'admin') {
      return { success: false, message: 'Las reservas históricas están bloqueadas para edición (R05).' };
    }

    // [A06] Control de Overbooking al editar
    if (updatedRes.status === 'Confirmada' && checkOverbooking(updatedRes.tableId, updatedRes.dateTime, updatedRes.id)) {
      return {
        success: false,
        message: `Overbooking bloqueado (A06): La mesa "${updatedRes.tableName}" ya posee otra reserva confirmada en ese rango horario.`,
      };
    }

    const nowStr = getNowStr();
    const activeUser = users.find((u) => u.id === activeUserId);
    const changes: string[] = [];

    if (target.dateTime !== updatedRes.dateTime) changes.push(`Fecha/Hora: '${target.dateTime}' ➔ '${updatedRes.dateTime}'`);
    if (target.tableId !== updatedRes.tableId) changes.push(`Mesa: '${target.tableName}' ➔ '${updatedRes.tableName}'`);
    if (target.guestsCount !== updatedRes.guestsCount) changes.push(`Comensales: ${target.guestsCount} ➔ ${updatedRes.guestsCount} pax`);
    if (target.notes !== updatedRes.notes) changes.push(`Notas modificadas`);
    if (target.status !== updatedRes.status) changes.push(`Estado: '${target.status}' ➔ '${updatedRes.status}'`);

    const newLogItem: ReservationLog = {
      id: 'log-' + Date.now(),
      timestamp: nowStr,
      userId: activeUserId,
      userName: activeUser?.name || 'Usuario Autenticado',
      action: 'Edición de Reserva',
      details: changes.length > 0 ? changes.join(' | ') : 'Edición general de la reserva.',
    };

    const finalRes: Reservation = {
      ...updatedRes,
      updatedByUserId: activeUserId,
      updatedByUserName: activeUser?.name || 'Usuario Autenticado',
      updatedAt: nowStr,
      logs: [newLogItem, ...(target.logs || [])],
    };

    setAllReservations((prev) => prev.map((r) => (r.id === updatedRes.id ? finalRes : r)));
    return { success: true, message: `Reserva para "${updatedRes.clientName}" actualizada correctamente.` };
  };

  const cancelReservation = (reservationId: string, cancelReason: string) => {
    const target = reservations.find((r) => r.id === reservationId);
    if (!target) return { success: false, message: 'Reserva no encontrada.' };

    const nowStr = getNowStr();
    const activeUser = users.find((u) => u.id === activeUserId);
    const userName = activeUser?.name || 'Usuario Autenticado';

    const logItem: ReservationLog = {
      id: 'log-' + Date.now(),
      timestamp: nowStr,
      userId: activeUserId,
      userName,
      action: 'Cancelación de Reserva',
      details: `Reserva cancelada. Motivo: ${cancelReason}`,
    };

    setAllReservations((prev) =>
      prev.map((r) =>
        r.id === reservationId
          ? {
            ...r,
            status: 'Cancelada' as const,
            cancelReason,
            updatedByUserId: activeUserId,
            updatedByUserName: userName,
            updatedAt: nowStr,
            logs: [logItem, ...(r.logs || [])],
          }
          : r
      )
    );

    return { success: true, message: `Reserva de "${target.clientName}" fue cancelada.` };
  };

  const markReservationFulfilled = (reservationId: string, okNotes?: string) => {
    const target = reservations.find((r) => r.id === reservationId);
    if (!target) return { success: false, message: 'Reserva no encontrada.' };
    if (target.status === 'Cancelada') return { success: false, message: 'No se puede marcar cumplida una reserva cancelada.' };

    const nowStr = getNowStr();
    const activeUser = users.find((u) => u.id === activeUserId);
    const userName = activeUser?.name || 'Usuario Autenticado';

    const logItem: ReservationLog = {
      id: 'log-' + Date.now(),
      timestamp: nowStr,
      userId: activeUserId,
      userName,
      action: 'OK de Cumplimiento (Check-in)',
      details: `Reserva confirmada OK y marcada como CUMPLIDA. Usuario: ${userName}.${okNotes ? ` Nota OK: ${okNotes}` : ''}`,
    };

    setAllReservations((prev) =>
      prev.map((r) =>
        r.id === reservationId
          ? {
            ...r,
            status: 'Cumplida' as const,
            fulfilledByUserId: activeUserId,
            fulfilledByUserName: userName,
            fulfilledAt: nowStr,
            fulfilledOkNotes: okNotes?.trim() || undefined,
            updatedByUserId: activeUserId,
            updatedByUserName: userName,
            updatedAt: nowStr,
            logs: [logItem, ...(r.logs || [])],
          }
          : r
      )
    );

    return { success: true, message: `OK de Cumplimiento registrado exitosamente por ${userName} para "${target.clientName}".` };
  };

  const [siteConfigs, setSiteConfigs] = useState<SiteConfig[]>([]);
  const [tableConfigs, setTableConfigs] = useState<RestaurantTableConfig[]>([]);
  const [saleTypeConfigs, setSaleTypeConfigs] = useState<SaleTypeConfig[]>([]);

  useEffect(() => {
    setRestaurantTables(
      tableConfigs.map((t) => ({
        id: t.id,
        name: t.name,
        capacity: t.capacity,
        zone: t.siteName || 'Salón',
        active: t.active,
      }))
    );
  }, [tableConfigs]);

  useEffect(() => {
    if (!activeCenterId) return;
    posConfigService.getSites().then((data) => {
      setSiteConfigs(data);
    });
    posConfigService.getTables().then((data) => {
      setTableConfigs(data);
    });
    posConfigService.getSaleTypes().then((data) => {
      setSaleTypeConfigs(data);
    });
  }, [activeCenterId]);

  // SITIOS METHODS
  const addSiteConfig = async (data: Omit<SiteConfig, 'id'>) => {
    if (!data.name || !data.name.trim()) {
      return { success: false, message: 'El nombre del sitio es obligatorio (R-S01).' };
    }
    const exists = siteConfigs.some((s) => s.name.toLowerCase() === data.name.trim().toLowerCase());
    if (exists) {
      return { success: false, message: `Ya existe un sitio registrado con el nombre "${data.name}" (R-S01).` };
    }
    if (data.order < 0) {
      return { success: false, message: 'El orden debe ser mayor o igual a 0 (R-S03).' };
    }

    const saved = await posConfigService.createSite({
      ...data,
      name: data.name.trim(),
    });

    const newSite: SiteConfig = saved || {
      ...data,
      id: 'site-' + Date.now(),
      name: data.name.trim(),
    };

    setSiteConfigs((prev) => [...prev.filter((s) => s.id !== newSite.id), newSite].sort((a, b) => a.order - b.order));
    return { success: true, message: `Sitio "${newSite.name}" creado exitosamente.` };
  };

  const updateSiteConfig = async (updatedSite: SiteConfig) => {
    if (!updatedSite.name || !updatedSite.name.trim()) {
      return { success: false, message: 'El nombre del sitio es obligatorio.' };
    }
    const exists = siteConfigs.some((s) => s.id !== updatedSite.id && s.name.toLowerCase() === updatedSite.name.trim().toLowerCase());
    if (exists) {
      return { success: false, message: `Ya existe otro sitio con el nombre "${updatedSite.name}" (R-S01).` };
    }
    if (updatedSite.order < 0) {
      return { success: false, message: 'El orden debe ser mayor o igual a 0 (R-S03).' };
    }

    if (!updatedSite.id.startsWith('site-')) {
      await posConfigService.updateSite(updatedSite.id, updatedSite);
    }

    setSiteConfigs((prev) =>
      prev.map((s) => (s.id === updatedSite.id ? { ...updatedSite, name: updatedSite.name.trim() } : s)).sort((a, b) => a.order - b.order)
    );

    // Propagate site name changes to tableConfigs (A-S03)
    setTableConfigs((prev) =>
      prev.map((t) => (t.siteId === updatedSite.id ? { ...t, siteName: updatedSite.name.trim() } : t))
    );

    return { success: true, message: `Sitio "${updatedSite.name}" actualizado correctamente.` };
  };

  const toggleSiteStatus = async (siteId: string) => {
    const target = siteConfigs.find((s) => s.id === siteId);
    if (!target) return { success: false, message: 'Sitio no encontrado.' };

    const newStatus = !target.active;
    if (!siteId.startsWith('site-')) {
      await posConfigService.updateSite(siteId, { active: newStatus });
    }
    setSiteConfigs((prev) => prev.map((s) => (s.id === siteId ? { ...s, active: newStatus } : s)));

    return { success: true, message: `Sitio "${target.name}" ${newStatus ? 'activado' : 'desactivado'}.` };
  };

  const deleteSiteConfig = async (siteId: string) => {
    const target = siteConfigs.find((s) => s.id === siteId);
    if (!target) return { success: false, message: 'Sitio no encontrado.' };

    // [R-S02] Bloqueo de Borrado si tiene mesas asociadas
    const hasTables = tableConfigs.some((t) => t.siteId === siteId);
    if (hasTables) {
      return { success: false, message: `No se permite eliminar el sitio "${target.name}" porque posee mesas asociadas (R-S02).` };
    }

    if (!siteId.startsWith('site-')) {
      await posConfigService.deleteSite(siteId);
    }

    setSiteConfigs((prev) => prev.filter((s) => s.id !== siteId));
    return { success: true, message: `Sitio "${target.name}" eliminado.` };
  };

  // MESAS METHODS
  const addTableConfig = async (data: Omit<RestaurantTableConfig, 'id' | 'isFree'>) => {
    if (!data.number || !data.number.trim()) {
      return { success: false, message: 'El número o código de mesa es obligatorio (R-M01).' };
    }
    const exists = tableConfigs.some((t) => t.number.toLowerCase() === data.number.trim().toLowerCase());
    if (exists) {
      return { success: false, message: `El número de mesa "${data.number}" ya existe (R-M01).` };
    }
    if (!data.capacity || data.capacity <= 0) {
      return { success: false, message: 'La capacidad debe ser un número entero mayor a 0 (R-M02).' };
    }
    const targetSite = siteConfigs.find((s) => s.id === data.siteId && s.active);
    if (!targetSite) {
      return { success: false, message: 'El sitio seleccionado no existe o está inactivo (R-M03 / A-S01).' };
    }

    const saved = await posConfigService.createTable({
      ...data,
      number: data.number.trim(),
      siteName: targetSite.name,
      isFree: true,
      active: true,
    });

    const newTable: RestaurantTableConfig = saved || {
      ...data,
      id: 'tbl-cfg-' + Date.now(),
      number: data.number.trim(),
      siteName: targetSite.name,
      isFree: true,
      active: true,
    };

    setTableConfigs((prev) => [...prev.filter((t) => t.id !== newTable.id), newTable]);
    return { success: true, message: `Mesa "${newTable.number}" creada exitosamente.` };
  };

  const updateTableConfig = async (updatedTable: RestaurantTableConfig) => {
    if (!updatedTable.number || !updatedTable.number.trim()) {
      return { success: false, message: 'El número de mesa es obligatorio.' };
    }
    const exists = tableConfigs.some((t) => t.id !== updatedTable.id && t.number.toLowerCase() === updatedTable.number.trim().toLowerCase());
    if (exists) {
      return { success: false, message: `Ya existe otra mesa con el número "${updatedTable.number}" (R-M01).` };
    }
    if (!updatedTable.capacity || updatedTable.capacity <= 0) {
      return { success: false, message: 'La capacidad debe ser mayor a 0 (R-M02).' };
    }
    const targetSite = siteConfigs.find((s) => s.id === updatedTable.siteId);
    if (!targetSite) {
      return { success: false, message: 'El sitio asignado no es válido (R-M03).' };
    }

    const finalTable = { ...updatedTable, number: updatedTable.number.trim(), siteName: targetSite.name };
    if (!updatedTable.id.startsWith('tbl-')) {
      await posConfigService.updateTable(updatedTable.id, finalTable);
    }
    setTableConfigs((prev) => prev.map((t) => (t.id === updatedTable.id ? finalTable : t)));
    return { success: true, message: `Mesa "${updatedTable.number}" actualizada correctamente.` };
  };

  const toggleTableStatus = async (tableId: string) => {
    const target = tableConfigs.find((t) => t.id === tableId);
    if (!target) return { success: false, message: 'Mesa no encontrada.' };

    const newActive = !target.active;
    if (!tableId.startsWith('tbl-')) {
      await posConfigService.updateTable(tableId, { active: newActive });
    }
    setTableConfigs((prev) => prev.map((t) => (t.id === tableId ? { ...t, active: newActive } : t)));
    return { success: true, message: `Mesa "${target.number}" ${newActive ? 'activada' : 'desactivada'}.` };
  };

  const toggleTableFree = async (tableId: string) => {
    const target = tableConfigs.find((t) => t.id === tableId);
    if (!target) return { success: false, message: 'Mesa no encontrada.' };

    const newFree = !target.isFree;
    if (!tableId.startsWith('tbl-')) {
      await posConfigService.updateTable(tableId, { isFree: newFree });
    }
    setTableConfigs((prev) => prev.map((t) => (t.id === tableId ? { ...t, isFree: newFree } : t)));
    return { success: true, message: `Mesa "${target.number}" marcada como ${newFree ? 'Libre' : 'Ocupada/No Libre'}.` };
  };

  const deleteTableConfig = async (tableId: string) => {
    const target = tableConfigs.find((t) => t.id === tableId);
    if (!target) return { success: false, message: 'Mesa no encontrada.' };

    // [R-M04] Proteccion de Integridad Referencial (si tiene reservas asociadas)
    const hasReservations = reservations.some((r) => r.tableId === tableId);
    if (hasReservations) {
      return { success: false, message: `No se permite eliminar la mesa "${target.number}" porque registra historial de reservas asociadas (R-M04).` };
    }

    if (!tableId.startsWith('tbl-')) {
      await posConfigService.deleteTable(tableId);
    }

    setTableConfigs((prev) => prev.filter((t) => t.id !== tableId));
    return { success: true, message: `Mesa "${target.number}" eliminada.` };
  };

  // TIPOS DE VENTA METHODS
  const addSaleTypeConfig = async (data: Omit<SaleTypeConfig, 'id'>) => {
    if (!data.name || !data.name.trim()) {
      return { success: false, message: 'El nombre del tipo de venta es obligatorio (R-TV01).' };
    }
    const exists = saleTypeConfigs.some((st) => st.name.toLowerCase() === data.name.trim().toLowerCase());
    if (exists) {
      return { success: false, message: `El tipo de venta "${data.name}" ya existe (R-TV01).` };
    }

    const saved = await posConfigService.createSaleType({
      ...data,
      name: data.name.trim(),
    });

    const newSt: SaleTypeConfig = saved || {
      ...data,
      id: 'st-' + Date.now(),
      name: data.name.trim(),
    };

    setSaleTypeConfigs((prev) => [...prev.filter((st) => st.id !== newSt.id), newSt]);
    return { success: true, message: `Tipo de Venta "${newSt.name}" registrado exitosamente.` };
  };

  const updateSaleTypeConfig = async (updatedSt: SaleTypeConfig) => {
    if (!updatedSt.name || !updatedSt.name.trim()) {
      return { success: false, message: 'El nombre del tipo de venta es obligatorio.' };
    }
    const exists = saleTypeConfigs.some((st) => st.id !== updatedSt.id && st.name.toLowerCase() === updatedSt.name.trim().toLowerCase());
    if (exists) {
      return { success: false, message: `Ya existe otro tipo de venta con el nombre "${updatedSt.name}" (R-TV01).` };
    }

    if (!updatedSt.id.startsWith('st-')) {
      await posConfigService.updateSaleType(updatedSt.id, updatedSt);
    }

    setSaleTypeConfigs((prev) => prev.map((st) => (st.id === updatedSt.id ? { ...updatedSt, name: updatedSt.name.trim() } : st)));
    return { success: true, message: `Tipo de Venta "${updatedSt.name}" actualizado correctamente.` };
  };

  const toggleSaleTypeStatus = async (stId: string) => {
    const target = saleTypeConfigs.find((st) => st.id === stId);
    if (!target) return { success: false, message: 'Tipo de Venta no encontrado.' };

    const newActive = !target.active;
    if (!stId.startsWith('st-')) {
      await posConfigService.updateSaleType(stId, { active: newActive });
    }
    setSaleTypeConfigs((prev) => prev.map((st) => (st.id === stId ? { ...st, active: newActive } : st)));
    return { success: true, message: `Tipo de Venta "${target.name}" ${newActive ? 'activado' : 'desactivado'}.` };
  };

  const deleteSaleTypeConfig = async (stId: string) => {
    const target = saleTypeConfigs.find((st) => st.id === stId);
    if (!target) return { success: false, message: 'Tipo de Venta no encontrado.' };

    if (!stId.startsWith('st-')) {
      await posConfigService.deleteSaleType(stId);
    }

    setSaleTypeConfigs((prev) => prev.filter((st) => st.id !== stId));
    return { success: true, message: `Tipo de Venta "${target.name}" eliminado.` };
  };

  // ----------------------------------------------------
  // GRUPOS DE OPCIONES Y MODIFICADORES (COMANDAS V2.0)
  // ----------------------------------------------------
  const [productOptionGroups, setProductOptionGroups] = useState<ProductOptionGroup[]>(() => {
    try {
      const saved = localStorage.getItem('plegma_option_groups');
      if (saved) {
        const parsed: ProductOptionGroup[] = JSON.parse(saved);
        // Force grp-002 (Acompañamiento) to have selectionType: 'multiple'
        return parsed.map((g) =>
          g.id === 'grp-002' ? { ...g, selectionType: 'multiple' } : g
        );
      }
    } catch (e) { }
    return INITIAL_OPTION_GROUPS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('plegma_option_groups', JSON.stringify(productOptionGroups));
    } catch (e) { }
  }, [productOptionGroups]);

  const addProductOptionGroup = (group: ProductOptionGroup) => {
    setProductOptionGroups((prev) => [...prev, group]);
    return { success: true, message: `Grupo "${group.name}" creado exitosamente.` };
  };

  const addOptionToGroup = (groupId: string, option: ProductOption) => {
    setProductOptionGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, options: [...g.options, option] } : g))
    );
    return { success: true, message: `Opción "${option.name}" agregada.` };
  };

  const deleteOptionFromGroup = (groupId: string, optionId: string) => {
    setProductOptionGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, options: g.options.filter((o) => o.id !== optionId) } : g))
    );
    return { success: true, message: `Opción eliminada.` };
  };

  const toggleOptionGroupActive = (groupId: string) => {
    setProductOptionGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, active: !g.active } : g))
    );
    return { success: true, message: `Estado de grupo actualizado.` };
  };

  const toggleGroupSelectionType = (groupId: string) => {
    setProductOptionGroups((prev) =>
      prev.map((g) => {
        if (g.id === groupId) {
          const nextType: 'single' | 'multiple' = g.selectionType === 'multiple' ? 'single' : 'multiple';
          return { ...g, selectionType: nextType };
        }
        return g;
      })
    );
    return {
      success: true,
      message: 'Tipo de selección de grupo actualizado.',
    };
  };

  // ----------------------------------------------------
  // PRODUCTOS DE VENTA (CARTA) Y PRODUCCIONES
  // ----------------------------------------------------
  const [saleProducts, setSaleProducts] = useState<SaleProduct[]>([]);
  useEffect(() => {
    saleProductsRef.current = saleProducts;
  }, [saleProducts]);
  const [productionProducts, setProductionProducts] = useState<ProductionProduct[]>([]);

  const addOrUpdateSaleProduct = async (product: SaleProduct): Promise<{ success: boolean; message: string; product?: SaleProduct }> => {
    try {
      const saved = await saleProductsService.save(product);
      if (saved) {
        setSaleProducts((prev) => {
          const idx = prev.findIndex((p) => p.id === saved.id || (product.id && p.id === product.id));
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = saved;
            return copy;
          }
          return [saved, ...prev];
        });
        showToast(`Producto "${saved.name}" guardado exitosamente.`, 'success');
        return { success: true, message: 'Producto guardado.', product: saved };
      }
      showToast('Error al guardar el producto en Supabase.', 'error');
      return { success: false, message: 'Error al guardar el producto.' };
    } catch (err: any) {
      showToast(err.message || 'Error al guardar producto.', 'error');
      return { success: false, message: err.message };
    }
  };

  const deleteSaleProduct = async (productId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const targetProd = saleProducts.find((p) => p.id === productId);
      const ok = await saleProductsService.delete(productId);
      if (ok) {
        if (targetProd?.code) {
          // Eliminar físicamente los archivos de Storage que no sean compartidos por otros productos
          storageService.deleteProductFolder(targetProd.code, productId).catch((err) => {
            console.warn('Error al limpiar archivos en Storage para producto eliminado:', err);
          });
        }
        setSaleProducts((prev) => prev.filter((p) => p.id !== productId));
        showToast('Producto eliminado correctamente.', 'success');
        return { success: true, message: 'Producto eliminado.' };
      }
      showToast('No se pudo eliminar el producto.', 'error');
      return { success: false, message: 'No se pudo eliminar el producto.' };
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar producto.', 'error');
      return { success: false, message: err.message };
    }
  };

  const toggleSaleProductActive = async (productId: string): Promise<{ success: boolean; message: string }> => {
    const prod = saleProducts.find((p) => p.id === productId);
    if (!prod) return { success: false, message: 'Producto no encontrado.' };
    const newActive = !prod.active;
    setSaleProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, active: newActive } : p))
    );
    const ok = await saleProductsService.toggleActive(productId, newActive);
    if (ok) {
      showToast(`Producto ${newActive ? 'activado' : 'inactivado'} correctamente.`, 'success');
      return { success: true, message: 'Estado actualizado.' };
    }
    return { success: false, message: 'Error al actualizar estado.' };
  };

  const duplicateSaleProduct = async (productId: string): Promise<{ success: boolean; message: string; product?: SaleProduct }> => {
    const prod = saleProducts.find((p) => p.id === productId);
    if (!prod) return { success: false, message: 'Producto no encontrado.' };
    const recipeToCopy = prod.recipe || prod.recipeComponents || [];
    const duplicatedRecipes = recipeToCopy.map((rc) => ({
      ...rc,
      id: '',
    }));
    const nextCode = saleProductsService.generateNextCode(prod.productType, saleProducts);
    const baseName = (prod.name || '').replace(/(\s*\(Copia\))+$/i, '').trim();
    const duplicated: SaleProduct = {
      ...prod,
      id: '',
      code: nextCode,
      name: `${baseName} (Copia)`,
      recipe: duplicatedRecipes,
      recipeComponents: duplicatedRecipes,
    };
    return await addOrUpdateSaleProduct(duplicated);
  };

  const addOrUpdateProductionProduct = async (product: Partial<ProductionProduct>): Promise<{ success: boolean; message: string; product?: ProductionProduct }> => {
    try {
      const saved = await productionsService.save(product);
      if (saved) {
        setProductionProducts((prev) => {
          const idx = prev.findIndex((p) => p.id === saved.id || (product.id && p.id === product.id));
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = saved;
            return copy;
          }
          return [saved, ...prev];
        });

        // ----------------------------------------------------
        // ACTUALIZACIÓN EN CASCADA (Requerimiento 2):
        // Propagar cambios de Producción a Productos de Venta (Carta) y Combos
        // ----------------------------------------------------
        setSaleProducts((prevSales) => {
          return prevSales.map((sale) => {
            let hasChanges = false;
            const newRecipe = (sale.recipeComponents || sale.recipe || []).map((rc) => {
              const isProd = String(rc.componentType || '').toUpperCase().includes('PROD');
              if (isProd && rc.componentId === saved.id) {
                hasChanges = true;
                const newCost = Number(saved.costPrice ?? saved.unitCost ?? 0);
                return {
                  ...rc,
                  componentName: saved.name,
                  unit: saved.unit || rc.unit,
                  unitCost: newCost,
                  subtotal: Number((rc.quantity * newCost).toFixed(2)),
                };
              }
              return rc;
            });

            if (hasChanges) {
              const newCostPrice = Number(newRecipe.reduce((sum, r) => sum + r.subtotal, 0).toFixed(2));
              const sell = Number(sale.sellingPrice) || 0;
              const newProfitMargin = sell > 0 ? Number((((sell - newCostPrice) / sell) * 100).toFixed(2)) : 0;
              const updatedSale: SaleProduct = {
                ...sale,
                costPrice: newCostPrice,
                profitMargin: newProfitMargin,
                recipe: newRecipe,
                recipeComponents: newRecipe,
              };
              saleProductsService.save(updatedSale).catch((e) => console.warn('Error cascada venta por produccion:', e));
              return updatedSale;
            }
            return sale;
          });
        });

        setCombos((prevCombos) => {
          return prevCombos.map((combo) => {
            let hasChanges = false;
            const newSections = (combo.sections || []).map((sec) => {
              const newItems = (sec.items || []).map((it) => {
                const isProd = String(it.componentType || '').toUpperCase().includes('PROD');
                if (isProd && it.componentId === saved.id) {
                  hasChanges = true;
                  return {
                    ...it,
                    componentName: saved.name,
                    unit: saved.unit || it.unit,
                    unitCost: Number(saved.costPrice ?? saved.unitCost ?? 0),
                  };
                }
                return it;
              });
              return { ...sec, items: newItems };
            });

            if (hasChanges) {
              const updatedCombo = { ...combo, sections: newSections };
              combosService.save(updatedCombo).catch((e) => console.warn('Error cascada combo por produccion:', e));
              return updatedCombo;
            }
            return combo;
          });
        });

        showToast(`Producción "${saved.name}" guardada exitosamente.`, 'success');
        return { success: true, message: 'Producción guardada.', product: saved };
      }
      showToast('Error al guardar la producción en Supabase.', 'error');
      return { success: false, message: 'Error al guardar la producción.' };
    } catch (err: any) {
      showToast(err.message || 'Error al guardar producción.', 'error');
      return { success: false, message: err.message };
    }
  };

  const deleteProductionProduct = async (productId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const targetProd = productionProducts.find((p) => p.id === productId);
      const ok = await productionsService.delete(productId);
      if (ok) {
        if (targetProd?.code) {
          // Eliminar físicamente los archivos de Storage que no sean compartidos por otras producciones
          storageService.deleteProductionFolder(targetProd.code, productId).catch((err) => {
            console.warn('Error al limpiar archivos en Storage para producción eliminada:', err);
          });
        }
        setProductionProducts((prev) => prev.filter((p) => p.id !== productId));
        showToast('Producción eliminada correctamente.', 'success');
        return { success: true, message: 'Producción eliminada.' };
      }
      showToast('No se pudo eliminar la producción.', 'error');
      return { success: false, message: 'No se pudo eliminar la producción.' };
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar producción.', 'error');
      return { success: false, message: err.message };
    }
  };

  const toggleProductionProductActive = async (productId: string): Promise<{ success: boolean; message: string }> => {
    const prod = productionProducts.find((p) => p.id === productId);
    if (!prod) return { success: false, message: 'Producción no encontrada.' };
    const newActive = !prod.active;
    setProductionProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, active: newActive } : p))
    );
    const ok = await productionsService.toggleActive(productId, prod.active);
    if (ok) {
      showToast(`Producción ${newActive ? 'activada' : 'pausada'} correctamente.`, 'success');
      return { success: true, message: 'Estado actualizado.' };
    }
    return { success: false, message: 'Error al actualizar estado.' };
  };

  const duplicateProductionProduct = async (productId: string): Promise<{ success: boolean; message: string; product?: ProductionProduct }> => {
    const prod = productionProducts.find((p) => p.id === productId);
    if (!prod) return { success: false, message: 'Producción no encontrada.' };
    const duplicated = await productionsService.duplicate(productId, prod, productionProducts);
    if (duplicated) {
      setProductionProducts((prev) => [duplicated, ...prev]);
      showToast(`Producción "${duplicated.name}" duplicada con éxito.`, 'success');
      return { success: true, message: 'Producción duplicada.', product: duplicated };
    }
    showToast('No se pudo duplicar la producción.', 'error');
    return { success: false, message: 'Error al duplicar producción.' };
  };

  // ----------------------------------------------------
  // COMBOS (VENTAS > COMBOS)
  // ----------------------------------------------------
  const [combos, setCombos] = useState<Combo[]>([]);

  const addOrUpdateCombo = async (combo: Partial<Combo>): Promise<{ success: boolean; message: string; combo?: Combo }> => {
    try {
      const saved = await combosService.save(combo);
      if (saved) {
        setCombos((prev) => {
          const idx = prev.findIndex((c) => c.id === saved.id || (combo.id && c.id === combo.id));
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = saved;
            return copy;
          }
          return [saved, ...prev];
        });
        showToast(`Combo "${saved.name}" guardado exitosamente.`, 'success');
        return { success: true, message: 'Combo guardado.', combo: saved };
      }
      showToast('Error al guardar el combo en Supabase.', 'error');
      return { success: false, message: 'Error al guardar el combo.' };
    } catch (err: any) {
      showToast(err.message || 'Error al guardar combo.', 'error');
      return { success: false, message: err.message };
    }
  };

  const deleteCombo = async (comboId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const target = combos.find((c) => c.id === comboId);
      const ok = await combosService.delete(comboId, target?.code);
      if (ok) {
        setCombos((prev) => prev.filter((c) => c.id !== comboId));
        showToast('Combo eliminado correctamente.', 'success');
        return { success: true, message: 'Combo eliminado.' };
      }
      showToast('No se pudo eliminar el combo.', 'error');
      return { success: false, message: 'No se pudo eliminar el combo.' };
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar combo.', 'error');
      return { success: false, message: err.message };
    }
  };

  const toggleComboActive = async (comboId: string): Promise<{ success: boolean; message: string }> => {
    const c = combos.find((item) => item.id === comboId);
    if (!c) return { success: false, message: 'Combo no encontrado.' };
    const newActive = !c.active;
    setCombos((prev) =>
      prev.map((item) => (item.id === comboId ? { ...item, active: newActive } : item))
    );
    const ok = await combosService.toggleActive(comboId, newActive);
    if (ok) {
      showToast(`Combo ${newActive ? 'activado' : 'inactivado'} correctamente.`, 'success');
      return { success: true, message: 'Estado actualizado.' };
    }
    return { success: false, message: 'Error al actualizar estado.' };
  };

  const duplicateCombo = async (comboId: string): Promise<{ success: boolean; message: string; combo?: Combo }> => {
    const c = combos.find((item) => item.id === comboId);
    if (!c) return { success: false, message: 'Combo no encontrado.' };
    try {
      const duplicated = await combosService.duplicate(c, combos);
      if (duplicated) {
        setCombos((prev) => [duplicated, ...prev]);
        showToast(`Combo "${duplicated.name}" duplicado con éxito.`, 'success');
        return { success: true, message: 'Combo duplicado.', combo: duplicated };
      }
      showToast('Error al duplicar el combo.', 'error');
      return { success: false, message: 'Error al duplicar combo.' };
    } catch (err: any) {
      showToast(err.message || 'Error al duplicar combo.', 'error');
      return { success: false, message: err.message };
    }
  };

  // ----------------------------------------------------
  // PEDIDOS Y VENTAS (COMMERCIAL ENGINE)
  // ----------------------------------------------------
  const [saleOrders, setSaleOrders] = useState<SaleOrder[]>([]);

  const refreshSaleOrders = async () => {
    const status = offlineSyncService.getStatus(activeCenterId || undefined);
    if (!status.isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const snap = offlineSyncService.getSnapshot(activeCenterId || undefined);
      if (snap?.saleOrders) setSaleOrders(snap.saleOrders);
      return;
    }
    if (status.pendingCount > 0) {
      await offlineSyncService.flushQueue(activeCenterId || undefined, saleProducts);
    }
    try {
      const fetched = await saleOrdersService.getAll();
      setSaleOrders(fetched);
      offlineSyncService.saveSnapshotPatch({ saleOrders: fetched }, activeCenterId || undefined);
    } catch (err) {
      console.warn('Error al refrescar pedidos desde Supabase:', err);
      if (isLikelyNetworkError(err)) {
        offlineSyncService.markOffline();
      }
    }
  };

  const createSaleOrder = async (data: Omit<SaleOrder, 'id' | 'orderNumber' | 'createdAt' | 'status' | 'createdByUserId' | 'createdByUserName' | 't1CreatedAt'>): Promise<{ success: boolean; message: string; order?: SaleOrder }> => {
    // Validation: Mandatory open cash shift to take orders (Observacion 4)
    const activeShift = cashShifts.find((s) => s.status === 'Abierta');
    if (!activeShift) {
      return { success: false, message: 'No hay una Caja de Turno abierta. Es obligatorio realizar la Apertura de Caja para tomar e ingresar pedidos.' };
    }

    const saleType = saleTypeConfigs.find((st) => st.id === data.saleTypeId);

    // [R03] Requerimiento de Mesa si Tipo de Venta exige mesa
    if (saleType?.requiresTable && (!data.tableId || !data.tableId.trim())) {
      return { success: false, message: `El canal "${saleType.name}" requiere la asignación obligatoria de una mesa (R03).` };
    }

    // [R04] Requerimiento de Cliente si Tipo de Venta exige cliente
    if (saleType?.requiresClient && (!data.clientId || !data.clientId.trim())) {
      return { success: false, message: `El canal "${saleType.name}" requiere asociar un cliente obligatoriamente (R04).` };
    }

    // [R09] Validación de acompañamiento obligatorio
    for (const item of data.items) {
      if (item.requiresSideOption && (!item.sideOption || !item.sideOption.trim())) {
        return { success: false, message: `El producto "${item.productName}" requiere seleccionar un acompañamiento obligatorio (R09).` };
      }
    }

    const maxNum = saleOrders.reduce((max, o) => Math.max(max, o.orderNumber || 1000), 1000);
    const nextNum = maxNum + 1; // [A01] Correlativo autogenerado
    const nowStr = getNowStr(); // [A02] Timestamp SYS
    const activeUser = users.find((u) => u.id === activeUserId);

    // Dynamic Recalculation (A04) — excluye artículos anulados
    const recalculatedTotal = data.items.reduce(
      (acc, i) => acc + (i.isVoided ? 0 : i.subtotal),
      0
    );

    const orderToSave: SaleOrder = {
      ...data,
      id: '',
      orderNumber: nextNum,
      createdAt: nowStr,
      t1CreatedAt: nowStr, // T1: Inicio
      totalAmount: recalculatedTotal,
      status: (saleType?.initialOrderStatus as any) || 'Pendiente',
      createdByUserId: activeUserId,
      createdByUserName: activeUser?.name || 'Usuario Autenticado',
    };

    const isCurrentlyOffline =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline;

    let saved: SaleOrder | null = null;
    if (!isCurrentlyOffline) {
      try {
        saved = await saleOrdersService.save(orderToSave);
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          offlineSyncService.markOffline();
        }
      }
    }

    if (!saved) {
      const offlineOrder: SaleOrder = {
        ...orderToSave,
        id: `offline-ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      offlineSyncService.markOffline();
      setSaleOrders((prev) => [offlineOrder, ...prev]);
      offlineSyncService.applyLocalOrderChange(offlineOrder, saleProducts, activeCenterId || undefined);
      offlineSyncService.enqueue(
        'CREATE_ORDER',
        { order: offlineOrder, userId: activeUserId, userName: activeUser?.name },
        activeCenterId || undefined
      );
      return {
        success: true,
        message: `Sin conexión: Pedido #${offlineOrder.orderNumber} guardado en memoria local. Se enviará al volver internet.`,
        order: offlineOrder,
      };
    }

    setSaleOrders((prev) => [saved!, ...prev]);
    offlineSyncService.applyLocalOrderChange(saved, saleProducts, activeCenterId || undefined);

    // Sincronizar automáticamente con Monitor de Cocina (KDS) si contiene productos de fabricación
    kitchenService.syncOrderToKitchen(saved, saleProducts, activeUserId, activeUser?.name)
      .catch((err) => console.warn('Advertencia al sincronizar cocina en creación de pedido:', err));

    return { success: true, message: `Pedido #${saved.orderNumber || nextNum} registrado exitosamente.`, order: saved };
  };

  const updateSaleOrder = async (updatedOrder: SaleOrder): Promise<{ success: boolean; message: string }> => {
    const target = saleOrders.find((o) => o.id === updatedOrder.id);
    if (!target) return { success: false, message: 'Pedido no encontrado.' };

    // [R08] Inmutabilidad de Pedido Facturado (salvo admin)
    if (target.status === 'Facturado' && userRole !== 'admin') {
      return { success: false, message: 'Los pedidos facturados están bloqueados para modificaciones (R08).' };
    }

    // Dynamic Recalculation (A04) — excluye artículos anulados
    const recalculatedTotal = updatedOrder.items.reduce(
      (acc, i) => acc + (i.isVoided ? 0 : i.subtotal),
      0
    );
    const finalOrderPayload = { ...updatedOrder, totalAmount: recalculatedTotal };
    const activeUser = users.find((u) => u.id === activeUserId);

    const isCurrentlyOffline =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
      finalOrderPayload.id.startsWith('offline-');

    let saved: SaleOrder | null = null;
    if (!isCurrentlyOffline) {
      try {
        saved = await saleOrdersService.save(finalOrderPayload);
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          offlineSyncService.markOffline();
        }
      }
    }

    if (!saved) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        offlineSyncService.markOffline();
      }
      setSaleOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? finalOrderPayload : o)));
      offlineSyncService.applyLocalOrderChange(finalOrderPayload, saleProducts, activeCenterId || undefined);
      offlineSyncService.enqueue(
        'UPDATE_ORDER',
        { order: finalOrderPayload, userId: activeUserId, userName: activeUser?.name },
        activeCenterId || undefined
      );
      return {
        success: true,
        message: `Pedido #${updatedOrder.orderNumber} guardado en memoria local (pendiente de sincronizar).`,
      };
    }

    setSaleOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? saved! : o)));
    offlineSyncService.applyLocalOrderChange(saved, saleProducts, activeCenterId || undefined);

    // Sincronizar con Monitor de Cocina (KDS): gestiona automáticamente agregados posteriores y cancelaciones
    kitchenService.syncOrderToKitchen(saved, saleProducts, activeUserId, activeUser?.name)
      .catch((err) => console.warn('Advertencia al sincronizar cocina en actualización de pedido:', err));

    return { success: true, message: `Pedido #${updatedOrder.orderNumber} actualizado correctamente.` };
  };

  const generateComandaPDF = async (orderId: string): Promise<{ success: boolean; message: string; pdfUrl?: string }> => {
    const target = saleOrders.find((o) => o.id === orderId);
    if (!target) return { success: false, message: 'Pedido no encontrado.' };

    // [R02] Validación de ítems activos en comanda
    const activeComandaItems = (target.items || []).filter((i) => !i.isVoided);
    if (activeComandaItems.length === 0) {
      return { success: false, message: 'No se puede emitir comanda a cocina sin artículos activos cargados (R02).' };
    }

    const nowStr = getNowStr();
    const activeUser = users.find((u) => u.id === activeUserId);
    const pdfUrl = `comanda_${target.orderNumber}.pdf`;
    const newStatus = target.status === 'Pendiente' ? 'Comandado' : target.status;

    const updatedLocal: SaleOrder = {
      ...target,
      status: newStatus as any,
      t2ComandaAt: nowStr,
      comandaPdfUrl: pdfUrl,
    };

    const isOfflineMode =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
      orderId.startsWith('offline-');

    let remoteOk = false;
    if (!isOfflineMode) {
      try {
        remoteOk = await saleOrdersService.updateStatus(orderId, newStatus, { t2ComandaAt: nowStr });
      } catch (err) {
        if (isLikelyNetworkError(err)) offlineSyncService.markOffline();
      }
    }

    setSaleOrders((prev) => prev.map((o) => (o.id === orderId ? updatedLocal : o)));
    offlineSyncService.applyLocalOrderChange(updatedLocal, saleProducts, activeCenterId || undefined);

    if (!remoteOk) {
      offlineSyncService.enqueue(
        'UPDATE_ORDER_STATUS',
        { orderId, status: newStatus, timestamps: { t2ComandaAt: nowStr } },
        activeCenterId || undefined
      );
      return {
        success: true,
        message: `Comanda #${target.orderNumber} emitida en modo local (se sincronizará al volver internet).`,
        pdfUrl,
      };
    }

    // Sincronizar emisión en el Monitor de Cocina
    kitchenService.syncOrderToKitchen(target, saleProducts, activeUserId, activeUser?.name)
      .catch((err) => console.warn('Advertencia al sincronizar cocina en comanda:', err));

    return { success: true, message: `Comanda emitida y enviada a cocina/barra para Pedido #${target.orderNumber}.`, pdfUrl };
  };

  const updateSaleOrderStatus = async (orderId: string, status: OrderStatus): Promise<{ success: boolean; message: string }> => {
    const target = saleOrders.find((o) => o.id === orderId);
    if (!target) return { success: false, message: 'Pedido no encontrado.' };

    const nowStr = getNowStr();
    const timestamps: { t3KitchenOutputAt?: string; t4DeliveredAt?: string } = {};

    if (status === 'Listo' && !target.t3KitchenOutputAt) {
      timestamps.t3KitchenOutputAt = nowStr;
    }
    if (status === 'Entregado' && !target.t4DeliveredAt) {
      timestamps.t4DeliveredAt = nowStr;
    }

    const updatedLocal: SaleOrder = {
      ...target,
      status,
      ...(timestamps.t3KitchenOutputAt ? { t3KitchenOutputAt: timestamps.t3KitchenOutputAt } : {}),
      ...(timestamps.t4DeliveredAt ? { t4DeliveredAt: timestamps.t4DeliveredAt } : {}),
    };

    const isOfflineMode =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
      orderId.startsWith('offline-');

    let remoteOk = false;
    if (!isOfflineMode) {
      try {
        remoteOk = await saleOrdersService.updateStatus(orderId, status, timestamps);
      } catch (err) {
        if (isLikelyNetworkError(err)) offlineSyncService.markOffline();
      }
    }

    setSaleOrders((prev) => prev.map((o) => (o.id === orderId ? updatedLocal : o)));
    offlineSyncService.applyLocalOrderChange(updatedLocal, saleProducts, activeCenterId || undefined);

    if (!remoteOk) {
      offlineSyncService.enqueue(
        'UPDATE_ORDER_STATUS',
        { orderId, status, timestamps },
        activeCenterId || undefined
      );
      return {
        success: true,
        message: `Estado del Pedido #${target.orderNumber} actualizado en memoria local a "${status}".`,
      };
    }

    return { success: true, message: `Estado del Pedido #${target.orderNumber} actualizado a "${status}".` };
  };

  const processOrderBilling = async (orderId: string, billing: Omit<OrderBillingInfo, 'billedAt' | 'ticketNumber'>): Promise<{ success: boolean; message: string; ticketNumber?: string }> => {
    const target = saleOrders.find((o) => o.id === orderId);
    if (!target) return { success: false, message: 'Pedido no encontrado.' };

    if (
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
      target.id.startsWith('offline-')
    ) {
      return {
        success: false,
        message:
          'Sin conexión a internet (o comanda aún pendiente de sincronizar): las comandas y cocina siguen guardadas en memoria local, pero el cobro en caja requiere conexión para evitar desfasajes contables.',
      };
    }

    // [R01] Validación de ítems activos en facturación
    const activeBillingItems = (target.items || []).filter((i) => !i.isVoided);
    if (activeBillingItems.length === 0) {
      return { success: false, message: 'No se permite facturar un pedido que no posea al menos 1 artículo activo (R01).' };
    }

    // [R01-KDS] Validación obligatoria contra Monitor de Cocina (KDS)
    const kitchenCheck = await kitchenService.canOrderBeBilled(target, saleProducts);
    if (!kitchenCheck.allowed) {
      return {
        success: false,
        message:
          kitchenCheck.reason ||
          'No se puede cobrar la comanda porque aún no fue marcada como preparada en el Monitor de Cocina (KDS).',
      };
    }

    // [R07] Validación de Caja Abierta activa
    const activeShift = cashShifts.find((s) => s.status === 'Abierta');
    if (!activeShift && billing.paymentCondition !== 'Cuenta Corriente') {
      return { success: false, message: 'No se puede procesar facturación sin una Caja de Turno abierta (R07).' };
    }

    // Find Client
    const client = clients.find((c) => c.id === billing.clientId);

    // [R05] Restricción Cta Cte
    if (billing.paymentCondition === 'Cuenta Corriente') {
      if (!client || !client.hasCurrentAccount) {
        return { success: false, message: `El cliente "${billing.clientName}" no está habilitado para Cuenta Corriente (R05).` };
      }
      const clientDests = (client.destinations || []).map((d) => d.trim()).filter(Boolean);
      if (clientDests.length > 0 && !billing.destination?.trim()) {
        return { success: false, message: `Debe seleccionar un Destino obligatorio para facturar en Cuenta Corriente al cliente "${billing.clientName}".` };
      }
    }

    // [R06] Restricción Consumo Empleado
    if (billing.paymentCondition === 'Consumo Empleado') {
      const isEmployee = employees.some((e) => e.name.toLowerCase() === billing.clientName.toLowerCase() || e.id === billing.clientId);
      if (!isEmployee) {
        return { success: false, message: `La persona "${billing.clientName}" no está registrada como empleado habilitado (R06).` };
      }
    }

    const nowStr = getNowStr();
    const ticketNum = 'TKT-' + String(target.orderNumber).padStart(5, '0');
    const ticketPdf = `ticket_${target.orderNumber}.pdf`;

    const fullBilling: OrderBillingInfo = {
      ...billing,
      billedAt: nowStr,
      ticketNumber: ticketNum,
    };

    // [A07] Financial Impact:
    // If Cash / Contado: record cash movement on matching open shift line
    if (billing.paymentCondition === 'Contado' && activeShift) {
      const openLines = cashLines.filter((l) => l.shiftId === activeShift.id && l.status === 'Abierta');
      const findLineForBox = (boxName?: string) => {
        if (boxName) {
          const norm = boxName.trim().toLowerCase();
          const exact = openLines.find((l) => l.boxType.trim().toLowerCase() === norm);
          if (exact) return exact;
        }
        return openLines[0];
      };

      if (billing.splitPayments && billing.splitPayments.length > 0) {
        for (const sp of billing.splitPayments) {
          if (!sp.amount || sp.amount <= 0) continue;
          const targetLine = findLineForBox(sp.paymentMethodName);
          if (targetLine) {
            await recordCashMovement({
              lineId: targetLine.id,
              shiftId: activeShift.id,
              type: 'Ticket',
              origin: `Facturación Pedido #${target.orderNumber} - ${target.clientName}`,
              voucherNumber: ticketNum,
              amount: sp.amount,
              notes: `Cobro combinado en ${sp.paymentMethodName}`,
            });
          }
        }
      } else {
        const targetLine = findLineForBox(billing.paymentMethod);
        if (targetLine) {
          await recordCashMovement({
            lineId: targetLine.id,
            shiftId: activeShift.id,
            type: 'Ticket',
            origin: `Facturación Pedido #${target.orderNumber} - ${target.clientName}`,
            voucherNumber: ticketNum,
            amount: billing.finalTotal,
            notes: `Cobro en ${billing.paymentMethod}`,
          });
        }
      }
    }

    // [A07] If Cuenta Corriente: record current account movement
    if (billing.paymentCondition === 'Cuenta Corriente' && client) {
      const itemDetails = target.items ? target.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ') : '';
      const ccMovement: CurrentAccountMovement = {
        id: 'mov-' + Date.now(),
        clientId: client.id,
        dateTime: nowStr,
        voucherType: 'Ticket',
        type: 'Venta',
        total: billing.finalTotal,
        ticketDetail: `Pedido #${target.orderNumber}${itemDetails ? ' - ' + itemDetails : ''}`,
        ticketNumber: ticketNum,
        requester: billing.requester?.trim() || undefined,
        pickedUpBy: billing.pickedUpBy?.trim() || undefined,
        destination: billing.destination?.trim() || undefined,
        lineState: 'Pendiente',
      };
      setCcMovements((prev) => [ccMovement, ...prev]);
    }

    // If Employee Consumption: record employee consumption
    if (billing.paymentCondition === 'Consumo Empleado') {
      const emp = employees.find((e) => e.name.toLowerCase() === billing.clientName.toLowerCase() || e.id === billing.clientId);
      if (emp) {
        addEmployeeConsumptionFromReceipt({
          id: 'ec-' + Date.now(),
          employeeId: emp.id,
          employeeName: emp.name,
          dni: emp.dni || 'N/A',
          date: nowStr,
          orderNumber: String(target.orderNumber),
          amount: billing.finalTotal,
          detail: `Consumo Pedido #${target.orderNumber}`,
          status: 'Pendiente',
        });
      }
    }

    const updatedOrder: SaleOrder = {
      ...target,
      status: 'Facturado' as const,
      ticketPdfUrl: ticketPdf,
      billingDetails: fullBilling,
    };

    await saleOrdersService.save(updatedOrder);

    setSaleOrders((prev) =>
      prev.map((o) => (o.id === orderId ? updatedOrder : o))
    );
    offlineSyncService.applyLocalOrderChange(updatedOrder, saleProducts, activeCenterId || undefined);

    return { success: true, message: `Pedido #${target.orderNumber} facturado exitosamente. Ticket ${ticketNum} emitido.`, ticketNumber: ticketNum };
  };

  const cancelSaleOrder = async (orderId: string, reason?: string): Promise<{ success: boolean; message: string }> => {
    const target = saleOrders.find((o) => o.id === orderId);
    if (!target) return { success: false, message: 'Pedido no encontrado.' };

    if (target.status === 'Facturado' && userRole !== 'admin') {
      return { success: false, message: 'No se puede anular un pedido que ya ha sido facturado (R08).' };
    }

    const updatedLocal: SaleOrder = {
      ...target,
      status: 'Cancelado',
      generalNotes: reason ? `[CANCELADO]: ${reason}` : target.generalNotes,
    };

    const isOfflineMode =
      (typeof navigator !== 'undefined' && navigator.onLine === false) ||
      !offlineSyncService.getStatus(activeCenterId || undefined).isOnline ||
      orderId.startsWith('offline-');

    let remoteOk = false;
    if (!isOfflineMode) {
      try {
        remoteOk = await saleOrdersService.updateStatus(orderId, 'Cancelado');
      } catch (err) {
        if (isLikelyNetworkError(err)) offlineSyncService.markOffline();
      }
    }

    setSaleOrders((prev) => prev.map((o) => (o.id === orderId ? updatedLocal : o)));
    offlineSyncService.applyLocalOrderChange(updatedLocal, saleProducts, activeCenterId || undefined);

    if (!remoteOk) {
      offlineSyncService.enqueue(
        'UPDATE_ORDER_STATUS',
        { orderId, status: 'Cancelado' },
        activeCenterId || undefined
      );
      return {
        success: true,
        message: `Pedido #${target.orderNumber} anulado en memoria local (pendiente de sincronizar).`,
      };
    }

    return { success: true, message: `Pedido #${target.orderNumber} anulado.` };
  };

  const [toast, setToast] = useState<ToastNotification | null>(null);

  const hideToast = () => setToast(null);

  const showToast = (message: string, type: ToastType = 'success') => {
    setToast({
      id: 'toast-' + Date.now(),
      message,
      type,
    });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  const [branding, setBranding] = useState<BrandingConfig>({
    companyName: 'PLEGMA BARAPP S.A.',
    companySubtitle: 'Gastronomía & Servicios de Restaurante',
    cuit: '30-71289341-9',
    address: 'Av. Libertador 1420, CABA',
    phone: '+54 11 4892-0192',
    email: 'contacto@plegmabarapp.com',
    navigationStyle: 'top',
    menuBgHex: '#0f172a',
    menuTextHex: '#94a3b8',
    menuActiveBgHex: '#f59e0b',
    menuActiveTextHex: '#0f172a',
    menuFontFamily: 'Inter',
    menuFontSize: 'md',

    appBgHex: '#f8fafc',
    cardBgHex: '#ffffff',
    cardBorderHex: '#e2e8f0',
    primaryHex: '#f59e0b',
    buttonBgHex: '#f59e0b',
    buttonTextHex: '#0f172a',

    buttonRadius: 'rounded-xl',
    buttonStyleVariant: 'solid',
    buttonShadowStyle: 'md',
    buttonFontWeight: 'font-bold',
    buttonHoverEffect: 'scale',

    toggleStyle: 'pill',
    toggleActiveHex: '#f59e0b',
    toggleInactiveHex: '#cbd5e1',
    toggleKnobSize: 'md',

    menuIconStrokeWidth: 2,
    menuIconHex: '#94a3b8',
    menuActiveIconHex: '#0f172a',
    submenuIconHex: '#94a3b8',
    submenuActiveIconHex: '#0f172a',

    kanbanColumnBgHex: '#f1f5f9',
    kanbanHeaderBgHex: '#e2e8f0',
    kanbanCardBgHex: '#ffffff',
    kanbanCardBorderHex: '#e2e8f0',
    kanbanDraftHex: '#f59e0b',
    kanbanPendingHex: '#3b82f6',
    kanbanOrderedHex: '#8b5cf6',
    kanbanReceivedHex: '#10b981',

    fontFamily: 'Inter',
    fontSizeScale: 'normal',
    headingFontWeight: 'font-extrabold',
  });

  const updateBranding = (newConfig: Partial<BrandingConfig>) => {
    setBranding((prev) => {
      const updated = { ...prev, ...newConfig };
      try {
        localStorage.setItem('plegma_branding_config', JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });
  };

  useEffect(() => {
    try {
      const savedBranding = localStorage.getItem('plegma_branding_config');
      if (savedBranding) {
        setBranding((prev) => ({ ...prev, ...JSON.parse(savedBranding) }));
      }
    } catch (e) { }
  }, []);

  useEffect(() => {
    if (branding) {
      // 1. Dynamic Google Fonts Loader for App Font & Menu Font
      const fontsToLoad = Array.from(new Set([branding.fontFamily || 'Inter', branding.menuFontFamily || 'Inter']));
      fontsToLoad.forEach((fontName) => {
        const formattedFontName = fontName.replace(/ /g, '+');
        const fontLinkId = `google-font-${fontName.toLowerCase().replace(/ /g, '-')}`;
        if (!document.getElementById(fontLinkId)) {
          const linkElem = document.createElement('link');
          linkElem.id = fontLinkId;
          linkElem.rel = 'stylesheet';
          linkElem.href = `https://fonts.googleapis.com/css2?family=${formattedFontName}:wght@300;400;500;600;700;800;900&display=swap`;
          document.head.appendChild(linkElem);
        }
      });

      document.body.style.fontFamily = `'${branding.fontFamily || 'Inter'}', system-ui, -apple-system, sans-serif`;

      // 2. Set root CSS custom variables for live color application across the app
      const root = document.documentElement;
      if (branding.appBgHex) root.style.setProperty('--app-bg-hex', branding.appBgHex);
      if (branding.menuBgHex) root.style.setProperty('--menu-bg-hex', branding.menuBgHex);
      if (branding.menuTextHex) root.style.setProperty('--menu-text-hex', branding.menuTextHex);
      if (branding.menuActiveBgHex) root.style.setProperty('--menu-active-bg-hex', branding.menuActiveBgHex);
      if (branding.menuActiveTextHex) root.style.setProperty('--menu-active-text-hex', branding.menuActiveTextHex);
      if (branding.primaryHex) root.style.setProperty('--primary-hex', branding.primaryHex);
      if (branding.buttonBgHex) root.style.setProperty('--button-bg-hex', branding.buttonBgHex);
      if (branding.buttonTextHex) root.style.setProperty('--button-text-hex', branding.buttonTextHex);
    }
  }, [branding]);

  const addUser = async (newUser: AppUser) => {
    const saved = await usersService.saveUser(newUser);
    if (saved) {
      setUsers((prev) => [saved, ...(prev || []).filter((u) => u.id !== saved.id)]);
      logAudit('Crear Usuario', 'cliente', saved.id, saved.name);
      return { success: true, user: saved };
    }
    return { success: false };
  };

  const updateUser = async (updatedUser: AppUser) => {
    const saved = await usersService.saveUser(updatedUser);
    if (saved) {
      setUsers((prev) => (prev || []).map((u) => (u.id === saved.id ? saved : u)));
      logAudit('Actualizar Usuario', 'cliente', saved.id, saved.name);
      return { success: true, user: saved };
    }
    return { success: false };
  };

  const deleteUser = async (userId: string) => {
    const success = await usersService.deleteUser(userId);
    if (success) {
      setUsers((prev) => (prev || []).filter((u) => u.id !== userId));
      logAudit('Eliminar Usuario', 'cliente', userId);
    }
  };

  const addProvider = async (newProvider: Provider): Promise<Provider | null> => {
    const saved = await providersService.save(newProvider);
    if (saved) {
      setProviders((prev) => {
        const list = prev || [];
        if (list.some((p) => p.id === saved.id)) {
          return list.map((p) => (p.id === saved.id ? saved : p));
        }
        return [saved, ...list];
      });
      logAudit('Crear Proveedor', 'proveedor', saved.id, saved.name);
    }
    return saved;
  };

  const updateProvider = async (updatedProvider: Provider): Promise<Provider | null> => {
    const saved = await providersService.save(updatedProvider);
    if (saved) {
      setProviders((prev) => (prev || []).map((p) => (p.id === saved.id ? saved : p)));
      logAudit('Actualizar Proveedor', 'proveedor', saved.id, saved.name);
    }
    return saved;
  };

  const deleteProvider = async (providerId: string): Promise<boolean> => {
    const success = await providersService.delete(providerId);
    if (success) {
      setProviders((prev) => (prev || []).filter((p) => p.id !== providerId));
    }
    return success;
  };

  const addOrUpdateClient = async (client: Client) => {
    const saved = await clientsService.save(client);
    if (saved) {
      setClients((prev) => {
        const idx = prev.findIndex((c) => c.id === client.id || c.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      logAudit('Guardar Cliente', 'cliente', saved.id, saved.name);
    }
  };

  const deleteClient = async (clientId: string) => {
    const success = await clientsService.delete(clientId);
    if (success) {
      setClients((prev) => prev.filter((c) => c.id !== clientId));
    }
  };

  const updateUserCustomPermissions = (userId: string, perms: Partial<UserPermissions>) => {
    setUsers((prev) =>
      (prev || []).map((u) => (u.id === userId ? { ...u, customPermissions: { ...u.customPermissions, ...perms } } : u))
    );
  };

  const hasPermission = (permission: keyof UserPermissions): boolean => {
    if (!permission) return true;
    if (appUser?.isSuperAdmin) return true;

    if (permission === 'canManageUsers') {
      return canEditModule('maestros-usuarios');
    }

    if (activeModuleKey) {
      const moduleLevel = getModuleAccess(activeModuleKey);
      if (moduleLevel === 'none') return false;
      if (moduleLevel === 'view') return false;
      if (moduleLevel === 'create') {
        return permission === 'canCreate' || permission === 'canInlineCreate';
      }
      if (moduleLevel === 'edit') {
        return true;
      }
    }

    const safeUsers = Array.isArray(users) ? users : [];
    const activeUser =
      safeUsers.find((u) => u && u.id === activeUserId) ||
      appUser ||
      safeUsers.find((u) => u && u.role === userRole);
    if (activeUser?.customPermissions && activeUser.customPermissions[permission] !== undefined) {
      return Boolean(activeUser.customPermissions[permission]);
    }
    const rolePerms =
      (rolePermissions && rolePermissions[userRole]) ||
      DEFAULT_ROLE_PERMISSIONS[userRole] ||
      DEFAULT_ROLE_PERMISSIONS.admin;
    return Boolean(rolePerms?.[permission]);
  };

  const updateRolePermissions = (role: UserRole, newPerms: Partial<UserPermissions>) => {
    setRolePermissions((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        ...newPerms,
      },
    }));
  };

  // Load auxiliary local-only preferences from LocalStorage (never overwrite Supabase multi-center entities)
  useEffect(() => {
    try {
      localStorage.removeItem('gastronomic_erp_state_v1');
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.stockCounts) setAllStockCounts(parsed.stockCounts);
        if (parsed.receptionHours) setReceptionHours(parsed.receptionHours);
        if (parsed.priceHistory) setPriceHistory(parsed.priceHistory);
      }
    } catch (e) {
      console.error('Error reading localStorage', e);
    }
  }, []);

  // Save to LocalStorage
  useEffect(() => {
    purchaseOrdersService.saveAllLocal(orders);
  }, [orders]);

  useEffect(() => {
    try {
      const payload = {
        providers,
        items,
        providerItems,
        orders,
        stockCounts: allStockCounts,
        receptionHours,
        priceHistory,
        expenses,
        auditLogs,
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.error('Error saving localStorage', e);
    }
  }, [providers, items, providerItems, orders, allStockCounts, receptionHours, priceHistory, expenses, auditLogs]);

  // Log audit helper
  const logAudit = async (action: string, entityType: AuditLog['entityType'], entityId: string, details?: string) => {
    const userId = `usr-${userRole}`;
    const userName = `Usuario (${userRole.toUpperCase()})`;
    const timestamp = getLocalDatetimeString();

    const created = await auditLogsService.create({
      userId,
      userName,
      action,
      entityType,
      entityId,
      details,
      timestamp,
    });

    const newLog: AuditLog = created || {
      id: 'aud-' + Date.now(),
      timestamp,
      userId,
      userName,
      action,
      entityType,
      entityId,
      details,
    };

    setAuditLogs((prev) => [newLog, ...prev]);
  };

  // Helper date for start of current Monday 00:00:00
  const getStartOfCurrentWeek = (): Date => {
    const now = new Date();
    const day = now.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day; // 0 is Sunday
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);
    return monday;
  };

  // State derivation for a provider based on active orders & stock counts for current week cycle
  const getProviderState = (providerId: string): ProcessState => {
    const startOfWeek = getStartOfCurrentWeek();

    // Check active or recent orders for this provider
    const providerOrders = orders.filter((o) => o.providerId === providerId);
    if (providerOrders.length > 0) {
      const latestOrder = [...providerOrders].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      )[0];

      // If active status (pending delivery, confirmed, or pending payment)
      if (latestOrder.status === 'Pendiente de entrega') return 'Pendiente de entrega';
      if (latestOrder.status === 'Pedido confirmado') return 'Pedido confirmado';
      if (latestOrder.status === 'Entregado / Ingresado') {
        if (latestOrder.paymentStatus === 'Pendiente de pago' || latestOrder.paymentStatus === 'Pago parcial') {
          return 'Pendiente de pago';
        }
      }

      // If completed status (Pagado / Finalizado), only show as completed if created within the current week cycle
      const orderDate = new Date(latestOrder.date);
      if (orderDate >= startOfWeek) {
        if (latestOrder.status === 'Entregado / Ingresado' && latestOrder.paymentStatus === 'Pagado') return 'Pagado';
        if (latestOrder.status === 'Pagado') return 'Pagado';
        if (latestOrder.status === 'Finalizado') return 'Finalizado';
      }
    }

    // Check count status for current week cycle
    const providerCounts = stockCounts.filter((c) => c.providerId === providerId);
    if (providerCounts.length > 0) {
      const latestCount = [...providerCounts].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      )[0];

      const countDate = new Date(latestCount.date);
      if (latestCount.status === 'finalizado' && countDate >= startOfWeek) {
        return 'Conteo finalizado';
      }
    }

    return 'Pendiente de conteo';
  };

  const getProviderActiveOrder = (providerId: string): Order | undefined => {
    const providerOrders = orders.filter((o) => o.providerId === providerId);
    if (providerOrders.length === 0) return undefined;
    return [...providerOrders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
  };

  const getProviderActiveCount = (providerId: string): StockCount | undefined => {
    const providerCounts = stockCounts.filter((c) => c.providerId === providerId);
    if (providerCounts.length === 0) return undefined;
    return [...providerCounts].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
  };

  // Reorder provider priority
  const reorderProviderInDay = (providerId: string, day: DayOfWeek, direction: 'up' | 'down') => {
    setProviders((prev) => {
      const dayProviders = prev
        .filter((p) => (p.orderDays ? p.orderDays.includes(day) : true))
        .sort((a, b) => (a.priority || 0) - (b.priority || 0));

      const index = dayProviders.findIndex((p) => p.id === providerId);
      if (index === -1) return prev;

      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= dayProviders.length) return prev;

      // Swap priorities
      const curr = dayProviders[index];
      const target = dayProviders[targetIndex];

      return prev.map((p) => {
        if (p.id === curr.id) return { ...p, priority: target.priority };
        if (p.id === target.id) return { ...p, priority: curr.priority };
        return p;
      });
    });
    logAudit('Reordenar Proveedores', 'proveedor', providerId, `Mover prioridad en día ${day}`);
  };

  const moveProviderToPosition = (
    draggedProviderId: string,
    sourceDay: DayOfWeek,
    targetDay: DayOfWeek,
    targetProviderId?: string
  ) => {
    setProviders((prev) => {
      const dragged = prev.find((p) => p.id === draggedProviderId);
      if (!dragged) return prev;

      let updatedProviders = [...prev];

      // 1. Update orderDays if dragged across day columns
      if (sourceDay !== targetDay) {
        const currentOrderDays = dragged.orderDays || [];
        const newOrderDays = Array.from(
          new Set([...currentOrderDays.filter((d) => d !== sourceDay), targetDay])
        );
        updatedProviders = updatedProviders.map((p) =>
          p.id === draggedProviderId ? { ...p, orderDays: newOrderDays } : p
        );
      }

      // Helper to get priority for day
      const getPriority = (p: Provider, day: DayOfWeek) => {
        if (p.dayPriorities && p.dayPriorities[day] !== undefined) {
          return p.dayPriorities[day]!;
        }
        return p.priority || 999;
      };

      // 2. Reorder priorities within targetDay column independently
      const targetDayProviders = updatedProviders
        .filter((p) => p.orderDays && p.orderDays.includes(targetDay))
        .sort((a, b) => getPriority(a, targetDay) - getPriority(b, targetDay));

      const draggedIdx = targetDayProviders.findIndex((p) => p.id === draggedProviderId);
      if (draggedIdx === -1) return updatedProviders;

      const [removed] = targetDayProviders.splice(draggedIdx, 1);

      let insertIdx = targetDayProviders.length;
      if (targetProviderId) {
        const targetIdx = targetDayProviders.findIndex((p) => p.id === targetProviderId);
        if (targetIdx !== -1) {
          insertIdx = targetIdx;
        }
      }

      targetDayProviders.splice(insertIdx, 0, removed);

      // Assign independent priority for targetDay ONLY
      const dayPriorityMap = new Map<string, number>();
      targetDayProviders.forEach((p, idx) => {
        dayPriorityMap.set(p.id, idx + 1);
      });

      const finalProviders = updatedProviders.map((p) => {
        const hasNewPriority = dayPriorityMap.has(p.id);
        const isDraggedAcross = p.id === draggedProviderId && sourceDay !== targetDay;
        if (hasNewPriority || isDraggedAcross) {
          const newDayPriorities = {
            ...(p.dayPriorities || {}),
            ...(hasNewPriority ? { [targetDay]: dayPriorityMap.get(p.id)! } : {}),
          };
          const updatedProv = { ...p, dayPriorities: newDayPriorities };
          // Persist to Supabase
          providersService.save(updatedProv).catch((err) => console.error('Error al guardar prioridades:', err));
          return updatedProv;
        }
        return p;
      });

      return finalProviders;
    });

    logAudit('Drag & Drop Proveedor', 'proveedor', draggedProviderId, `Arrastrar a ${targetDay}`);
  };

  const updateProviderDays = (providerId: string, orderDays: DayOfWeek[], deliveryDays: DayOfWeek[]) => {
    setProviders((prev) =>
      prev.map((p) => {
        if (p.id === providerId) {
          const updatedProv = { ...p, orderDays, deliveryDays };
          providersService.save(updatedProv).catch((err) => console.error('Error al guardar días:', err));
          return updatedProv;
        }
        return p;
      })
    );
    logAudit('Actualizar Días de Pedido/Entrega', 'proveedor', providerId);
  };

  // Save stock count (isolated per concession)
  const saveStockCount = (count: StockCount) => {
    const centerMeta = getEffectiveCenterMeta();
    const stampedCount: StockCount = {
      ...count,
      centerId: count.centerId || centerMeta.centerId,
      centerName: count.centerName || centerMeta.centerName,
    };
    setAllStockCounts((prev) => {
      const existingIdx = prev.findIndex((c) => c.id === stampedCount.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = stampedCount;
        return copy;
      }
      return [stampedCount, ...prev];
    });

    // If final, update stock in items (both local state and per-center Supabase stock)
    if (count.status === 'finalizado') {
      setItems((prevItems) => {
        return prevItems.map((item) => {
          const countItem = count.items.find((ci) => ci.itemId === item.id);
          if (countItem) {
            const updated = {
              ...item,
              currentStock: countItem.currentStock,
            };
            void itemsService.save(updated);
            return updated;
          }
          return item;
        });
      });
    }

    logAudit(
      count.status === 'finalizado' ? 'Finalizar Conteo Stock' : 'Guardar Borrador Conteo',
      'conteo',
      count.id,
      `Conteo #${count.countNumber} para proveedor`
    );
  };

  // Create Order
  const deleteItem = async (itemId: string) => {
    const success = await itemsService.delete(itemId);
    if (success) {
      setItems((prevItems) => prevItems.filter((item) => item.id !== itemId));
      setProviderItems((prev) => prev.filter((pi) => pi.itemId !== itemId));
    }
  };

  const createOrder = (order: Order) => {
    setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    purchaseOrdersService.create(order);
    logAudit('Crear Pedido', 'pedido', order.id, `Pedido #${order.orderNumber} por $${order.estimatedTotal.toLocaleString('es-AR')}`);
  };

  const updateOrder = async (updatedOrder: Order) => {
    setOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)));
    await purchaseOrdersService.update(updatedOrder, true);
    logAudit(
      'Modificar Pedido',
      'pedido',
      updatedOrder.id,
      `Pedido #${updatedOrder.orderNumber} modificado · Total est.: $${updatedOrder.estimatedTotal.toLocaleString('es-AR')}`
    );
  };

  const updateOrderStatus = (orderId: string, newStatus: ProcessState) => {
    setOrders((prev) => {
      const updated = prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o));
      const target = updated.find((o) => o.id === orderId);
      if (target) purchaseOrdersService.update(target);
      return updated;
    });
    logAudit('Cambiar Estado de Pedido', 'pedido', orderId, `Nuevo estado: ${newStatus}`);
  };

  const deleteOrder = async (orderId: string) => {
    await purchaseOrdersService.delete(orderId);
    setOrders((prev) => prev.filter((o) => o.id !== orderId && o.orderNumber !== orderId));
    logAudit('Eliminar Pedido', 'pedido', orderId, 'Pedido eliminado');
  };

  const clearAllOrders = async () => {
    await purchaseOrdersService.clearAll();
    setOrders([]);
    logAudit('Vaciar Pedidos', 'pedido', 'todos', 'Se vaciaron todos los pedidos de prueba');
  };

  // Receive Goods (Ingreso de Mercadería)
  const receiveGoods = (
    orderId: string,
    receivedItems: { itemId: string; receivedQty: number; price?: number }[],
    notes: string,
    invoiceNumber: string,
    deliveryType: 'completa' | 'parcial',
    paymentStatus: Order['paymentStatus'],
    paymentDetails?: {
      amount: number;
      method: Order['paymentMethod'];
      account: string;
      receiptNumber?: string;
    }
  ) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    let receivedTotalSum = 0;

    // 1. Update items stock & check for price updates
    setItems((prevItems) =>
      prevItems.map((item) => {
        const rec = receivedItems.find((r) => r.itemId === item.id);
        if (!rec) return item;

        const newStock = item.currentStock + rec.receivedQty;
        let newPrice = item.currentPrice;

        if (rec.price && rec.price !== item.currentPrice) {
          newPrice = rec.price;

          // Log price history
          const oldP = item.currentPrice;
          const varPct = Number((((rec.price - oldP) / oldP) * 100).toFixed(2));
          const priceEntry: PriceHistoryEntry = {
            id: 'ph-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
            itemId: item.id,
            providerId: targetOrder.providerId,
            date: getLocalDateString(),
            oldPrice: oldP,
            newPrice: rec.price,
            variationPercentage: varPct,
            userId: `usr-${userRole}`,
            orderId,
            quantity: rec.receivedQty,
          };
          setPriceHistory((ph) => [priceEntry, ...ph]);
          logAudit('Actualización de Precio en Recepción', 'precio', item.id, `${item.name}: de $${oldP} a $${rec.price} (${varPct}%)`);
        }

        const itemTotal = rec.receivedQty * newPrice;
        receivedTotalSum += itemTotal;

        const updatedItem = {
          ...item,
          currentStock: newStock,
          currentPrice: newPrice,
        };
        void itemsService.save(updatedItem);
        return updatedItem;
      })
    );

    // 2. Update order status
    const isPaid = paymentStatus === 'Pagado';

    let orderToUpdate: Order | undefined;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;

        const updatedOrderItems = o.items.map((oi) => {
          const rec = receivedItems.find((r) => r.itemId === oi.itemId);
          return rec ? { ...oi, receivedQty: rec.receivedQty } : oi;
        });

        const finalStatus: ProcessState = isPaid
          ? 'Pagado'
          : paymentStatus === 'Pendiente de pago'
            ? 'Pendiente de pago'
            : 'Entregado / Ingresado';

        const updatedOrder: Order = {
          ...o,
          status: finalStatus,
          receptionDate: getLocalDatetimeString(),
          receptionNotes: notes,
          invoiceOrReceiptNumber: invoiceNumber,
          deliveryType,
          items: updatedOrderItems,
          finalReceivedTotal: receivedTotalSum || o.estimatedTotal,
          paymentStatus,
          paidAmount: isPaid ? (paymentDetails?.amount ?? receivedTotalSum) : (paymentDetails?.amount ?? 0),
          remainingDebt: isPaid ? 0 : (receivedTotalSum - (paymentDetails?.amount ?? 0)),
          paymentMethod: paymentDetails?.method,
          paymentAccount: paymentDetails?.account,
          paymentReceiptNumber: paymentDetails?.receiptNumber,
          paymentDate: isPaid ? getLocalDatetimeString() : undefined,
        };
        orderToUpdate = updatedOrder;
        return updatedOrder;
      })
    );
    if (orderToUpdate) {
      purchaseOrdersService.update(orderToUpdate);
    }

    // 3. If paid, create expense record
    if (paymentDetails && paymentDetails.amount > 0) {
      const exp: ExpenseRecord = {
        id: 'exp-' + Date.now(),
        date: getLocalDatetimeString(),
        providerId: targetOrder.providerId,
        orderId,
        amount: paymentDetails.amount,
        account: paymentDetails.account,
        paymentMethod: paymentDetails.method || 'Efectivo',
        receiptNumber: paymentDetails.receiptNumber || invoiceNumber,
        notes: `Pago al ingresar pedido #${targetOrder.orderNumber}`,
      };
      setExpenses((prev) => [exp, ...prev]);

      // Integración con Bandeja Unificada de Gastos
      const prov = providers.find((p) => p.id === targetOrder.providerId);
      expensesService.recordPurchaseExpense({
        orderId: targetOrder.id,
        invoiceNumber: invoiceNumber,
        providerId: targetOrder.providerId,
        providerName: prov?.name || 'Proveedor',
        amount: paymentDetails.amount,
        paymentDate: getLocalDatetimeString(),
        cashBoxName: paymentDetails.account,
        paidByUserName: `Usuario (${userRole.toUpperCase()})`,
        notes: `Pago recepción pedido #${targetOrder.orderNumber} - Remito/Fac: ${invoiceNumber} (${paymentDetails.method || 'Efectivo'})`,
      });
    }

    logAudit(
      'Ingreso de Mercadería Registrado',
      'recepcion',
      orderId,
      `Pedido #${targetOrder.orderNumber} - Entrega ${deliveryType}. Total: $${receivedTotalSum.toLocaleString('es-AR')}`
    );
  };

  // Record Payment
  const recordPayment = (
    orderId: string,
    amount: number,
    method: NonNullable<Order['paymentMethod']>,
    account: string,
    receiptNumber?: string
  ) => {
    let orderToUpdate: Order | undefined;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;

        const currentPaid = o.paidAmount || 0;
        const newPaidTotal = currentPaid + amount;
        const totalAmount = o.finalReceivedTotal || o.estimatedTotal;
        const newDebt = Math.max(0, totalAmount - newPaidTotal);
        const isFullyPaid = newDebt === 0;

        const updatedOrder: Order = {
          ...o,
          paymentStatus: isFullyPaid ? 'Pagado' : 'Pago parcial',
          status: isFullyPaid ? 'Pagado' : 'Pendiente de pago',
          paidAmount: newPaidTotal,
          remainingDebt: newDebt,
          paymentMethod: method,
          paymentAccount: account,
          paymentReceiptNumber: receiptNumber || o.paymentReceiptNumber,
          paymentDate: getLocalDatetimeString(),
        };
        orderToUpdate = updatedOrder;
        return updatedOrder;
      })
    );
    if (orderToUpdate) {
      purchaseOrdersService.update(orderToUpdate);
    }

    const targetOrder = orders.find((o) => o.id === orderId);
    if (targetOrder) {
      const exp: ExpenseRecord = {
        id: 'exp-' + Date.now(),
        date: getLocalDatetimeString(),
        providerId: targetOrder.providerId,
        orderId,
        amount,
        account,
        paymentMethod: method,
        receiptNumber,
        notes: `Registro de pago a pedido #${targetOrder.orderNumber}`,
      };
      setExpenses((prev) => [exp, ...prev]);

      // Integración con Bandeja Unificada de Gastos
      const prov = providers.find((p) => p.id === targetOrder.providerId);
      expensesService.recordPurchaseExpense({
        orderId: targetOrder.id,
        invoiceNumber: receiptNumber || targetOrder.invoiceOrReceiptNumber,
        providerId: targetOrder.providerId,
        providerName: prov?.name || 'Proveedor',
        amount,
        paymentDate: getLocalDatetimeString(),
        cashBoxName: account,
        paidByUserName: `Usuario (${userRole.toUpperCase()})`,
        notes: `Pago a proveedor pedido #${targetOrder.orderNumber} - Método: ${method} (${account})`,
      });
    }

    logAudit('Registro de Pago', 'pago', orderId, `Pago de $${amount.toLocaleString('es-AR')} mediante ${method} (${account})`);
  };

  const updateReceptionHours = (config: ReceptionHoursConfig) => {
    setReceptionHours(config);
    logAudit('Actualizar Horarios de Recepción', 'proveedor', 'config-global');
  };

  const addOrUpdateProvider = async (provider: Provider): Promise<Provider | null> => {
    const saved = await providersService.save(provider);
    if (saved) {
      setProviders((prev) => {
        const idx = prev.findIndex((p) => p.id === provider.id || p.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });
      logAudit('Guardar Proveedor', 'proveedor', saved.id, saved.name);
      return saved;
    }
    return null;
  };

  const addOrUpdateItem = async (
    item: Item,
    providerRelations?: Partial<ProviderItemRelation>[]
  ): Promise<{ ok: boolean; item?: Item; error?: string }> => {
    const { item: savedItem, error: saveError } = await itemsService.saveDetailed(item);
    if (!savedItem) {
      return {
        ok: false,
        error: saveError || 'No se pudo guardar el insumo en la base de datos.',
      };
    }

    const existingItem = items.find((i) => i.id === item.id || i.id === savedItem.id);
    if (existingItem && existingItem.currentPrice !== savedItem.currentPrice) {
      const oldPrice = existingItem.currentPrice;
      const varPct = Number((((savedItem.currentPrice - oldPrice) / oldPrice) * 100).toFixed(2));
      const priceEntry: PriceHistoryEntry = {
        id: 'ph-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        itemId: savedItem.id,
        providerId: 'manual',
        date: getLocalDateString(),
        oldPrice: oldPrice,
        newPrice: savedItem.currentPrice,
        variationPercentage: varPct,
        userId: `usr-${userRole}`,
      };
      setPriceHistory((ph) => [priceEntry, ...ph]);
      logAudit('Actualización de Precio Manual', 'precio', savedItem.id, `${savedItem.name}: de $${oldPrice} a $${savedItem.currentPrice} (${varPct}%)`);
    }

    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === item.id || i.id === savedItem.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = savedItem;
        return copy;
      }
      return [savedItem, ...prev];
    });

    if (providerRelations !== undefined) {
      const syncedRelations = await itemsService.syncProviderRelations(savedItem.id, providerRelations);
      if (syncedRelations !== null) {
        setProviderItems((prev) => [
          ...prev.filter((r) => r.itemId !== savedItem.id),
          ...syncedRelations,
        ]);
      }
    }

    // ----------------------------------------------------
    // ACTUALIZACIÓN EN CASCADA (Requerimiento 2):
    // Propagar cambios de nombre, unidad y precio a Producciones, Carta y Combos
    // ----------------------------------------------------

    // 1. En Producciones (Semielaborados)
    setProductionProducts((prevProds) => {
      return prevProds.map((prod) => {
        let hasChanges = false;
        const newRecipe = (prod.recipe || []).map((rc) => {
          if (rc.itemId === savedItem.id) {
            hasChanges = true;
            const newCost = Number(savedItem.currentPrice) || 0;
            return {
              ...rc,
              itemName: savedItem.name,
              unit: savedItem.storageUnit || rc.unit,
              unitCost: newCost,
              subtotal: Number((rc.quantity * newCost).toFixed(2)),
            };
          }
          return rc;
        });

        if (hasChanges) {
          const newCostPrice = Number(newRecipe.reduce((sum, r) => sum + r.subtotal, 0).toFixed(2));
          const updatedProd = {
            ...prod,
            costPrice: newCostPrice,
            unitCost: newCostPrice,
            recipe: newRecipe,
          };
          productionsService.save(updatedProd).catch((e) => console.warn('Error cascada produccion:', e));
          return updatedProd;
        }
        return prod;
      });
    });

    // 2. En Productos de Venta (Carta)
    setSaleProducts((prevSales) => {
      return prevSales.map((sale) => {
        let hasChanges = false;
        const newRecipe = (sale.recipeComponents || sale.recipe || []).map((rc) => {
          const isIns = String(rc.componentType || '').toUpperCase().includes('INS');
          if (isIns && rc.componentId === savedItem.id) {
            hasChanges = true;
            const newCost = Number(savedItem.currentPrice) || 0;
            return {
              ...rc,
              componentName: savedItem.name,
              unit: savedItem.storageUnit || rc.unit,
              unitCost: newCost,
              subtotal: Number((rc.quantity * newCost).toFixed(2)),
            };
          }
          return rc;
        });

        let newCostPrice = sale.costPrice;
        let newProfitMargin = sale.profitMargin;

        if (hasChanges) {
          newCostPrice = Number(newRecipe.reduce((sum, r) => sum + r.subtotal, 0).toFixed(2));
          const sell = Number(sale.sellingPrice) || 0;
          newProfitMargin = sell > 0 ? Number((((sell - newCostPrice) / sell) * 100).toFixed(2)) : 0;
        } else if (sale.linkedItemId === savedItem.id) {
          hasChanges = true;
          newCostPrice = Number(savedItem.currentPrice) || 0;
          const sell = Number(sale.sellingPrice) || 0;
          newProfitMargin = sell > 0 ? Number((((sell - newCostPrice) / sell) * 100).toFixed(2)) : 0;
        }

        if (hasChanges) {
          const updatedSale: SaleProduct = {
            ...sale,
            costPrice: newCostPrice,
            profitMargin: newProfitMargin,
            recipe: newRecipe,
            recipeComponents: newRecipe,
          };
          saleProductsService.save(updatedSale).catch((e) => console.warn('Error cascada producto venta:', e));
          return updatedSale;
        }
        return sale;
      });
    });

    // 3. En Combos
    setCombos((prevCombos) => {
      return prevCombos.map((combo) => {
        let hasChanges = false;
        const newSections = (combo.sections || []).map((sec) => {
          const newItems = (sec.items || []).map((it) => {
            const isIns = String(it.componentType || '').toUpperCase().includes('INS');
            if (isIns && it.componentId === savedItem.id) {
              hasChanges = true;
              return {
                ...it,
                componentName: savedItem.name,
                unit: savedItem.storageUnit || it.unit,
                unitCost: Number(savedItem.currentPrice) || 0,
              };
            }
            return it;
          });
          return { ...sec, items: newItems };
        });

        if (hasChanges) {
          const updatedCombo = { ...combo, sections: newSections };
          combosService.save(updatedCombo).catch((e) => console.warn('Error cascada combo:', e));
          return updatedCombo;
        }
        return combo;
      });
    });

    logAudit('Guardar Insumo', 'conteo', savedItem.id, savedItem.name);
    return { ok: true, item: savedItem };
  };

  const resetToDefaults = () => {
    setProviders(INITIAL_PROVIDERS);
    setItems(INITIAL_ITEMS);
    setProviderItems(INITIAL_PROVIDER_ITEMS);
    setOrders(INITIAL_ORDERS);
    setAllStockCounts([]);
    setReceptionHours(INITIAL_RECEPTION_HOURS);
    setPriceHistory(INITIAL_PRICE_HISTORY);
    setExpenses([]);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  };

  // ------------------------------------------------------------------
  // FILTRADO OPERATIVO DE MAESTROS POR EXTENSIÓN DE LA CONCESIÓN ACTIVA
  // (En modo consolidado 'ALL' o sin filas de extensión para una entidad, se mantiene visible)
  // ------------------------------------------------------------------
  const isSpecificActiveCenter = Boolean(activeCenterId && activeCenterId !== 'ALL');

  const scopedItems = useMemo(() => {
    if (!isSpecificActiveCenter || masterExtensions.itemExtensions.length === 0) return items;
    const byItemForCenter = new Map<string, (typeof masterExtensions.itemExtensions)[number]>();
    const itemsWithAnyExt = new Set<string>();
    masterExtensions.itemExtensions.forEach((e) => {
      itemsWithAnyExt.add(e.itemId);
      if (e.centerId === activeCenterId) byItemForCenter.set(e.itemId, e);
    });
    return items
      .filter((it) => {
        const ext = byItemForCenter.get(it.id);
        if (ext) return ext.isExtended !== false;
        return !itemsWithAnyExt.has(it.id);
      })
      .map((it) => {
        const ext = byItemForCenter.get(it.id);
        if (!ext) return it;
        return {
          ...it,
          currentStock: ext.currentStock,
          minStock: ext.minStock,
          maxStock: ext.maxStock != null ? ext.maxStock : it.maxStock,
          location: ext.location ? ext.location : it.location,
        };
      });
  }, [items, activeCenterId, isSpecificActiveCenter, masterExtensions.itemExtensions]);

  const scopedProviders = useMemo(() => {
    if (!isSpecificActiveCenter || masterExtensions.providerExtensions.length === 0) {
      return providers;
    }
    const byProvForCenter = new Map<string, (typeof masterExtensions.providerExtensions)[number]>();
    const provsWithAnyExt = new Set<string>();
    masterExtensions.providerExtensions.forEach((e) => {
      provsWithAnyExt.add(e.providerId);
      if (e.centerId === activeCenterId) byProvForCenter.set(e.providerId, e);
    });
    return providers.filter((p) => {
      const ext = byProvForCenter.get(p.id);
      if (ext) return ext.isExtended !== false;
      return !provsWithAnyExt.has(p.id);
    });
  }, [providers, activeCenterId, isSpecificActiveCenter, masterExtensions.providerExtensions]);

  const allItemsById = useMemo(() => {
    const map = new Map<string, Item>();
    items.forEach((it) => map.set(it.id, it));
    return map;
  }, [items]);

  const scopedProductionProducts = useMemo(() => {
    let baseList = productionProducts;
    if (isSpecificActiveCenter && masterExtensions.productionExtensions.length > 0) {
      const byProdForCenter = new Map<string, (typeof masterExtensions.productionExtensions)[number]>();
      const prodsWithAnyExt = new Set<string>();
      masterExtensions.productionExtensions.forEach((e) => {
        prodsWithAnyExt.add(e.productionId);
        if (e.centerId === activeCenterId) byProdForCenter.set(e.productionId, e);
      });
      baseList = productionProducts.filter((pr) => {
        const ext = byProdForCenter.get(pr.id);
        if (ext) return ext.isExtended !== false;
        return !prodsWithAnyExt.has(pr.id);
      });
    }

    if (!isSpecificActiveCenter || !activeCenterId || recipeSubstitutions.length === 0) {
      return baseList;
    }

    return baseList.map((pr) =>
      resolveEffectiveProductionForCenter(pr, activeCenterId, recipeSubstitutions, allItemsById)
    );
  }, [
    productionProducts,
    activeCenterId,
    isSpecificActiveCenter,
    masterExtensions.productionExtensions,
    recipeSubstitutions,
    allItemsById,
  ]);

  const scopedSaleProducts = useMemo(() => {
    let baseList = saleProducts;
    if (isSpecificActiveCenter && masterExtensions.productOverrides.length > 0) {
      const bySaleForCenter = new Map<string, (typeof masterExtensions.productOverrides)[number]>();
      const salesWithAnyExt = new Set<string>();
      masterExtensions.productOverrides.forEach((o) => {
        if (o.itemType !== 'sale_product') return;
        salesWithAnyExt.add(o.productId);
        if (o.centerId === activeCenterId) bySaleForCenter.set(o.productId, o);
      });
      if (salesWithAnyExt.size > 0) {
        baseList = saleProducts.filter((sp) => {
          const ov = bySaleForCenter.get(sp.id);
          if (ov) return ov.isExtended !== false;
          return !salesWithAnyExt.has(sp.id);
        });
      }
    }

    if (!isSpecificActiveCenter || !activeCenterId || recipeSubstitutions.length === 0) {
      return baseList;
    }

    const effProdById = new Map<string, ProductionProduct>();
    scopedProductionProducts.forEach((pr) => effProdById.set(pr.id, pr));

    return baseList.map((sp) =>
      resolveEffectiveSaleProductForCenter(
        sp,
        activeCenterId,
        recipeSubstitutions,
        allItemsById,
        effProdById
      )
    );
  }, [
    saleProducts,
    activeCenterId,
    isSpecificActiveCenter,
    masterExtensions.productOverrides,
    recipeSubstitutions,
    allItemsById,
    scopedProductionProducts,
  ]);

  const scopedCombos = useMemo(() => {
    if (!isSpecificActiveCenter || masterExtensions.productOverrides.length === 0) {
      return combos;
    }
    const byComboForCenter = new Map<string, (typeof masterExtensions.productOverrides)[number]>();
    const combosWithAnyExt = new Set<string>();
    masterExtensions.productOverrides.forEach((o) => {
      if (o.itemType !== 'combo') return;
      combosWithAnyExt.add(o.productId);
      if (o.centerId === activeCenterId) byComboForCenter.set(o.productId, o);
    });
    if (combosWithAnyExt.size === 0) return combos;
    return combos.filter((cb) => {
      const ov = byComboForCenter.get(cb.id);
      if (ov) return ov.isExtended !== false;
      return !combosWithAnyExt.has(cb.id);
    });
  }, [combos, activeCenterId, isSpecificActiveCenter, masterExtensions.productOverrides]);

  return (
    <AppContext.Provider
      value={{
        userRole,
        setUserRole,
        users,
        addUser,
        updateUser,
        deleteUser,
        updateUserCustomPermissions,
        activeUserId,
        setActiveUserId,
        rolePermissions,
        hasPermission,
        updateRolePermissions,
        providers: scopedProviders,
        allProviders: providers,
        addProvider,
        updateProvider,
        deleteProvider,
        items: scopedItems,
        allItems: items,
        allProductionProducts: productionProducts,
        allSaleProducts: saleProducts,
        allCombos: combos,
        masterExtensions,
        refreshMasterExtensions,
        recipeSubstitutions,
        recipeSubstitutionsMissingTable,
        refreshRecipeSubstitutions,
        deleteItem,
        providerItems,
        orders,
        stockCounts,
        receptionHours,
        priceHistory,
        expenses,
        auditLogs,
        branding,
        updateBranding,
        employees,
        addOrUpdateEmployee,
        toggleEmployeeStatus,
        addHourlyRateLog,
        clockRecords,
        allClockRecords,
        clockIn,
        clockOut,
        correctClockRecord,
        voidClockRecord,
        employeeConsumptions,
        addEmployeeConsumptionFromReceipt,
        employeeAdvances,
        addOrUpdateAdvance,
        voidAdvance,
        payruns,
        createPayrun,
        markEmployeePaid,
        unmarkEmployeePaid,
        voidPayrun,
        cashShifts,
        cashLines,
        cashMovements,
        masterCashBoxes,
        operativeCashBoxes,
        openCashShift,
        addCashLine,
        recordCashMovement,
        withdrawCashToMaster,
        transferCashBetweenLines,
        closeCashLine,
        closeCashShift,
        closeCashShiftBlind,
        reconcileCashShift,
        voidCashShift,
        addOrUpdateOperativeCashBox,
        toggleOperativeCashBoxActive,
        deleteOperativeCashBox,
        addOrUpdateMasterCashBox,
        toggleMasterCashBoxActive,
        deleteMasterCashBox,
        restaurantTables,
        reservations,
        addReservation,
        updateReservation,
        cancelReservation,
        markReservationFulfilled,
        checkOverbooking,
        siteConfigs,
        tableConfigs,
        saleTypeConfigs,
        addSiteConfig,
        updateSiteConfig,
        toggleSiteStatus,
        deleteSiteConfig,
        addTableConfig,
        updateTableConfig,
        toggleTableStatus,
        toggleTableFree,
        deleteTableConfig,
        addSaleTypeConfig,
        updateSaleTypeConfig,
        toggleSaleTypeStatus,
        deleteSaleTypeConfig,
        saleOrders,
        refreshSaleOrders,
        createSaleOrder,
        updateSaleOrder,
        generateComandaPDF,
        updateSaleOrderStatus,
        processOrderBilling,
        cancelSaleOrder,
        productOptionGroups,
        addProductOptionGroup,
        addOptionToGroup,
        deleteOptionFromGroup,
        toggleOptionGroupActive,
        toggleGroupSelectionType,
        saleProducts: scopedSaleProducts,
        productionProducts: scopedProductionProducts,
        addOrUpdateSaleProduct,
        deleteSaleProduct,
        toggleSaleProductActive,
        duplicateSaleProduct,
        addOrUpdateProductionProduct,
        deleteProductionProduct,
        toggleProductionProductActive,
        duplicateProductionProduct,
        combos: scopedCombos,
        addOrUpdateCombo,
        deleteCombo,
        toggleComboActive,
        duplicateCombo,
        ccMovements,
        setCcMovements,
        ccReceipts,
        setCcReceipts,
        toast,
        showToast,
        hideToast,
        getProviderState,
        getProviderActiveOrder,
        getProviderActiveCount,
        reorderProviderInDay,
        moveProviderToPosition,
        updateProviderDays,
        saveStockCount,
        createOrder,
        updateOrder,
        updateOrderStatus,
        deleteOrder,
        clearAllOrders,
        receiveGoods,
        recordPayment,
        updateReceptionHours,
        addOrUpdateProvider,
        clients,
        addOrUpdateClient,
        deleteClient,
        addOrUpdateItem,
        resetToDefaults,
        itemCategories,
        itemSubcategories,
        itemUnits,
        clientDestinations,
        orderQuickNotes,
        kitchens,
        setItemCategories: saveItemCategories as any,
        setItemSubcategories: saveItemSubcategories as any,
        setItemUnits: saveItemUnits as any,
        setClientDestinations: saveClientDestinations as any,
        setOrderQuickNotes: saveOrderQuickNotes as any,
        setKitchens: saveKitchens as any,
        saleCategories,
        saleSubcategories,
        setSaleCategories: saveSaleCategories as any,
        setSaleSubcategories: saveSaleSubcategories as any,
        saveSaleCategories,
        saveSaleSubcategories,
        productionCategories,
        productionSubcategories,
        productionUnits,
        productionWarehouses,
        setProductionCategories: saveProductionCategories as any,
        setProductionSubcategories: saveProductionSubcategories as any,
        setProductionUnits: saveProductionUnits as any,
        setProductionWarehouses: saveProductionWarehouses as any,
        saveProductionCategories,
        saveProductionSubcategories,
        saveProductionUnits,
        saveProductionWarehouses,
        specialHoursPercentage,
        updateSpecialHoursPercentage,
        deleteClockRecord,
        activeModuleKey,
        setActiveModuleKey,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
