-- Integrity rules Prisma's schema language cannot express.

-- Extensions live in their own schema (Supabase convention).
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- A unit can never have two live leases whose dates overlap. This holds even
-- when two staff members try to assign the same unit at the same moment.
ALTER TABLE "Lease"
  ADD CONSTRAINT lease_no_overlap_per_unit
  EXCLUDE USING gist (
    "unitId" WITH =,
    daterange("startDate", "endDate", '[]') WITH &&
  ) WHERE (status IN ('PENDING_APPROVAL', 'ACTIVE'));

ALTER TABLE "Lease" ADD CONSTRAINT lease_dates_valid CHECK ("endDate" > "startDate");
ALTER TABLE "Lease" ADD CONSTRAINT lease_amounts_valid CHECK ("rentAmount" > 0 AND "depositAmount" >= 0);

ALTER TABLE "Unit" ADD CONSTRAINT unit_rent_valid CHECK ("rentAmount" >= 0);

ALTER TABLE "RentSchedule" ADD CONSTRAINT schedule_amounts_valid
  CHECK ("amountDue" >= 0 AND "amountPaid" >= 0 AND "amountPaid" <= "amountDue");
ALTER TABLE "RentSchedule" ADD CONSTRAINT schedule_period_valid CHECK ("periodEnd" >= "periodStart");

ALTER TABLE "Payment" ADD CONSTRAINT payment_amount_positive CHECK ("amount" > 0);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT allocation_amount_positive CHECK ("amount" > 0);

ALTER TABLE "Expense" ADD CONSTRAINT expense_amount_positive CHECK ("amount" > 0);

ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT maintenance_costs_valid
  CHECK (("estimatedCost" IS NULL OR "estimatedCost" >= 0) AND ("actualCost" IS NULL OR "actualCost" >= 0));

-- Audit rows are append-only.
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog rows cannot be changed or deleted';
END;
$$ LANGUAGE plpgsql SET search_path = '';

CREATE TRIGGER audit_log_no_update
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

-- Supabase exposes the public schema through its REST API to the "anon" and
-- "authenticated" roles. Ituze talks to Postgres only from its own server, so
-- lock those roles out: RLS on with no policies, and privileges revoked.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
  END IF;
END $$;
