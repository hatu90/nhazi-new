ALTER TABLE "properties"
  ADD COLUMN "latitude" DOUBLE PRECISION,
  ADD COLUMN "longitude" DOUBLE PRECISION,
  ADD CONSTRAINT "properties_location_pair" CHECK (("latitude" IS NULL) = ("longitude" IS NULL));

CREATE INDEX "properties_latitude_longitude_idx" ON "properties" ("latitude", "longitude");
