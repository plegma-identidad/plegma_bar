-- ============================================================================
-- PLEGMA — Migración Reemplazos Locales de Insumos en Recetas por Concesión
-- Permite que cada concesión sustituya o excluya un insumo dentro de una receta
-- específica (Producto de Carta o Producción) o en todas sus recetas locales,
-- sin alterar la receta maestra de Casa Central ni la de otras sucursales.
-- Script 100% idempotente (puede re-ejecutarse sin errores ni pérdida de datos).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.center_recipe_substitutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL DEFAULT 'all', -- 'all' | 'sale_product' | 'production'
  target_id UUID,                          -- NULL cuando target_type = 'all'
  original_item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  action TEXT NOT NULL DEFAULT 'replace',  -- 'replace' | 'exclude'
  replacement_item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
  replacement_quantity NUMERIC(12, 4),     -- NULL = conserva la cantidad de la receta original
  replacement_unit TEXT,                   -- NULL = usa unidad del insumo reemplazante o la original
  notes TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índice único por centro + alcance + insumo original (maneja target_id NULL)
CREATE UNIQUE INDEX IF NOT EXISTS uq_center_recipe_substitution
  ON public.center_recipe_substitutions (
    center_id,
    target_type,
    COALESCE(target_id, '00000000-0000-0000-0000-000000000000'::uuid),
    original_item_id
  );

CREATE INDEX IF NOT EXISTS idx_center_recipe_substitutions_center
  ON public.center_recipe_substitutions(center_id);

CREATE INDEX IF NOT EXISTS idx_center_recipe_substitutions_original
  ON public.center_recipe_substitutions(original_item_id);

ALTER TABLE public.center_recipe_substitutions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir acceso publico center_recipe_substitutions"
  ON public.center_recipe_substitutions;

CREATE POLICY "Permitir acceso publico center_recipe_substitutions"
  ON public.center_recipe_substitutions FOR ALL USING (true) WITH CHECK (true);
