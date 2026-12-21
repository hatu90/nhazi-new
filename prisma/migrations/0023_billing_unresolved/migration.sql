-- A period that ended and was closed by the daily job but is not invoiced yet (meter readings may be missing).
ALTER TYPE "billing_period_status" ADD VALUE 'unresolved';
