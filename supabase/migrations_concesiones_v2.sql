-- ============================================================================
-- PLEGMA — Migración Concesiones v2
-- Incluye:
--   1) Tipo de concesión y datos fiscales propios (con herencia desde Casa Central)
--   2) Disponibilidad y precios diferenciales por concesión (Carta y Combos)
--   3) Traslados de materias primas entre concesiones (2 pasos: En tránsito -> Recibido)
-- Script 100% idempotente (puede re-ejecutarse sin errores)
-- ============================================================================

-- 1. TIPO DE CONCESIÓN Y DATOS FISCALES EN public.centers
ALTER TABLE public.centers
  ADD COLUMN IF NOT EXISTS concession_type TEXT NOT NULL DEFAULT 'Propia',
  ADD COLUMN IF NOT EXISTS royalty_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS inherits_fiscal_from_org BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS fiscal_legal_name TEXT,
  ADD COLUMN IF NOT EXISTS fiscal_trade_name TEXT,
  ADD COLUMN IF NOT EXISTS fiscal_cuit TEXT,
  ADD COLUMN IF NOT EXISTS fiscal_tax_condition TEXT DEFAULT 'Responsable Inscripto',
  ADD COLUMN IF NOT EXISTS fiscal_pos_number TEXT,
  ADD COLUMN IF NOT EXISTS fiscal_address TEXT;

-- Copiar datos fiscales iniciales desde Casa Central (organizations) para concesiones sin punto de venta
UPDATE public.centers c
SET
  fiscal_legal_name = COALESCE(NULLIF(c.fiscal_legal_name, ''), o.legal_name),
  fiscal_trade_name = COALESCE(NULLIF(c.fiscal_trade_name, ''), o.trade_name, o.legal_name),
  fiscal_cuit = COALESCE(NULLIF(c.fiscal_cuit, ''), o.cuit),
  fiscal_address = COALESCE(NULLIF(c.fiscal_address, ''), c.address, o.address)
FROM public.organizations o
WHERE c.organization_id = o.id
  AND (c.fiscal_pos_number IS NULL OR TRIM(c.fiscal_pos_number) = '');

-- 2. DISPONIBILIDAD Y PRECIO POR CONCESIÓN (Productos de Venta y Combos)
CREATE TABLE IF NOT EXISTS public.center_product_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL DEFAULT 'sale_product', -- 'sale_product' | 'combo'
  product_id UUID NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT true,
  price_override NUMERIC(12, 2),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_center_product_override UNIQUE (center_id, item_type, product_id)
);

CREATE INDEX IF NOT EXISTS idx_center_product_overrides_center
  ON public.center_product_overrides(center_id);
CREATE INDEX IF NOT EXISTS idx_center_product_overrides_product
  ON public.center_product_overrides(item_type, product_id);

ALTER TABLE public.center_product_overrides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir acceso publico center_product_overrides" ON public.center_product_overrides;
CREATE POLICY "Permitir acceso publico center_product_overrides"
  ON public.center_product_overrides FOR ALL USING (true) WITH CHECK (true);

-- 3. TRASLADOS DE MATERIAS PRIMAS ENTRE CONCESIONES (2 pasos: En tránsito -> Recibido / Anulado)
CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_number SERIAL,
  from_center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE RESTRICT,
  to_center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'En tránsito', -- 'En tránsito' | 'Recibido' | 'Anulado'
  notes TEXT,
  estimated_total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sent_by_user_id TEXT,
  sent_by_user_name TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by_user_id TEXT,
  received_by_user_name TEXT,
  received_at TIMESTAMPTZ,
  cancelled_by_user_name TEXT,
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_transfer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES public.stock_transfers(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
  item_code TEXT,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'un',
  quantity_sent NUMERIC(12, 3) NOT NULL DEFAULT 0,
  quantity_received NUMERIC(12, 3),
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  subtotal_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_transfers_from_center ON public.stock_transfers(from_center_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_to_center ON public.stock_transfers(to_center_id);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_status ON public.stock_transfers(status);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_created_at ON public.stock_transfers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_transfer_items_transfer ON public.stock_transfer_items(transfer_id);

ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir acceso publico stock_transfers" ON public.stock_transfers;
CREATE POLICY "Permitir acceso publico stock_transfers"
  ON public.stock_transfers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir acceso publico stock_transfer_items" ON public.stock_transfer_items;
CREATE POLICY "Permitir acceso publico stock_transfer_items"
  ON public.stock_transfer_items FOR ALL USING (true) WITH CHECK (true);

-- 4. MARCACIONES ENTRE CONCESIONES (Entrada en una concesión, Salida en otra)
ALTER TABLE public.clock_records
  ADD COLUMN IF NOT EXISTS check_in_center_id UUID REFERENCES public.centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS check_in_center_name TEXT,
  ADD COLUMN IF NOT EXISTS check_out_center_id UUID REFERENCES public.centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS check_out_center_name TEXT;
