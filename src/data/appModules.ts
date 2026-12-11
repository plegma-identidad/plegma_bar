import { AppModuleKey, EffectiveModuleLevel, ProfileModuleLevel, UserExtraModuleLevel } from '../types';

/**
 * Define cómo interactúa cada pantalla con el selector multi-centro:
 * - 'single': operativa por concesión puntual (NO permite "Todas las Concesiones")
 * - 'consolidable': permite ver una concesión individual O "Todas las Concesiones"
 * - 'global': catálogo compartido de la Razón Social Madre (no cambia por concesión)
 */
export type ModuleCenterScope = 'single' | 'consolidable' | 'global';

export interface AppModuleDefinition {
  key: AppModuleKey;
  label: string;
  description: string;
  sectionId:
    | 'gestion_operativa'
    | 'ventas'
    | 'compras_comprobantes'
    | 'reportes_control'
    | 'recursos_humanos'
    | 'maestros';
  sectionLabel: string;
  centerScope: ModuleCenterScope;
}

export const APP_MODULES: AppModuleDefinition[] = [
  // Gestión Operativa
  {
    key: 'kanban',
    label: 'Tablero Semanal',
    description: 'Kanban semanal de proveedores y conteos',
    sectionId: 'gestion_operativa',
    sectionLabel: 'Gestión Operativa',
    centerScope: 'single',
  },
  {
    key: 'items',
    label: 'Maestro Insumos & Stock',
    description: 'Catálogo compartido de insumos con stock por concesión',
    sectionId: 'gestion_operativa',
    sectionLabel: 'Gestión Operativa',
    centerScope: 'single',
  },
  {
    key: 'traslados',
    label: 'Traslados entre Concesiones',
    description: 'Envío y recepción de materias primas con trazabilidad de stock entre centros',
    sectionId: 'gestion_operativa',
    sectionLabel: 'Gestión Operativa',
    centerScope: 'consolidable',
  },
  {
    key: 'producciones',
    label: 'Producciones',
    description: 'Preparaciones internas, recetas de insumos y costos',
    sectionId: 'gestion_operativa',
    sectionLabel: 'Gestión Operativa',
    centerScope: 'global',
  },

  // Ventas
  {
    key: 'ventas_carta',
    label: 'Prod. de Venta (Carta)',
    description: 'Recetas, productos de fabricación y reventa',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'global',
  },
  {
    key: 'ventas_combos',
    label: 'Combos',
    description: 'Combos configurables, secciones y recargos',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'global',
  },
  {
    key: 'ventas_pedidos',
    label: 'Ventas — Comandas v2.0',
    description: 'Toma POS táctil, comandas a cocina y cobro dividido',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'single',
  },
  {
    key: 'cocina_kds',
    label: 'Monitor de Cocina (KDS)',
    description: 'Pantalla KDS táctil, tiempos de preparación y consolidado',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'single',
  },
  {
    key: 'ventas_caja',
    label: 'Ventas — Control de Caja',
    description: 'Apertura, cierres de turno, retiros y conciliación',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'single',
  },
  {
    key: 'ventas_cc',
    label: 'Ventas — Cuenta Corriente',
    description: 'Cuentas corrientes de clientes, consumos y recibos',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'single',
  },
  {
    key: 'ventas_reservas',
    label: 'Ventas — Reservas de Mesas',
    description: 'Gestión de comensales, mesas y reservas',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'single',
  },
  {
    key: 'sales_config',
    label: 'Ventas — Configuración Comercial',
    description: 'Mesas físicas, capacidad, tipos de venta y sectores',
    sectionId: 'ventas',
    sectionLabel: 'Ventas',
    centerScope: 'single',
  },

  // Compras y Gastos
  {
    key: 'gastos',
    label: 'Bandeja de Gastos',
    description: 'Consolidación de egresos, recurrentes y comprobantes',
    sectionId: 'compras_comprobantes',
    sectionLabel: 'Compras y Gastos',
    centerScope: 'single',
  },
  {
    key: 'inbox',
    label: 'Bandeja de Pedidos y Pagos',
    description: 'Órdenes, recepciones, comprobantes y pagos',
    sectionId: 'compras_comprobantes',
    sectionLabel: 'Compras y Gastos',
    centerScope: 'single',
  },

  // Reportes y Control
  {
    key: 'monitor_multicentro',
    label: 'Monitor Multi-Centro',
    description: 'Comparativo gerencial de concesiones, cajas, stock y marcaciones',
    sectionId: 'reportes_control',
    sectionLabel: 'Reportes y Control',
    centerScope: 'consolidable',
  },
  {
    key: 'dashboard',
    label: 'Dashboard Compras',
    description: 'KPIs de compras, variaciones y análisis',
    sectionId: 'reportes_control',
    sectionLabel: 'Reportes y Control',
    centerScope: 'consolidable',
  },
  {
    key: 'audit',
    label: 'Auditoría & Trazabilidad',
    description: 'Log de actividades y eventos del sistema',
    sectionId: 'reportes_control',
    sectionLabel: 'Reportes y Control',
    centerScope: 'consolidable',
  },

  // Recursos Humanos
  {
    key: 'rrhh-empleados',
    label: 'RRHH — Empleados',
    description: 'Fichas, puestos, valor hora y cronogramas',
    sectionId: 'recursos_humanos',
    sectionLabel: 'Recursos Humanos',
    centerScope: 'consolidable',
  },
  {
    key: 'rrhh-marcacion',
    label: 'RRHH — Marcación',
    description: 'Registro de reloj y control de asistencia',
    sectionId: 'recursos_humanos',
    sectionLabel: 'Recursos Humanos',
    centerScope: 'single',
  },
  {
    key: 'rrhh-adelantos',
    label: 'RRHH — Adelantos / Consumos',
    description: 'Vales, adelantos y consumos de personal',
    sectionId: 'recursos_humanos',
    sectionLabel: 'Recursos Humanos',
    centerScope: 'single',
  },
  {
    key: 'rrhh-liquidaciones',
    label: 'RRHH — Liquidaciones',
    description: 'Cálculo de haberes y horas trabajadas consolidadas',
    sectionId: 'recursos_humanos',
    sectionLabel: 'Recursos Humanos',
    centerScope: 'consolidable',
  },

  // Maestros
  {
    key: 'maestros-clientes',
    label: 'Maestros — Clientes',
    description: 'Cuentas corrientes y clientes',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'consolidable',
  },
  {
    key: 'maestros-proveedores',
    label: 'Maestros — Proveedores',
    description: 'Fichas comerciales y rubros',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'global',
  },
  {
    key: 'maestros-usuarios',
    label: 'Maestros — Usuarios, Roles y Perfiles',
    description: 'Gestión de usuarios, roles, perfiles y permisos',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'global',
  },
  {
    key: 'maestros-centros',
    label: 'Maestros — Razón Social y Concesiones',
    description: 'Razón social madre, sucursales y concesiones',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'global',
  },
  {
    key: 'maestros-depositos',
    label: 'Maestros — Depósitos y Almacenes',
    description: 'Puntos de acopio y ubicaciones',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'global',
  },
  {
    key: 'maestros-cuentas',
    label: 'Maestros — Caja y Cuentas Bancarias',
    description: 'Cuentas operativas y saldos',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'single',
  },
  {
    key: 'maestros-branding',
    label: 'Maestros — Configuración de Marca',
    description: 'Colores, logos y estilo de navegación',
    sectionId: 'maestros',
    sectionLabel: 'Maestros',
    centerScope: 'global',
  },
];

export const APP_MODULE_SECTIONS = [
  { id: 'gestion_operativa', label: 'Gestión Operativa' },
  { id: 'ventas', label: 'Ventas' },
  { id: 'compras_comprobantes', label: 'Compras y Gastos' },
  { id: 'reportes_control', label: 'Reportes y Control' },
  { id: 'recursos_humanos', label: 'Recursos Humanos' },
  { id: 'maestros', label: 'Maestros' },
] as const;

export const MODULE_LEVEL_RANK: Record<EffectiveModuleLevel, number> = {
  none: 0,
  view: 1,
  create: 2,
  edit: 3,
};

export function createEmptyProfileAccess(
  defaultLevel: ProfileModuleLevel = 'none'
): Record<AppModuleKey, ProfileModuleLevel> {
  return APP_MODULES.reduce((acc, mod) => {
    acc[mod.key] = defaultLevel;
    return acc;
  }, {} as Record<AppModuleKey, ProfileModuleLevel>);
}

export function resolveEffectiveModuleLevel(
  isSuperAdmin: boolean | undefined,
  profileAccess: Partial<Record<AppModuleKey, ProfileModuleLevel>> | undefined,
  extraPermissions: Partial<Record<AppModuleKey, UserExtraModuleLevel | 'none'>> | undefined,
  moduleKey: AppModuleKey
): EffectiveModuleLevel {
  if (isSuperAdmin) return 'edit';

  const baseLevel: EffectiveModuleLevel =
    profileAccess?.[moduleKey] ||
    (moduleKey === 'traslados' && profileAccess?.[moduleKey] === undefined
      ? profileAccess?.items || 'none'
      : 'none');
  const extraLevel: EffectiveModuleLevel = extraPermissions?.[moduleKey] || 'none';

  return MODULE_LEVEL_RANK[extraLevel] >= MODULE_LEVEL_RANK[baseLevel]
    ? extraLevel
    : baseLevel;
}

export function isAppModuleKey(value: string): value is AppModuleKey {
  return APP_MODULES.some((m) => m.key === value);
}

export function getModuleLabel(key: AppModuleKey): string {
  return APP_MODULES.find((m) => m.key === key)?.label || key;
}

export function getModuleCenterScope(key: AppModuleKey | null): ModuleCenterScope {
  if (!key) return 'single';
  return APP_MODULES.find((m) => m.key === key)?.centerScope || 'single';
}
