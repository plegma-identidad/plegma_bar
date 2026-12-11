import {
  Kanban,
  Package,
  FileText,
  TrendingUp,
  Clock,
  ShieldCheck,
  Layers,
  SlidersHorizontal,
  ShoppingBag,
  BarChart3,
  Users,
  Building2,
  Building,
  CreditCard,
  Palette,
  Receipt,
  Utensils,
  Calendar,
  ChefHat,
  DollarSign,
  Flame,
  MapPin,
  Activity,
  ArrowLeftRight,
} from 'lucide-react';

export interface NavSubItem {
  id: string;
  label: string;
  shortLabel?: string;
  description: string;
  icon: any;
}

export interface NavSection {
  id: string;
  label: string;
  icon: any;
  items: NavSubItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'gestion_operativa',
    label: 'Gestión Operativa',
    icon: SlidersHorizontal,
    items: [
      {
        id: 'kanban',
        label: 'Tablero Semanal',
        shortLabel: 'Tablero',
        description: 'Kanban semanal de proveedores & conteos',
        icon: Kanban,
      },
      {
        id: 'items',
        label: 'Maestro Insumos & Stock',
        shortLabel: 'Insumos',
        description: 'Catálogo de insumos, límites & precios',
        icon: Package,
      },
      {
        id: 'traslados',
        label: 'Traslados entre Concesiones',
        shortLabel: 'Traslados',
        description: 'Envío, recepción & trazabilidad de stock entre centros',
        icon: ArrowLeftRight,
      },
      {
        id: 'producciones',
        label: 'Producciones',
        shortLabel: 'Producciones',
        description: 'Preparaciones internas, recetas de insumos & costos',
        icon: ChefHat,
      },
    ],
  },
  {
    id: 'ventas',
    label: 'Ventas',
    icon: Utensils,
    items: [
      {
        id: 'ventas_carta',
        label: 'Prod. de Venta (Carta)',
        shortLabel: 'Carta',
        description: 'Recetas, productos de fabricación & reventa',
        icon: ChefHat,
      },
      {
        id: 'ventas_combos',
        label: 'Combos',
        shortLabel: 'Combos',
        description: 'Combos configurables, secciones, opciones & recargos',
        icon: Layers,
      },
      {
        id: 'ventas_pedidos',
        label: 'Ventas — Comandas v2.0',
        shortLabel: 'Comandas',
        description: 'Toma POS táctil, comandas a cocina & cobro dividido',
        icon: Utensils,
      },
      {
        id: 'cocina_kds',
        label: 'Monitor de Cocina (KDS)',
        shortLabel: 'Cocina KDS',
        description: 'Pantalla KDS táctil, semáforos, tiempos de preparación & consolidado',
        icon: Flame,
      },
      {
        id: 'ventas_caja',
        label: 'Ventas — Control de Caja',
        shortLabel: 'Caja',
        description: 'Apertura, cierres de turno, retiros & conciliación',
        icon: CreditCard,
      },
      {
        id: 'ventas_cc',
        label: 'Ventas — Cuenta Corriente',
        shortLabel: 'Cta. Cte.',
        description: 'Cuentas corrientes de clientes, consumos & recibos',
        icon: Receipt,
      },
      {
        id: 'ventas_reservas',
        label: 'Ventas — Reservas de Mesas',
        shortLabel: 'Reservas',
        description: 'Gestión de comensales, mesas & reservas',
        icon: Calendar,
      },
      {
        id: 'sales_config',
        label: 'Ventas — Configuración Comercial',
        shortLabel: 'Config. Ventas',
        description: 'Mesas físicas, capacidad, tipos de venta & sectores',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    id: 'compras_comprobantes',
    label: 'Compras y Gastos',
    icon: ShoppingBag,
    items: [
      {
        id: 'gastos',
        label: 'Bandeja de Gastos',
        shortLabel: 'Gastos',
        description: 'Consolidación de egresos, recurrentes & comprobantes',
        icon: DollarSign,
      },
      {
        id: 'inbox',
        label: 'Bandeja de Pedidos y Pagos',
        shortLabel: 'Pedidos',
        description: 'Órdenes, recepciones, comprobantes & pagos',
        icon: FileText,
      },
    ],
  },
  {
    id: 'reportes_control',
    label: 'Reportes y Control',
    icon: BarChart3,
    items: [
      {
        id: 'monitor_multicentro',
        label: 'Monitor Multi-Centro',
        shortLabel: 'Multi-Centro',
        description: 'Comparativo gerencial de concesiones y marcaciones',
        icon: Activity,
      },
      {
        id: 'dashboard',
        label: 'Dashboard Compras',
        shortLabel: 'Dashboard',
        description: 'KPIs de compras, variaciones & análisis',
        icon: TrendingUp,
      },
      {
        id: 'audit',
        label: 'Auditoría & Trazabilidad',
        shortLabel: 'Auditoría',
        description: 'Log de actividades & eventos del sistema',
        icon: ShieldCheck,
      },
    ],
  },
  {
    id: 'recursos_humanos',
    label: 'Recursos Humanos',
    icon: Users,
    items: [
      {
        id: 'rrhh-empleados',
        label: 'Empleados',
        shortLabel: 'Empleados',
        description: 'Fichas, puestos, valor hora & cronogramas',
        icon: Users,
      },
      {
        id: 'rrhh-marcacion',
        label: 'Marcación',
        shortLabel: 'Marcación',
        description: 'Registro de reloj & control de asistencia',
        icon: Clock,
      },
      {
        id: 'rrhh-adelantos',
        label: 'Adelantos / Consumos',
        shortLabel: 'Adelantos',
        description: 'Vales, adelantos & consumos de personal',
        icon: CreditCard,
      },
      {
        id: 'rrhh-liquidaciones',
        label: 'Liquidaciones',
        shortLabel: 'Liquidaciones',
        description: 'Cálculo de haberes & horas trabajadas',
        icon: FileText,
      },
    ],
  },
  {
    id: 'maestros',
    label: 'Maestros',
    icon: Layers,
    items: [
      {
        id: 'maestros-clientes',
        label: 'Clientes',
        shortLabel: 'Clientes',
        description: 'Cuentas Corrientes & Ventas',
        icon: Users,
      },
      {
        id: 'maestros-proveedores',
        label: 'Proveedores',
        shortLabel: 'Proveedores',
        description: 'Fichas Comerciales & Rubros',
        icon: Building2,
      },
      {
        id: 'maestros-usuarios',
        label: 'Usuarios y Roles',
        shortLabel: 'Usuarios',
        description: 'Gestión & Matriz de Permisos',
        icon: ShieldCheck,
      },
      {
        id: 'maestros-centros',
        label: 'Razón Social & Concesiones',
        shortLabel: 'Concesiones',
        description: 'Razón social madre & sucursales',
        icon: MapPin,
      },
      {
        id: 'maestros-depositos',
        label: 'Depósitos y Almacenes',
        shortLabel: 'Depósitos',
        description: 'Puntos de acopio & ubicaciones',
        icon: Building,
      },
      {
        id: 'maestros-cuentas',
        label: 'Caja y Cuentas Bancarias',
        shortLabel: 'Cuentas',
        description: 'Cuentas operativas & saldos',
        icon: CreditCard,
      },
      {
        id: 'maestros-branding',
        label: 'Configuración de Marca',
        shortLabel: 'Marca',
        description: 'Colores, logos & UI Sandbox',
        icon: Palette,
      },
    ],
  },
];
