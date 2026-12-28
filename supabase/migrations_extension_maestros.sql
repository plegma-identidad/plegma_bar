-- ============================================================================
-- PLEGMA — Migración Extensión de Maestros Multi-Concesión
-- Permite gestionar desde el Tablero Gestor de Maestros qué registros del
-- universo maestro (Insumos, Proveedores, Producciones, Carta y Combos) están
-- extendidos/habilitados en Casa Central y en cada Concesión.
-- Script 100% idempotente (puede re-ejecutarse sin errores ni pérdida de datos).
-- ============================================================================

-- 1. CARTA & COMBOS: agregar bandera explícita is_extended en center_product_overrides
--    (diferenciada de is_available, que controla si está Activo o Pausado en POS)
ALTER TABLE public.center_product_overrides
  ADD COLUMN IF NOT EXISTS is_extended BOOLEAN NOT NULL DEFAULT true;

-- Backfill inicial: mantener extendidos todos los productos de venta y combos
-- existentes en los centros actuales sin sobrescribir overrides ya configurados
INSERT INTO public.center_product_overrides (
  center_id,
  item_type,
  product_id,
  is_extended,
  is_available,
  price_override,
  updated_at
)
SELECT
  c.id,
  'sale_product',
  sp.id,
  true,
  COALESCE(sp.active, true),
  COALESCE(sp.selling_price, 0),
  now()
FROM public.centers c
CROSS JOIN public.sale_products sp
ON CONFLICT (center_id, item_type, product_id) DO NOTHING;

INSERT INTO public.center_product_overrides (
  center_id,
  item_type,
  product_id,
  is_extended,
  is_available,
  price_override,
  updated_at
)
SELECT
  c.id,
  'combo',
  cb.id,
  true,
  COALESCE(cb.active, true),
  COALESCE(cb.selling_price, 0),
  now()
FROM public.centers c
CROSS JOIN public.combos cb
ON CONFLICT (center_id, item_type, product_id) DO NOTHING;

-- 2. INSUMOS: agregar is_extended y ubicación local en center_item_stocks
ALTER TABLE public.center_item_stocks
  ADD COLUMN IF NOT EXISTS is_extended BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS location TEXT;

-- Backfill inicial de insumos por centro (conservando current_stock solo en centro principal
-- para no duplicar stock físico entre sucursales)
INSERT INTO public.center_item_stocks (
  center_id,
  item_id,
  current_stock,
  min_stock,
  max_stock,
  location,
  is_extended,
  updated_at
)
SELECT
  c.id,
  i.id,
  CASE WHEN COALESCE(c.is_default, false) THEN COALESCE(i.current_stock, 0) ELSE 0 END,
  COALESCE(i.min_stock, 0),
  COALESCE(i.max_stock, 0),
  NULLIF(TRIM(COALESCE(i.location, '')), ''),
  true,
  now()
FROM public.centers c
CROSS JOIN public.items i
ON CONFLICT (center_id, item_id) DO NOTHING;

-- 3. PROVEEDORES POR CENTRO (public.center_providers)
CREATE TABLE IF NOT EXISTS public.center_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  is_extended BOOLEAN NOT NULL DEFAULT true,
  order_days TEXT[],
  delivery_days TEXT[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_center_provider UNIQUE (center_id, provider_id)
);

CREATE INDEX IF NOT EXISTS idx_center_providers_center
  ON public.center_providers(center_id);
CREATE INDEX IF NOT EXISTS idx_center_providers_provider
  ON public.center_providers(provider_id);

ALTER TABLE public.center_providers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir acceso publico center_providers" ON public.center_providers;
CREATE POLICY "Permitir acceso publico center_providers"
  ON public.center_providers FOR ALL USING (true) WITH CHECK (true);

-- Backfill inicial de proveedores existentes
INSERT INTO public.center_providers (center_id, provider_id, is_extended, updated_at)
SELECT c.id, p.id, true, now()
FROM public.centers c
CROSS JOIN public.providers p
ON CONFLICT (center_id, provider_id) DO NOTHING;

-- 4. PRODUCCIONES / SEMIELABORADOS POR CENTRO (public.center_productions)
CREATE TABLE IF NOT EXISTS public.center_productions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  production_id UUID NOT NULL REFERENCES public.production_products(id) ON DELETE CASCADE,
  is_extended BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_center_production UNIQUE (center_id, production_id)
);

CREATE INDEX IF NOT EXISTS idx_center_productions_center
  ON public.center_productions(center_id);
CREATE INDEX IF NOT EXISTS idx_center_productions_production
  ON public.center_productions(production_id);

ALTER TABLE public.center_productions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir acceso publico center_productions" ON public.center_productions;
CREATE POLICY "Permitir acceso publico center_productions"
  ON public.center_productions FOR ALL USING (true) WITH CHECK (true);

-- Backfill inicial de producciones existentes
INSERT INTO public.center_productions (center_id, production_id, is_extended, updated_at)
SELECT c.id, pr.id, true, now()
FROM public.centers c
CROSS JOIN public.production_products pr
ON CONFLICT (center_id, production_id) DO NOTHING;
