-- ============================================================================
-- FOODLOOP — Additive Migration 006: Optional Exact Coordinates for ETA
-- Leaves migrations 001–005 untouched and preserves all existing data.
-- Adds nullable lat/lng columns to donations and food_requests so confirmed
-- map-pin coordinates flow into volunteer_tasks for accurate OSRM routing.
-- ============================================================================

ALTER TABLE public.donations
  ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION;

ALTER TABLE public.food_requests
  ADD COLUMN IF NOT EXISTS delivery_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS delivery_lng DOUBLE PRECISION;

-- Note: volunteer_tasks.pickup_lat, pickup_lng, delivery_lat, delivery_lng
-- already exist from 001_initial_schema.sql.
