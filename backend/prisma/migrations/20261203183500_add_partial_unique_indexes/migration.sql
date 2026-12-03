-- ============================================================
-- ANNMITRA: PARTIAL UNIQUE INDEXES
-- Enforce at most one primary image per listing and one default
-- address per user, validating existing rows before indexing.
-- ============================================================

DO $$
DECLARE
  conflicting_listing_ids TEXT;
  conflicting_user_ids TEXT;
BEGIN
  SELECT string_agg("listing_id"::TEXT, ', ' ORDER BY "listing_id")
  INTO conflicting_listing_ids
  FROM (
    SELECT "listing_id"
    FROM "listing_images"
    WHERE "is_primary" = true
    GROUP BY "listing_id"
    HAVING COUNT(*) > 1
  ) AS dup_primary;

  IF conflicting_listing_ids IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot create partial unique index on listing_images: multiple primary images exist for listing_id(s): %', conflicting_listing_ids;
  END IF;

  SELECT string_agg("user_id"::TEXT, ', ' ORDER BY "user_id")
  INTO conflicting_user_ids
  FROM (
    SELECT "user_id"
    FROM "addresses"
    WHERE "is_default" = true
    GROUP BY "user_id"
    HAVING COUNT(*) > 1
  ) AS dup_default;

  IF conflicting_user_ids IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot create partial unique index on addresses: multiple default addresses exist for user_id(s): %', conflicting_user_ids;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS "listing_images_one_primary_per_listing_key"
  ON "listing_images"("listing_id")
  WHERE "is_primary" = true;

CREATE UNIQUE INDEX IF NOT EXISTS "addresses_one_default_per_user_key"
  ON "addresses"("user_id")
  WHERE "is_default" = true;
