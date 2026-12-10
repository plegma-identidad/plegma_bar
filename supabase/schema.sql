-- ====================================================================
-- PLEGMA - SCRIPT SQL COMPLETO DE ESTRUCTURA Y BASE DE DATOS EN SUPABASE
-- Ejecutar este script en el SQL Editor del panel de Supabase
-- ====================================================================

-- --------------------------------------------------------------------
-- FASE 1: CONFIGURACIÓN BASE, USUARIOS Y TABLAS SIN LLAVES FORÁNEAS
-- --------------------------------------------------------------------

-- 1.1 Configuración de Branding e Identidad Visual
CREATE TABLE IF NOT EXISTS public.branding_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    logo_url TEXT,
    company_name TEXT,
    company_subtitle TEXT,
    cuit TEXT,
    address TEXT,
    phone TEXT,
    email TEXT,
    navigation_style TEXT DEFAULT 'sidebar',
    menu_bg_hex TEXT,
    menu_text_hex TEXT,
    menu_active_bg_hex TEXT,
    menu_active_text_hex TEXT,
    menu_font_family TEXT,
    app_bg_hex TEXT,
    card_bg_hex TEXT,
    primary_hex TEXT,
    button_bg_hex TEXT,
    button_text_hex TEXT,
    font_family TEXT,
    kanban_colors JSONB,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 1.2 Opciones Maestras de Configuración (Categorías, Subcategorías, Unidades, Rubros)
CREATE TABLE IF NOT EXISTS public.config_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL, -- 'category', 'subcategory', 'unit', 'rubro', 'position', 'profile'
    name TEXT NOT NULL,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 1.3 Sitios / Sectores del Salón
CREATE TABLE IF NOT EXISTS public.site_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT true,
    sort_order INT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 1.4 Cajas Fuertes Maestras (Permanentes)
CREATE TABLE IF NOT EXISTS public.master_cash_boxes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    box_type TEXT NOT NULL,
    status TEXT DEFAULT 'Siempre Abierta',
    current_balance NUMERIC DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 1.5 Roles Granulares de Seguridad
CREATE TABLE IF NOT EXISTS public.granular_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    module_access JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 1.6 Perfiles de Usuarios de la Aplicación
CREATE TABLE IF NOT EXISTS public.app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    dni TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    address TEXT,
    profile_name TEXT,
    role TEXT,
    assigned_role_ids UUID[],
    status TEXT DEFAULT 'Activo',
    last_access TIMESTAMPTZ,
    custom_permissions JSONB,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- --------------------------------------------------------------------
-- FASE 2: ENTIDADES MAESTRAS PRINCIPALES
-- --------------------------------------------------------------------

-- 2.1 Proveedores
CREATE TABLE IF NOT EXISTS public.providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    commercial_name TEXT,
    rubro TEXT,
    subrubro TEXT,
    logo_url TEXT,
    cuit TEXT,
    phone TEXT,
    whatsapp TEXT,
    email TEXT,
    address TEXT,
    order_days TEXT[] DEFAULT '{}'::text[],
    delivery_days TEXT[] DEFAULT '{}'::text[],
    priority INT DEFAULT 1,
    day_priorities JSONB DEFAULT '{}'::jsonb,
    purchase_frequency TEXT,
    cutoff_time TEXT,
    habitual_lead_time_days INT,
    payment_condition TEXT,
    payment_term_days INT,
    current_account BOOLEAN DEFAULT false,
    bank_name TEXT,
    account_owner TEXT,
    alias TEXT,
    cbu_cvu TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2.2 Artículos e Insumos (Inventario)
CREATE TABLE IF NOT EXISTS public.items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL,
    subcategory TEXT,
    brand TEXT,
    storage_unit TEXT NOT NULL,
    purchase_unit TEXT NOT NULL,
    pack_quantity NUMERIC DEFAULT 1,
    location TEXT,
    current_stock NUMERIC DEFAULT 0,
    min_stock NUMERIC DEFAULT 0,
    max_stock NUMERIC DEFAULT 0,
    current_price NUMERIC DEFAULT 0,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2.3 Clientes
CREATE TABLE IF NOT EXISTS public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    has_current_account BOOLEAN DEFAULT false,
    differentiated_billing BOOLEAN DEFAULT false,
    is_default BOOLEAN DEFAULT false,
    is_employee BOOLEAN DEFAULT false,
    is_generic BOOLEAN DEFAULT false,
    debt NUMERIC DEFAULT 0,
    client_type TEXT,
    cuit TEXT,
    email TEXT,
    active BOOLEAN DEFAULT true,
    destinations TEXT[] DEFAULT '{}'::text[],
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2.4 Empleados (RRHH)
CREATE TABLE IF NOT EXISTS public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dni TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    birth_date DATE,
    gender TEXT,
    position TEXT NOT NULL,
    profile TEXT NOT NULL,
    login_email TEXT,
    enable_clock_in BOOLEAN DEFAULT true,
    hourly_rate NUMERIC DEFAULT 0,
    is_partner BOOLEAN DEFAULT false,
    related_provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    bank_company TEXT,
    account_type TEXT,
    cbu_cvu TEXT,
    alias TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2.5 Mesas Físicas del Restaurant
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    number TEXT UNIQUE NOT NULL,
    capacity INT NOT NULL,
    site_id UUID REFERENCES public.site_configs(id) ON DELETE RESTRICT,
    site_name TEXT,
    name TEXT,
    is_free BOOLEAN DEFAULT true,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2.6 Canales y Tipos de Venta POS
CREATE TABLE IF NOT EXISTS public.sale_type_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    is_salon_sale BOOLEAN DEFAULT true,
    requires_table BOOLEAN DEFAULT false,
    requires_client BOOLEAN DEFAULT false,
    initial_order_status TEXT DEFAULT 'Pendiente',
    final_order_status TEXT DEFAULT 'Facturado',
    auto_print_ticket BOOLEAN DEFAULT true,
    kitchen_printer TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2.7 Grupos de Opciones y Adicionales de Productos
CREATE TABLE IF NOT EXISTS public.product_option_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    is_required BOOLEAN DEFAULT false,
    selection_type TEXT DEFAULT 'single',
    max_selection INT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- --------------------------------------------------------------------
-- FASE 3: RELACIONES INTERMEDIAS Y TABLAS HIJO DE MAESTROS
-- --------------------------------------------------------------------

-- 3.1 Relación Proveedor <-> Ítem de Inventario
CREATE TABLE IF NOT EXISTS public.provider_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID REFERENCES public.providers(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.items(id) ON DELETE CASCADE,
    supplier_product_code TEXT,
    purchase_unit TEXT,
    pack_quantity NUMERIC,
    min_stock NUMERIC,
    max_stock NUMERIC,
    last_purchase_price NUMERIC,
    last_purchase_date TIMESTAMPTZ,
    is_primary_supplier BOOLEAN DEFAULT false,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(provider_id, item_id)
);

-- 3.2 Opciones Individuales de Productos
CREATE TABLE IF NOT EXISTS public.product_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID REFERENCES public.product_option_groups(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    price_modifier NUMERIC DEFAULT 0,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 3.3 Horarios Fijos de Empleados
CREATE TABLE IF NOT EXISTS public.work_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    shift_name TEXT DEFAULT 'Turno 1',
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    is_special_hours BOOLEAN DEFAULT false,
    special_hourly_rate NUMERIC,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Configuración Global de Recursos Humanos
CREATE TABLE IF NOT EXISTS public.hr_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    special_hours_percentage NUMERIC DEFAULT 50,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3.4 Historial de Tarifas Horarias de Empleados
CREATE TABLE IF NOT EXISTS public.hourly_rate_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ DEFAULT now(),
    old_price NUMERIC NOT NULL,
    new_price NUMERIC NOT NULL,
    percentage_increase NUMERIC NOT NULL,
    modified_by TEXT NOT NULL,
    notes TEXT
);

-- --------------------------------------------------------------------
-- FASE 4: OPERATIVA DE CAJAS, FICHAJE, ADELANTOS Y RESERVAS
-- --------------------------------------------------------------------

-- 4.1 Turnos de Caja (Apertura y Cierre)
CREATE TABLE IF NOT EXISTS public.cash_shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift TEXT NOT NULL, -- 'Mañana' | 'Tarde'
    name TEXT NOT NULL,
    status TEXT DEFAULT 'Abierta', -- 'Abierta' | 'Cerrada' | 'Conciliada' | 'Anulada'
    opened_by_user_id UUID REFERENCES public.app_users(id),
    opened_by_user_name TEXT NOT NULL,
    notes TEXT,
    closed_at TIMESTAMPTZ,
    reconciled_at TIMESTAMPTZ,
    reconciled_by_user_name TEXT,
    total_difference NUMERIC,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4.2 Líneas de Caja por Turno (Medios de Pago)
CREATE TABLE IF NOT EXISTS public.cash_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift_id UUID REFERENCES public.cash_shifts(id) ON DELETE CASCADE,
    box_type TEXT NOT NULL,
    initial_amount NUMERIC DEFAULT 0,
    tickets_total NUMERIC DEFAULT 0,
    expenses_total NUMERIC DEFAULT 0,
    withdrawals_total NUMERIC DEFAULT 0,
    theoretical_amount NUMERIC DEFAULT 0,
    real_amount NUMERIC,
    difference NUMERIC,
    status TEXT DEFAULT 'Abierta',
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4.3 Movimientos de Caja
CREATE TABLE IF NOT EXISTS public.cash_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    line_id UUID REFERENCES public.cash_lines(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES public.cash_shifts(id) ON DELETE CASCADE,
    date_time TIMESTAMPTZ DEFAULT now(),
    type TEXT NOT NULL, -- 'Ingreso', 'Salida', 'Ticket', 'Gasto', 'Consumo', 'Retiro', 'Traspaso', 'Ajuste', 'Apertura'
    category TEXT,
    origin TEXT NOT NULL,
    voucher_number TEXT,
    amount NUMERIC NOT NULL,
    user_id UUID REFERENCES public.app_users(id),
    user_name TEXT NOT NULL,
    notes TEXT,
    target_line_id UUID REFERENCES public.cash_lines(id),
    target_master_box_id UUID REFERENCES public.master_cash_boxes(id)
);

-- 4.4 Fichajes y Control de Asistencia (Clock Records)
CREATE TABLE IF NOT EXISTS public.clock_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES public.employees(id) ON DELETE RESTRICT,
    dni TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    check_in TIMESTAMPTZ NOT NULL,
    check_out TIMESTAMPTZ,
    hours_worked NUMERIC,
    hourly_rate NUMERIC NOT NULL,
    total_cost NUMERIC,
    state TEXT DEFAULT 'Abierta', -- 'Abierta' | 'Cerrada' | 'Corregida' | 'Anulada'
    modified_by TEXT,
    modification_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 4.5 Reservas de Mesas
CREATE TABLE IF NOT EXISTS public.reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_time TIMESTAMPTZ NOT NULL,
    client_id UUID REFERENCES public.clients(id) ON DELETE RESTRICT,
    client_name TEXT NOT NULL,
    client_phone TEXT,
    guests_count INT NOT NULL,
    table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE RESTRICT,
    table_name TEXT NOT NULL,
    status TEXT DEFAULT 'Confirmada', -- 'Confirmada' | 'Cumplida' | 'Cancelada' | 'Histórica'
    created_by_user_id UUID REFERENCES public.app_users(id),
    created_by_user_name TEXT NOT NULL,
    notes TEXT,
    cancel_reason TEXT,
    fulfilled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- --------------------------------------------------------------------
-- FASE 5: OPERATIVA DE COMPRAS Y STOCK
-- --------------------------------------------------------------------

-- 5.1 Conteos de Stock
CREATE TABLE IF NOT EXISTS public.stock_counts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    count_number TEXT UNIQUE NOT NULL,
    provider_id UUID REFERENCES public.providers(id) ON DELETE RESTRICT,
    date TIMESTAMPTZ DEFAULT now(),
    user_id UUID REFERENCES public.app_users(id),
    user_name TEXT NOT NULL,
    status TEXT DEFAULT 'borrador',
    notes TEXT
);

CREATE TABLE IF NOT EXISTS public.stock_count_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stock_count_id UUID REFERENCES public.stock_counts(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.items(id) ON DELETE RESTRICT,
    previous_stock NUMERIC NOT NULL,
    current_stock NUMERIC NOT NULL,
    received_since_last_count NUMERIC DEFAULT 0,
    estimated_consumption NUMERIC DEFAULT 0,
    notes TEXT
);

-- 5.2 Pedidos a Proveedores
CREATE TABLE IF NOT EXISTS public.purchase_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT UNIQUE NOT NULL,
    date TIMESTAMPTZ DEFAULT now(),
    provider_id UUID REFERENCES public.providers(id) ON DELETE RESTRICT,
    expected_delivery_date DATE,
    user_id UUID REFERENCES public.app_users(id),
    user_name TEXT NOT NULL,
    status TEXT NOT NULL,
    general_notes TEXT,
    reception_hours_snapshot JSONB,
    estimated_total NUMERIC DEFAULT 0,
    final_received_total NUMERIC,
    reception_date TIMESTAMPTZ,
    invoice_or_receipt_number TEXT,
    delivery_type TEXT,
    payment_status TEXT DEFAULT 'Pendiente de pago',
    paid_amount NUMERIC DEFAULT 0,
    remaining_debt NUMERIC DEFAULT 0,
    payment_method TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
    item_id UUID REFERENCES public.items(id) ON DELETE RESTRICT,
    item_name TEXT NOT NULL,
    unit TEXT NOT NULL,
    suggested_qty NUMERIC NOT NULL,
    final_qty NUMERIC NOT NULL,
    received_qty NUMERIC,
    reference_price NUMERIC NOT NULL,
    item_notes TEXT
);

-- --------------------------------------------------------------------
-- FASE 6: OPERATIVA DE VENTAS POS, FACTURACIÓN Y CUENTAS CORRIENTES
-- --------------------------------------------------------------------

-- 6.1 Pedidos POS (Ventas)
CREATE TABLE IF NOT EXISTS public.sale_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number BIGSERIAL UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    sale_type_id UUID REFERENCES public.sale_type_configs(id) ON DELETE RESTRICT,
    sale_type_name TEXT NOT NULL,
    client_id UUID REFERENCES public.clients(id) ON DELETE RESTRICT,
    client_name TEXT NOT NULL,
    client_phone TEXT,
    table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
    table_name TEXT,
    total_amount NUMERIC DEFAULT 0,
    status TEXT DEFAULT 'Pendiente', -- 'Pendiente' | 'Comandado' | 'En Cocina' | 'Listo' | 'Entregado' | 'Cerrado' | 'Facturado' | 'Cancelado'
    created_by_user_id UUID REFERENCES public.app_users(id),
    created_by_user_name TEXT NOT NULL,
    general_notes TEXT,
    t1_created_at TIMESTAMPTZ DEFAULT now(),
    t2_comanda_at TIMESTAMPTZ,
    t3_kitchen_output_at TIMESTAMPTZ,
    t4_delivered_at TIMESTAMPTZ,
    kitchen_status TEXT DEFAULT 'Pendiente',
    t_kitchen_start TIMESTAMPTZ,
    t_kitchen_end TIMESTAMPTZ,
    kitchen_user_id UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
    kitchen_user_name TEXT,
    billing_details JSONB,
    delivery_address TEXT
);

CREATE TABLE IF NOT EXISTS public.sale_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES public.sale_orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    category TEXT,
    unit_price NUMERIC NOT NULL,
    cost_price NUMERIC,
    quantity NUMERIC NOT NULL,
    side_option TEXT,
    selected_options JSONB,
    subtotal NUMERIC NOT NULL,
    line_comment TEXT
);

-- 6.2 Movimientos de Cuenta Corriente (Clientes)
CREATE TABLE IF NOT EXISTS public.current_account_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
    date_time TIMESTAMPTZ DEFAULT now(),
    voucher_type TEXT NOT NULL,
    type TEXT NOT NULL, -- 'Venta' | 'Recibo' | 'Ajuste'
    total NUMERIC NOT NULL,
    ticket_detail TEXT,
    ticket_number TEXT,
    requester TEXT, -- Solicitante del pedido/consumo en Cuenta Corriente
    picked_up_by TEXT, -- Persona que retira el pedido/consumo en Cuenta Corriente
    destination TEXT, -- Destino del pedido/consumo en Cuenta Corriente
    line_state TEXT DEFAULT 'Pendiente' -- 'Pendiente' | 'Seleccionada' | 'Pagada'
);

-- 6.3 Recibos de Cobro
CREATE TABLE IF NOT EXISTS public.receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_number TEXT UNIQUE NOT NULL,
    client_id UUID REFERENCES public.clients(id) ON DELETE RESTRICT,
    date_time TIMESTAMPTZ DEFAULT now(),
    total_amount NUMERIC NOT NULL,
    status TEXT DEFAULT 'Pendiente',
    user_name TEXT NOT NULL,
    movement_ids UUID[],
    payment_method TEXT,
    cash_register TEXT,
    applied_to_payroll BOOLEAN DEFAULT false,
    billed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- --------------------------------------------------------------------
-- FASE 7: AUDITORÍA Y REGISTRO DE EVENTOS
-- --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ DEFAULT now(),
    user_id TEXT,
    user_name TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    old_value TEXT,
    new_value TEXT,
    details TEXT
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura y escritura publica temporal en audit_logs" ON public.audit_logs;
CREATE POLICY "Permitir lectura y escritura publica temporal en audit_logs"
  ON public.audit_logs FOR ALL USING (true) WITH CHECK (true);

-- --------------------------------------------------------------------
-- FASE 8: PRODUCTOS DE VENTA (CARTA) Y RECETAS / ESCANDALLOS
-- --------------------------------------------------------------------

-- 8.1 Productos de Producción (Semielaborados / Pre-elaboraciones)
CREATE TABLE IF NOT EXISTS public.production_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL DEFAULT 'General',
    unit TEXT NOT NULL DEFAULT 'kg',
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    warehouse TEXT NOT NULL DEFAULT 'Freezer Producción',
    yield_quantity NUMERIC(12, 2) NOT NULL DEFAULT 1.00,
    image_url TEXT,
    recipe_file_url TEXT,
    recipe_file_name TEXT,
    video_url TEXT,
    description TEXT,
    notes TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 8.1.1 Líneas de Receta / Escandallo para Productos de Producción (Solo Insumos)
CREATE TABLE IF NOT EXISTS public.production_product_recipes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    production_product_id UUID NOT NULL REFERENCES public.production_products(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
    item_name TEXT NOT NULL,
    quantity NUMERIC(12, 4) NOT NULL DEFAULT 0.0001,
    unit TEXT NOT NULL DEFAULT 'kg',
    unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 8.2 Maestro de Productos para la Venta (Carta)
CREATE TABLE IF NOT EXISTS public.sale_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    product_type TEXT NOT NULL CHECK (product_type IN ('Fabricación', 'Reventa')),
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL DEFAULT 'General',
    selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    profit_margin NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    linked_item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
    image_url TEXT,
    recipe_file_url TEXT,
    recipe_file_name TEXT,
    video_url TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 8.3 Líneas de Receta / Escandallo para Productos de Venta
CREATE TABLE IF NOT EXISTS public.sale_product_recipes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_product_id UUID NOT NULL REFERENCES public.sale_products(id) ON DELETE CASCADE,
    component_type TEXT NOT NULL,
    component_id UUID NOT NULL,
    component_name TEXT NOT NULL,
    quantity NUMERIC(12, 4) NOT NULL DEFAULT 0.0000,
    unit TEXT NOT NULL DEFAULT 'un',
    unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Índices de búsqueda y rendimiento
CREATE INDEX IF NOT EXISTS idx_prod_products_active ON public.production_products(active);
CREATE INDEX IF NOT EXISTS idx_prod_products_category ON public.production_products(category);
CREATE INDEX IF NOT EXISTS idx_prod_recipes_product ON public.production_product_recipes(production_product_id);
CREATE INDEX IF NOT EXISTS idx_prod_recipes_item ON public.production_product_recipes(item_id);
CREATE INDEX IF NOT EXISTS idx_sale_products_type ON public.sale_products(product_type);
CREATE INDEX IF NOT EXISTS idx_sale_products_category ON public.sale_products(category);
CREATE INDEX IF NOT EXISTS idx_sale_products_active ON public.sale_products(active);
CREATE INDEX IF NOT EXISTS idx_sale_product_recipes_product ON public.sale_product_recipes(sale_product_id);

-- Habilitar RLS
ALTER TABLE public.production_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_product_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_product_recipes ENABLE ROW LEVEL SECURITY;

-- Políticas de acceso público (desarrollo/producción PLEGMA)
DROP POLICY IF EXISTS "Permitir acceso publico production_products" ON public.production_products;
CREATE POLICY "Permitir acceso publico production_products"
    ON public.production_products FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico production_product_recipes" ON public.production_product_recipes;
CREATE POLICY "Permitir acceso publico production_product_recipes"
    ON public.production_product_recipes FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico sale_products" ON public.sale_products;
CREATE POLICY "Permitir acceso publico sale_products"
    ON public.sale_products FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico sale_product_recipes" ON public.sale_product_recipes;
CREATE POLICY "Permitir acceso publico sale_product_recipes"
    ON public.sale_product_recipes FOR ALL USING (true) WITH CHECK (true);



-- --------------------------------------------------------------------
-- ACTUALIZACIÓN: OPCIONES DE CONFIGURACIÓN Y POLÍTICAS DE PRODUCCIÓN
-- --------------------------------------------------------------------

-- Asegurar columnas de producción
ALTER TABLE public.production_products 
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS recipe_file_url TEXT,
  ADD COLUMN IF NOT EXISTS recipe_file_name TEXT,
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS warehouse TEXT DEFAULT 'Freezer Producción',
  ADD COLUMN IF NOT EXISTS subcategory TEXT DEFAULT 'General';

CREATE INDEX IF NOT EXISTS idx_prod_products_warehouse ON public.production_products(warehouse);
CREATE INDEX IF NOT EXISTS idx_prod_products_subcategory ON public.production_products(subcategory);

-- Categorías de Producción
INSERT INTO public.config_options (type, name, active)
VALUES
  ('production_category', 'Producciones cárnicas', true),
  ('production_category', 'Panadería', true),
  ('production_category', 'Salsas', true),
  ('production_category', 'Guarniciones', true),
  ('production_category', 'Pastas', true),
  ('production_category', 'Cafetería & Barra', true),
  ('production_category', 'Postres & Dulces', true),
  ('production_category', 'Varios', true)
ON CONFLICT DO NOTHING;

-- Subcategorías de Producción
INSERT INTO public.config_options (type, name, active)
VALUES
  ('production_subcategory', 'Milanesas', true),
  ('production_subcategory', 'Hamburguesas', true),
  ('production_subcategory', 'Carnes Braseadas', true),
  ('production_subcategory', 'Pollo', true),
  ('production_subcategory', 'Pescados', true),
  ('production_subcategory', 'Pizzas', true),
  ('production_subcategory', 'Panes Brioche', true),
  ('production_subcategory', 'Focaccias', true),
  ('production_subcategory', 'Salsas Caseras', true),
  ('production_subcategory', 'Emulsiones & Mayonesas', true),
  ('production_subcategory', 'Reducciones & Fondos', true),
  ('production_subcategory', 'Papas & Fritos', true),
  ('production_subcategory', 'Verduras Cocidas', true),
  ('production_subcategory', 'Purés', true),
  ('production_subcategory', 'Ensaladas', true),
  ('production_subcategory', 'Pastas Rellenas', true),
  ('production_subcategory', 'Pastas Largas', true),
  ('production_subcategory', 'Ñoquis', true),
  ('production_subcategory', 'Jarabes & Almíbares', true),
  ('production_subcategory', 'Infusiones', true),
  ('production_subcategory', 'Tortas', true),
  ('production_subcategory', 'General', true)
ON CONFLICT DO NOTHING;

-- Unidades de Medida para Producción
INSERT INTO public.config_options (type, name, active)
VALUES
  ('production_unit', 'kg', true),
  ('production_unit', 'u', true),
  ('production_unit', 'lt', true),
  ('production_unit', 'g', true),
  ('production_unit', 'ml', true),
  ('production_unit', 'porción', true)
ON CONFLICT DO NOTHING;

-- Almacenes de Guardado para Producción
INSERT INTO public.config_options (type, name, active)
VALUES
  ('production_warehouse', 'Freezer Producción', true),
  ('production_warehouse', 'Cámara Fría', true),
  ('production_warehouse', 'Depósito Seco', true),
  ('production_warehouse', 'Cocina Principal', true),
  ('production_warehouse', 'Barra', true),
  ('production_warehouse', 'Almacén General', true)
ON CONFLICT DO NOTHING;

-- ====================================================================
-- FASE 9: CLIENTES (VENTAS > CLIENTES)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    has_current_account BOOLEAN DEFAULT false,
    differentiated_billing BOOLEAN DEFAULT false,
    is_default BOOLEAN DEFAULT false,
    is_employee BOOLEAN DEFAULT false,
    is_generic BOOLEAN DEFAULT false,
    debt NUMERIC(12, 2) DEFAULT 0.00,
    client_type TEXT DEFAULT 'Salon',
    cuit TEXT,
    email TEXT,
    active BOOLEAN DEFAULT true,
    destinations TEXT[] DEFAULT '{}'::text[],
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ====================================================================
-- FASE 10: CONFIGURACIÓN POS (SECTORES, MESAS Y CANALES DE VENTA)
-- ====================================================================

-- 10.1 Mesas del Restaurante
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    number INT NOT NULL,
    capacity INT DEFAULT 4,
    site_id UUID REFERENCES public.site_configs(id) ON DELETE SET NULL,
    site_name TEXT,
    name TEXT,
    is_free BOOLEAN DEFAULT true,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 10.2 Canales / Tipos de Venta
CREATE TABLE IF NOT EXISTS public.sale_type_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    is_salon_sale BOOLEAN DEFAULT true,
    requires_table BOOLEAN DEFAULT false,
    requires_client BOOLEAN DEFAULT false,
    initial_order_status TEXT DEFAULT 'Pendiente',
    final_order_status TEXT DEFAULT 'Facturado',
    auto_print_ticket BOOLEAN DEFAULT true,
    kitchen_printer TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ====================================================================
-- FASE 11: COMANDAS Y PEDIDOS (VENTAS > COMANDAS V2.0)
-- ====================================================================

-- 11.1 Pedidos / Comandas Principales
CREATE TABLE IF NOT EXISTS public.sale_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number INT GENERATED BY DEFAULT AS IDENTITY,
    sale_type_id UUID REFERENCES public.sale_type_configs(id) ON DELETE SET NULL,
    sale_type_name TEXT DEFAULT 'Salón',
    client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
    client_name TEXT DEFAULT 'Consumidor Final',
    client_phone TEXT,
    table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
    table_name TEXT,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status TEXT DEFAULT 'Pendiente',
    created_by_user_id UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_by_user_name TEXT DEFAULT 'Administrador',
    general_notes TEXT,
    t1_created_at TIMESTAMPTZ DEFAULT now(),
    t2_comanda_at TIMESTAMPTZ,
    t3_kitchen_output_at TIMESTAMPTZ,
    t4_delivered_at TIMESTAMPTZ,
    kitchen_status TEXT DEFAULT 'Pendiente',
    t_kitchen_start TIMESTAMPTZ,
    t_kitchen_end TIMESTAMPTZ,
    kitchen_user_id UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
    kitchen_user_name TEXT,
    billing_details JSONB,
    delivery_address TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 11.2 Líneas de Ítems de la Comanda
CREATE TABLE IF NOT EXISTS public.sale_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.sale_orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    category TEXT DEFAULT 'General',
    unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    cost_price NUMERIC(12, 2),
    quantity INT NOT NULL DEFAULT 1,
    side_option TEXT,
    selected_options JSONB,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    line_comment TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ====================================================================
-- FASE 12: MAESTRO DE COMBOS CONFIGURABLES (VENTAS > COMBOS)
-- ====================================================================

-- 12.1 Combos Principales
CREATE TABLE IF NOT EXISTS public.combos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'Combos',
    subcategory TEXT DEFAULT 'General',
    selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    cost_price NUMERIC(12, 2) DEFAULT 0.00,
    profit_margin NUMERIC(6, 2) DEFAULT 0.00,
    image_url TEXT,
    description TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 12.2 Secciones / Pasos Configurables del Combo
CREATE TABLE IF NOT EXISTS public.combo_sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    combo_id UUID NOT NULL REFERENCES public.combos(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INT DEFAULT 1,
    required BOOLEAN DEFAULT true,
    min_quantity INT DEFAULT 1,
    max_quantity INT DEFAULT 1,
    allow_repeat BOOLEAN DEFAULT false,
    component_type_allowed TEXT DEFAULT 'ALL',
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 12.3 Opciones / Componentes por Sección de Combo
CREATE TABLE IF NOT EXISTS public.combo_section_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES public.combo_sections(id) ON DELETE CASCADE,
    combo_id UUID NOT NULL REFERENCES public.combos(id) ON DELETE CASCADE,
    component_type TEXT NOT NULL, -- 'INSUMO', 'PRODUCCION', 'PRODUCTO_VENTA'
    component_id TEXT NOT NULL,
    component_name TEXT NOT NULL,
    default_quantity NUMERIC(12, 4) DEFAULT 1,
    unit TEXT DEFAULT 'u',
    unit_cost NUMERIC(12, 2) DEFAULT 0.00,
    extra_price NUMERIC(12, 2) DEFAULT 0.00,
    available BOOLEAN DEFAULT true,
    sort_order INT DEFAULT 1,
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ====================================================================
-- FASE 13: ÍNDICES, POLÍTICAS RLS Y DATOS SEMILLA
-- ====================================================================

-- Índices de Rendimiento
CREATE INDEX IF NOT EXISTS idx_clients_code ON public.clients(code);
CREATE INDEX IF NOT EXISTS idx_clients_active ON public.clients(active);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_site ON public.restaurant_tables(site_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_active ON public.restaurant_tables(active);
CREATE INDEX IF NOT EXISTS idx_sale_type_configs_active ON public.sale_type_configs(active);
CREATE INDEX IF NOT EXISTS idx_sale_orders_status ON public.sale_orders(status);
CREATE INDEX IF NOT EXISTS idx_sale_orders_created_at ON public.sale_orders(created_at);
CREATE INDEX IF NOT EXISTS idx_sale_orders_client ON public.sale_orders(client_id);
CREATE INDEX IF NOT EXISTS idx_sale_orders_table ON public.sale_orders(table_id);
CREATE INDEX IF NOT EXISTS idx_sale_order_items_order ON public.sale_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_combos_code ON public.combos(code);
CREATE INDEX IF NOT EXISTS idx_combos_active ON public.combos(active);
CREATE INDEX IF NOT EXISTS idx_combos_category ON public.combos(category);
CREATE INDEX IF NOT EXISTS idx_combo_sections_combo ON public.combo_sections(combo_id);
CREATE INDEX IF NOT EXISTS idx_combo_section_items_section ON public.combo_section_items(section_id);
CREATE INDEX IF NOT EXISTS idx_combo_section_items_combo ON public.combo_section_items(combo_id);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_type_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_section_items ENABLE ROW LEVEL SECURITY;

-- Políticas de Acceso Público
DROP POLICY IF EXISTS "Permitir acceso publico clients" ON public.clients;
CREATE POLICY "Permitir acceso publico clients" ON public.clients FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico restaurant_tables" ON public.restaurant_tables;
CREATE POLICY "Permitir acceso publico restaurant_tables" ON public.restaurant_tables FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico sale_type_configs" ON public.sale_type_configs;
CREATE POLICY "Permitir acceso publico sale_type_configs" ON public.sale_type_configs FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico sale_orders" ON public.sale_orders;
CREATE POLICY "Permitir acceso publico sale_orders" ON public.sale_orders FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico sale_order_items" ON public.sale_order_items;
CREATE POLICY "Permitir acceso publico sale_order_items" ON public.sale_order_items FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico combos" ON public.combos;
CREATE POLICY "Permitir acceso publico combos" ON public.combos FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico combo_sections" ON public.combo_sections;
CREATE POLICY "Permitir acceso publico combo_sections" ON public.combo_sections FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico combo_section_items" ON public.combo_section_items;
CREATE POLICY "Permitir acceso publico combo_section_items" ON public.combo_section_items FOR ALL USING (true) WITH CHECK (true);

-- Semillas de Categorías de Combos
INSERT INTO public.config_options (type, name, active)
VALUES
  ('combo_category', 'Combos', true),
  ('combo_category', 'Meriendas', true),
  ('combo_category', 'Desayunos', true),
  ('combo_category', 'Almuerzos & Cenas', true),
  ('combo_category', 'Promociones Especiales', true)
ON CONFLICT DO NOTHING;

-- Semillas de Subcategorías de Combos
INSERT INTO public.config_options (type, name, active)
VALUES
  ('combo_subcategory', 'Hamburguesas & Minutas', true),
  ('combo_subcategory', 'Cafetería Clásica', true),
  ('combo_subcategory', 'Pizzas & Cervezas', true),
  ('combo_subcategory', 'Sandwiches', true),
  ('combo_subcategory', 'General', true)
ON CONFLICT DO NOTHING;

-- Semillas de Canales de Venta Base
INSERT INTO public.sale_type_configs (name, is_salon_sale, requires_table, requires_client, initial_order_status, final_order_status, auto_print_ticket)
VALUES
  ('Salón', true, true, false, 'Pendiente', 'Facturado', true),
  ('Take Away / Mostrador', false, false, false, 'Pendiente', 'Facturado', true),
  ('Delivery Propio', false, false, true, 'Pendiente', 'Facturado', true),
  ('PedidosYa / Apps', false, false, false, 'Pendiente', 'Facturado', false)
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------
-- VENTAS: CONTROL DE CAJA
-- ----------------------------------------------------

-- Cajas Maestras ("Siempre Abiertas")
CREATE TABLE IF NOT EXISTS public.master_cash_boxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  box_type TEXT,
  status TEXT DEFAULT 'Siempre Abierta',
  current_balance NUMERIC(15, 2) DEFAULT 0,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cajas Operativas (Puntos de Cobro / Medios de Pago de Turno)
CREATE TABLE IF NOT EXISTS public.operative_cash_boxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  default_initial_amount NUMERIC(15, 2) DEFAULT 0,
  active BOOLEAN DEFAULT TRUE,
  sort_order INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cajas de Turno (Aperturas y Cierres)
CREATE TABLE IF NOT EXISTS public.cash_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift TEXT NOT NULL, -- 'Mañana' | 'Tarde'
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Abierta', -- 'Abierta' | 'Cerrada' | 'Conciliada' | 'Anulada'
  opened_by_user_id UUID,
  opened_by_user_name TEXT NOT NULL,
  notes TEXT,
  closed_at TIMESTAMPTZ,
  reconciled_at TIMESTAMPTZ,
  reconciled_by_user_name TEXT,
  total_difference NUMERIC(15, 2) DEFAULT 0,
  void_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Líneas de Caja por Turno
CREATE TABLE IF NOT EXISTS public.cash_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID REFERENCES public.cash_shifts(id) ON DELETE CASCADE,
  box_type TEXT NOT NULL,
  initial_amount NUMERIC(15, 2) DEFAULT 0,
  tickets_total NUMERIC(15, 2) DEFAULT 0,
  expenses_total NUMERIC(15, 2) DEFAULT 0,
  withdrawals_total NUMERIC(15, 2) DEFAULT 0,
  theoretical_amount NUMERIC(15, 2) DEFAULT 0,
  real_amount NUMERIC(15, 2),
  difference NUMERIC(15, 2),
  difference_notes TEXT,
  status TEXT NOT NULL DEFAULT 'Abierta', -- 'Abierta' | 'Cerrada' | 'Conciliada'
  opened_by_user_id UUID,
  opened_by_user_name TEXT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Movimientos de Línea de Caja
CREATE TABLE IF NOT EXISTS public.cash_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_id UUID REFERENCES public.cash_lines(id) ON DELETE CASCADE,
  shift_id UUID REFERENCES public.cash_shifts(id) ON DELETE CASCADE,
  date_time TIMESTAMPTZ DEFAULT NOW(),
  type TEXT NOT NULL, -- 'Ingreso' | 'Salida' | 'Ticket' | 'Gasto' | 'Consumo' | 'Retiro' | 'Traspaso' | 'Ajuste' | 'Apertura'
  category TEXT,
  category_type TEXT,
  origin TEXT NOT NULL,
  voucher_number TEXT,
  amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
  user_id UUID,
  user_name TEXT NOT NULL,
  notes TEXT,
  target_line_id UUID,
  target_master_box_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ====================================================================
-- FASE 14: GRUPOS DE OPCIONES, EXTRAS Y POLÍTICAS RLS POS
-- ====================================================================

-- Habilitar RLS en grupos y opciones
ALTER TABLE public.product_option_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir acceso publico product_option_groups" ON public.product_option_groups;
CREATE POLICY "Permitir acceso publico product_option_groups"
    ON public.product_option_groups FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico product_options" ON public.product_options;
CREATE POLICY "Permitir acceso publico product_options"
    ON public.product_options FOR ALL USING (true) WITH CHECK (true);


-- ====================================================================
-- FASE 15: MIGRACIONES DE COMPATIBILIDAD IDEMPOTENTES (BASES PREEXISTENTES)
-- ====================================================================

ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS delivery_address TEXT;
ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS kitchen_status TEXT DEFAULT 'Pendiente';
ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS t_kitchen_start TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS t_kitchen_end TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS kitchen_user_id UUID;
ALTER TABLE IF EXISTS public.sale_orders ADD COLUMN IF NOT EXISTS kitchen_user_name TEXT;
ALTER TABLE IF EXISTS public.current_account_movements ADD COLUMN IF NOT EXISTS requester TEXT;
ALTER TABLE IF EXISTS public.current_account_movements ADD COLUMN IF NOT EXISTS picked_up_by TEXT;
ALTER TABLE IF EXISTS public.current_account_movements ADD COLUMN IF NOT EXISTS destination TEXT;
ALTER TABLE IF EXISTS public.clients ADD COLUMN IF NOT EXISTS destinations TEXT[] DEFAULT '{}'::text[];
ALTER TABLE IF EXISTS public.receipts ADD COLUMN IF NOT EXISTS applied_to_payroll BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS public.receipts ADD COLUMN IF NOT EXISTS billed_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.production_products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.sale_products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.product_options ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS commercial_name TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS rubro TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS subrubro TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS whatsapp TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS cuit TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE IF EXISTS public.providers ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;
ALTER TABLE IF EXISTS public.combo_section_items ALTER COLUMN default_quantity TYPE NUMERIC(12, 4);
ALTER TABLE IF EXISTS public.combo_sections ALTER COLUMN min_quantity TYPE NUMERIC(12, 4);
ALTER TABLE IF EXISTS public.combo_sections ALTER COLUMN max_quantity TYPE NUMERIC(12, 4);
ALTER TABLE IF EXISTS public.sale_order_items ADD COLUMN IF NOT EXISTS selected_options JSONB;
ALTER TABLE IF EXISTS public.sale_order_items ADD COLUMN IF NOT EXISTS line_comment TEXT;
ALTER TABLE IF EXISTS public.sale_order_items ADD COLUMN IF NOT EXISTS side_option TEXT;

CREATE INDEX IF NOT EXISTS idx_providers_name ON public.providers(name);
CREATE INDEX IF NOT EXISTS idx_providers_active ON public.providers(active);
CREATE INDEX IF NOT EXISTS idx_providers_rubro ON public.providers(rubro);

ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir acceso publico providers" ON public.providers;
CREATE POLICY "Permitir acceso publico providers"
    ON public.providers FOR ALL USING (true) WITH CHECK (true);


-- ====================================================================
-- FASE 16: TRIGGERS DE ACTUALIZACIÓN EN CASCADA (RECETAS, COSTOS Y COMBOS)
-- ====================================================================

-- 1. Propagación de cambios en INSUMOS (items) a recetas y combos
CREATE OR REPLACE FUNCTION public.fn_sync_item_changes_to_recipes()
RETURNS TRIGGER AS $$
BEGIN
    -- Solo actuar si cambió el nombre, el costo o la unidad del insumo
    IF (OLD.name IS DISTINCT FROM NEW.name) OR (OLD.current_price IS DISTINCT FROM NEW.current_price) OR (OLD.storage_unit IS DISTINCT FROM NEW.storage_unit) THEN

        -- A. Actualizar líneas de receta de Producciones (Semielaborados)
        UPDATE public.production_product_recipes
        SET 
            item_name = NEW.name,
            unit = NEW.storage_unit,
            unit_cost = NEW.current_price,
            subtotal = ROUND((quantity * NEW.current_price)::numeric, 2)
        WHERE item_id = NEW.id;

        -- Recalcular costo total de las producciones afectadas
        UPDATE public.production_products p
        SET 
            cost_price = COALESCE((
                SELECT SUM(subtotal) 
                FROM public.production_product_recipes 
                WHERE production_product_id = p.id
            ), 0),
            unit_cost = COALESCE((
                SELECT SUM(subtotal) 
                FROM public.production_product_recipes 
                WHERE production_product_id = p.id
            ), 0)
        WHERE id IN (
            SELECT DISTINCT production_product_id 
            FROM public.production_product_recipes 
            WHERE item_id = NEW.id
        );

        -- B. Actualizar líneas de receta de Productos de Venta (Carta)
        UPDATE public.sale_product_recipes
        SET 
            component_name = NEW.name,
            unit = NEW.storage_unit,
            unit_cost = NEW.current_price,
            subtotal = ROUND((quantity * NEW.current_price)::numeric, 2)
        WHERE component_type = 'INSUMO' AND component_id::text = NEW.id::text;

        -- C. Actualizar productos de venta tipo Reventa vinculados directamente
        UPDATE public.sale_products
        SET 
            cost_price = NEW.current_price,
            profit_margin = CASE 
                WHEN selling_price > 0 THEN ROUND((((selling_price - NEW.current_price) / selling_price) * 100)::numeric, 2)
                ELSE 0 
            END
        WHERE linked_item_id = NEW.id;

        -- Recalcular costo total y margen de productos de fabricación afectados
        UPDATE public.sale_products sp
        SET 
            cost_price = COALESCE((
                SELECT SUM(subtotal) 
                FROM public.sale_product_recipes 
                WHERE sale_product_id = sp.id
            ), 0),
            profit_margin = CASE 
                WHEN sp.selling_price > 0 THEN ROUND((((sp.selling_price - COALESCE((SELECT SUM(subtotal) FROM public.sale_product_recipes WHERE sale_product_id = sp.id), 0)) / sp.selling_price) * 100)::numeric, 2)
                ELSE 0 
            END
        WHERE id IN (
            SELECT DISTINCT sale_product_id 
            FROM public.sale_product_recipes 
            WHERE component_type = 'INSUMO' AND component_id::text = NEW.id::text
        );

        -- D. Actualizar componentes de Combos
        UPDATE public.combo_section_items
        SET 
            component_name = NEW.name,
            unit = NEW.storage_unit,
            unit_cost = NEW.current_price
        WHERE component_type = 'INSUMO' AND component_id::text = NEW.id::text;

    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger sobre items
DROP TRIGGER IF EXISTS trg_sync_item_changes ON public.items;
CREATE TRIGGER trg_sync_item_changes
AFTER UPDATE ON public.items
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_item_changes_to_recipes();


-- 2. Propagación de cambios en PRODUCCIONES (production_products) a recetas de venta y combos
CREATE OR REPLACE FUNCTION public.fn_sync_production_changes_to_recipes()
RETURNS TRIGGER AS $$
BEGIN
    -- Solo actuar si cambió el nombre, costo o unidad de la producción
    IF (OLD.name IS DISTINCT FROM NEW.name) OR (OLD.cost_price IS DISTINCT FROM NEW.cost_price) OR (OLD.unit IS DISTINCT FROM NEW.unit) THEN

        -- A. Actualizar recetas de Productos de Venta donde interviene esta producción
        UPDATE public.sale_product_recipes
        SET 
            component_name = NEW.name,
            unit = NEW.unit,
            unit_cost = NEW.cost_price,
            subtotal = ROUND((quantity * NEW.cost_price)::numeric, 2)
        WHERE component_type = 'PRODUCCION' AND component_id::text = NEW.id::text;

        -- Recalcular costo total y margen de ganancia de los productos de venta afectados
        UPDATE public.sale_products sp
        SET 
            cost_price = COALESCE((
                SELECT SUM(subtotal) 
                FROM public.sale_product_recipes 
                WHERE sale_product_id = sp.id
            ), 0),
            profit_margin = CASE 
                WHEN sp.selling_price > 0 THEN ROUND((((sp.selling_price - COALESCE((SELECT SUM(subtotal) FROM public.sale_product_recipes WHERE sale_product_id = sp.id), 0)) / sp.selling_price) * 100)::numeric, 2)
                ELSE 0 
            END
        WHERE id IN (
            SELECT DISTINCT sale_product_id 
            FROM public.sale_product_recipes 
            WHERE component_type = 'PRODUCCION' AND component_id::text = NEW.id::text
        );

        -- B. Actualizar componentes de Combos
        UPDATE public.combo_section_items
        SET 
            component_name = NEW.name,
            unit = NEW.unit,
            unit_cost = NEW.cost_price
        WHERE component_type = 'PRODUCCION' AND component_id::text = NEW.id::text;

    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger sobre production_products
DROP TRIGGER IF EXISTS trg_sync_production_changes ON public.production_products;
CREATE TRIGGER trg_sync_production_changes
AFTER UPDATE ON public.production_products
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_production_changes_to_recipes();


-- ====================================================================
-- FASE 17: MONITOR DE COCINA (KDS - KITCHEN DISPLAY SYSTEM)
-- ====================================================================

-- 17.1 Lotes de Preparación en Cocina (soporta envíos iniciales y agregados)
CREATE TABLE IF NOT EXISTS public.kitchen_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES public.sale_orders(id) ON DELETE CASCADE,
    order_number INTEGER NOT NULL,
    batch_number INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'Pendiente', -- 'Pendiente' | 'En preparación' | 'Listo'
    sale_type_name TEXT NOT NULL DEFAULT 'Salón',
    table_name TEXT,
    client_name TEXT DEFAULT 'Consumidor Final',
    general_notes TEXT,
    delivery_address TEXT,
    wait_minutes INTEGER,
    prep_minutes INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    started_by_user_id UUID,
    started_by_user_name TEXT,
    finished_at TIMESTAMPTZ,
    finished_by_user_id UUID,
    finished_by_user_name TEXT
);

-- 17.2 Ítems de Fabricación por Lote de Cocina
CREATE TABLE IF NOT EXISTS public.kitchen_batch_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES public.kitchen_batches(id) ON DELETE CASCADE,
    sale_order_item_id TEXT,
    product_id TEXT,
    product_name TEXT NOT NULL,
    category TEXT DEFAULT 'Cocina',
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1,
    selected_options JSONB DEFAULT '[]'::jsonb,
    line_comment TEXT,
    item_status TEXT NOT NULL DEFAULT 'Activo', -- 'Activo' | 'Cancelado'
    alert_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kitchen_batches_status ON public.kitchen_batches(status);
CREATE INDEX IF NOT EXISTS idx_kitchen_batches_order ON public.kitchen_batches(order_id);
CREATE INDEX IF NOT EXISTS idx_kitchen_batches_created_at ON public.kitchen_batches(created_at);
CREATE INDEX IF NOT EXISTS idx_kitchen_batch_items_batch ON public.kitchen_batch_items(batch_id);

ALTER TABLE public.kitchen_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_batch_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir acceso publico kitchen_batches" ON public.kitchen_batches;
CREATE POLICY "Permitir acceso publico kitchen_batches"
    ON public.kitchen_batches FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico kitchen_batch_items" ON public.kitchen_batch_items;
CREATE POLICY "Permitir acceso publico kitchen_batch_items"
    ON public.kitchen_batch_items FOR ALL USING (true) WITH CHECK (true);

-- Comentarios descriptivos para Cuenta Corriente
COMMENT ON COLUMN public.current_account_movements.requester IS 'Persona que solicita el pedido/consumo imputado a Cuenta Corriente';
COMMENT ON COLUMN public.current_account_movements.picked_up_by IS 'Persona que retira o recibe el pedido/consumo imputado a Cuenta Corriente';
COMMENT ON COLUMN public.current_account_movements.destination IS 'Destino seleccionado al cerrar el pedido/consumo imputado a Cuenta Corriente';
COMMENT ON COLUMN public.clients.destinations IS 'Lista de destinos habilitados para clientes con Cuenta Corriente';




