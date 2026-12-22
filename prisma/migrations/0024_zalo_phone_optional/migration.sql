-- A mini-app account may have no phone number yet (phone_number = ''), added later with "Link account".
DROP INDEX "accounts_phone_number_live_key";
CREATE UNIQUE INDEX "accounts_phone_number_live_key" ON "accounts" ("phone_number") WHERE "deleted_at" IS NULL AND "phone_number" <> '';
