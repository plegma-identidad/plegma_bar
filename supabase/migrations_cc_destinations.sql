-- ====================================================================
-- MIGRACIÓN: DESTINOS PARA CLIENTES Y MOVIMIENTOS DE CUENTA CORRIENTE
-- Ejecutar este script en el SQL Editor de Supabase
-- ====================================================================

ALTER TABLE IF EXISTS public.clients
  ADD COLUMN IF NOT EXISTS destinations TEXT[] DEFAULT '{}'::text[];

ALTER TABLE IF EXISTS public.current_account_movements
  ADD COLUMN IF NOT EXISTS destination TEXT;

COMMENT ON COLUMN public.clients.destinations IS
  'Lista de destinos configurados para clientes con Cuenta Corriente (ej. Polo Industrial, Puesto 3, Pétreos)';

COMMENT ON COLUMN public.current_account_movements.destination IS
  'Destino seleccionado al cerrar el pedido/consumo en Cuenta Corriente';
