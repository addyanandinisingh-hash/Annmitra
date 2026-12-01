-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "role_name" AS ENUM ('FARMER', 'BUYER', 'ADMIN');

-- CreateEnum
CREATE TYPE "buyer_type" AS ENUM ('HOUSEHOLD', 'RETAIL_STORE', 'BULK_COOPERATIVE');

-- CreateEnum
CREATE TYPE "oauth_provider" AS ENUM ('GOOGLE');

-- CreateEnum
CREATE TYPE "crop_unit" AS ENUM ('kg', 'quintal', 'crate', 'dozen', 'piece');

-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('Pending', 'Accepted', 'Dispatched', 'Delivered', 'Rejected', 'Cancelled');

-- CreateEnum
CREATE TYPE "complaint_status" AS ENUM ('Open', 'InReview', 'Resolved', 'Closed');

-- CreateTable
CREATE TABLE "users" (
    "user_id" SERIAL NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "password_hash" VARCHAR(255),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "roles" (
    "role_id" SMALLSERIAL NOT NULL,
    "role_name" "role_name" NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" INTEGER NOT NULL,
    "role_id" SMALLINT NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "farmer_profiles" (
    "user_id" INTEGER NOT NULL,
    "farm_name" VARCHAR(150) NOT NULL,
    "farm_location" VARCHAR(150) NOT NULL,
    "mandi_region" VARCHAR(120) NOT NULL,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMPTZ(6),

    CONSTRAINT "farmer_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "buyer_profiles" (
    "user_id" INTEGER NOT NULL,
    "buyer_type" "buyer_type" NOT NULL,
    "business_name" VARCHAR(150),
    "preferred_location" VARCHAR(150) NOT NULL,

    CONSTRAINT "buyer_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "oauth_accounts" (
    "oauth_account_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "provider" "oauth_provider" NOT NULL,
    "provider_account_id" VARCHAR(255) NOT NULL,
    "provider_email" VARCHAR(255),

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("oauth_account_id")
);

-- CreateTable
CREATE TABLE "addresses" (
    "address_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "label" VARCHAR(60) NOT NULL,
    "recipient_name" VARCHAR(150) NOT NULL,
    "recipient_phone" VARCHAR(20) NOT NULL,
    "address_line_1" VARCHAR(255) NOT NULL,
    "address_line_2" VARCHAR(255),
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(12) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("address_id")
);

-- CreateTable
CREATE TABLE "crop_categories" (
    "category_id" SMALLSERIAL NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "icon" VARCHAR(16) NOT NULL,

    CONSTRAINT "crop_categories_pkey" PRIMARY KEY ("category_id")
);

-- CreateTable
CREATE TABLE "crop_listings" (
    "listing_id" SERIAL NOT NULL,
    "farmer_id" INTEGER NOT NULL,
    "category_id" SMALLINT NOT NULL,
    "crop_name" VARCHAR(150) NOT NULL,
    "hindi_name" VARCHAR(150),
    "description" TEXT NOT NULL,
    "price_per_unit" DECIMAL(10,2) NOT NULL,
    "unit" "crop_unit" NOT NULL,
    "min_order_qty" INTEGER NOT NULL,
    "available_qty" INTEGER NOT NULL,
    "harvest_date" DATE NOT NULL,
    "badge" VARCHAR(60),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crop_listings_pkey" PRIMARY KEY ("listing_id")
);

-- CreateTable
CREATE TABLE "listing_images" (
    "image_id" SERIAL NOT NULL,
    "listing_id" INTEGER NOT NULL,
    "image_url" VARCHAR(500) NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "display_order" SMALLINT NOT NULL,

    CONSTRAINT "listing_images_pkey" PRIMARY KEY ("image_id")
);

-- CreateTable
CREATE TABLE "orders" (
    "order_id" SERIAL NOT NULL,
    "order_number" VARCHAR(40) NOT NULL,
    "buyer_id" INTEGER NOT NULL,
    "delivery_recipient_name" VARCHAR(150) NOT NULL,
    "delivery_phone" VARCHAR(20) NOT NULL,
    "delivery_line_1" VARCHAR(255) NOT NULL,
    "delivery_line_2" VARCHAR(255),
    "delivery_city" VARCHAR(100) NOT NULL,
    "delivery_state" VARCHAR(100) NOT NULL,
    "delivery_postal_code" VARCHAR(12) NOT NULL,
    "placed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("order_id")
);

-- CreateTable
CREATE TABLE "farmer_orders" (
    "farmer_order_id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "farmer_id" INTEGER NOT NULL,
    "sub_order_code" VARCHAR(50) NOT NULL,
    "current_status" "order_status" NOT NULL DEFAULT 'Pending',
    "estimated_delivery" DATE,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farmer_orders_pkey" PRIMARY KEY ("farmer_order_id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "order_item_id" SERIAL NOT NULL,
    "farmer_order_id" INTEGER NOT NULL,
    "listing_id" INTEGER NOT NULL,
    "crop_name_snapshot" VARCHAR(150) NOT NULL,
    "unit_snapshot" "crop_unit" NOT NULL,
    "unit_price_snapshot" DECIMAL(10,2) NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("order_item_id")
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "status_history_id" SERIAL NOT NULL,
    "farmer_order_id" INTEGER NOT NULL,
    "status" "order_status" NOT NULL,
    "changed_by_user_id" INTEGER NOT NULL,
    "note" VARCHAR(255),
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("status_history_id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "review_id" SERIAL NOT NULL,
    "order_item_id" INTEGER NOT NULL,
    "rating" SMALLINT NOT NULL,
    "comment" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("review_id")
);

-- CreateTable
CREATE TABLE "complaints" (
    "complaint_id" SERIAL NOT NULL,
    "filed_by_user_id" INTEGER NOT NULL,
    "farmer_order_id" INTEGER,
    "assigned_admin_id" INTEGER,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "complaint_status" NOT NULL DEFAULT 'Open',
    "resolution_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("complaint_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "roles_role_name_key" ON "roles"("role_name");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_accounts_provider_provider_account_id_key" ON "oauth_accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE INDEX "addresses_user_id_idx" ON "addresses"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "crop_categories_slug_key" ON "crop_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "crop_categories_name_key" ON "crop_categories"("name");

-- CreateIndex
CREATE INDEX "crop_listings_category_id_is_active_idx" ON "crop_listings"("category_id", "is_active");

-- CreateIndex
CREATE INDEX "crop_listings_farmer_id_idx" ON "crop_listings"("farmer_id");

-- CreateIndex
CREATE UNIQUE INDEX "listing_images_listing_id_display_order_key" ON "listing_images"("listing_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE INDEX "orders_buyer_id_placed_at_idx" ON "orders"("buyer_id", "placed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "farmer_orders_sub_order_code_key" ON "farmer_orders"("sub_order_code");

-- CreateIndex
CREATE INDEX "farmer_orders_farmer_id_current_status_idx" ON "farmer_orders"("farmer_id", "current_status");

-- CreateIndex
CREATE UNIQUE INDEX "farmer_orders_order_id_farmer_id_key" ON "farmer_orders"("order_id", "farmer_id");

-- CreateIndex
CREATE INDEX "order_items_listing_id_idx" ON "order_items"("listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_farmer_order_id_listing_id_key" ON "order_items"("farmer_order_id", "listing_id");

-- CreateIndex
CREATE INDEX "order_status_history_farmer_order_id_changed_at_idx" ON "order_status_history"("farmer_order_id", "changed_at");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_order_item_id_key" ON "reviews"("order_item_id");

-- CreateIndex
CREATE INDEX "complaints_filed_by_user_id_idx" ON "complaints"("filed_by_user_id");

-- CreateIndex
CREATE INDEX "complaints_assigned_admin_id_idx" ON "complaints"("assigned_admin_id");

-- CreateIndex
CREATE INDEX "complaints_farmer_order_id_idx" ON "complaints"("farmer_order_id");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmer_profiles" ADD CONSTRAINT "farmer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_profiles" ADD CONSTRAINT "buyer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_listings" ADD CONSTRAINT "crop_listings_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmer_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_listings" ADD CONSTRAINT "crop_listings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crop_categories"("category_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_images" ADD CONSTRAINT "listing_images_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "crop_listings"("listing_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "buyer_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmer_orders" ADD CONSTRAINT "farmer_orders_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("order_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmer_orders" ADD CONSTRAINT "farmer_orders_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmer_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_farmer_order_id_fkey" FOREIGN KEY ("farmer_order_id") REFERENCES "farmer_orders"("farmer_order_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "crop_listings"("listing_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_farmer_order_id_fkey" FOREIGN KEY ("farmer_order_id") REFERENCES "farmer_orders"("farmer_order_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("order_item_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_filed_by_user_id_fkey" FOREIGN KEY ("filed_by_user_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_farmer_order_id_fkey" FOREIGN KEY ("farmer_order_id") REFERENCES "farmer_orders"("farmer_order_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_assigned_admin_id_fkey" FOREIGN KEY ("assigned_admin_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ============================================================
-- ANNMITRA: DATA INTEGRITY CONSTRAINTS
-- ============================================================

ALTER TABLE "crop_listings"
  ADD CONSTRAINT "chk_crop_price_positive"
  CHECK ("price_per_unit" > 0),
  ADD CONSTRAINT "chk_crop_min_order_positive"
  CHECK ("min_order_qty" > 0),
  ADD CONSTRAINT "chk_crop_available_nonnegative"
  CHECK ("available_qty" >= 0);

ALTER TABLE "order_items"
  ADD CONSTRAINT "chk_order_item_price_positive"
  CHECK ("unit_price_snapshot" > 0),
  ADD CONSTRAINT "chk_order_item_quantity_positive"
  CHECK ("quantity" > 0);

ALTER TABLE "reviews"
  ADD CONSTRAINT "chk_review_rating_range"
  CHECK ("rating" BETWEEN 1 AND 5);

-- ============================================================
-- AUTOMATIC UPDATED_AT
-- ============================================================

CREATE OR REPLACE FUNCTION annmitra_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updated_at" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_crop_listings_updated_at"
BEFORE UPDATE ON "crop_listings"
FOR EACH ROW
EXECUTE FUNCTION annmitra_set_updated_at();

CREATE TRIGGER "trg_farmer_orders_updated_at"
BEFORE UPDATE ON "farmer_orders"
FOR EACH ROW
EXECUTE FUNCTION annmitra_set_updated_at();

-- ============================================================
-- FARMER OWNERSHIP VALIDATION FOR ORDER ITEMS
-- ============================================================

CREATE OR REPLACE FUNCTION annmitra_validate_order_item_farmer()
RETURNS TRIGGER AS $$
DECLARE
  order_farmer_id INTEGER;
  listing_farmer_id INTEGER;
BEGIN
  SELECT "farmer_id"
  INTO order_farmer_id
  FROM "farmer_orders"
  WHERE "farmer_order_id" = NEW."farmer_order_id";

  SELECT "farmer_id"
  INTO listing_farmer_id
  FROM "crop_listings"
  WHERE "listing_id" = NEW."listing_id";

  IF order_farmer_id IS NULL OR listing_farmer_id IS NULL
     OR order_farmer_id <> listing_farmer_id THEN
    RAISE EXCEPTION 'Order item listing must belong to the farmer of its farmer order';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_validate_order_item_farmer"
BEFORE INSERT OR UPDATE ON "order_items"
FOR EACH ROW
EXECUTE FUNCTION annmitra_validate_order_item_farmer();

-- ============================================================
-- PREVENT FARMER ID CHANGES ON EXISTING SUB-ORDERS
-- ============================================================

CREATE OR REPLACE FUNCTION annmitra_prevent_farmer_order_owner_change()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."farmer_id" <> OLD."farmer_id" THEN
    RAISE EXCEPTION 'Farmer ownership of an existing farmer order cannot be changed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_farmer_order_owner_immutable"
BEFORE UPDATE ON "farmer_orders"
FOR EACH ROW
EXECUTE FUNCTION annmitra_prevent_farmer_order_owner_change();

-- ============================================================
-- ORDER STATUS HISTORY: APPEND ONLY
-- ============================================================

CREATE OR REPLACE FUNCTION annmitra_prevent_history_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Order status history is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_order_history_no_update"
BEFORE UPDATE ON "order_status_history"
FOR EACH ROW
EXECUTE FUNCTION annmitra_prevent_history_mutation();

CREATE TRIGGER "trg_order_history_no_delete"
BEFORE DELETE ON "order_status_history"
FOR EACH ROW
EXECUTE FUNCTION annmitra_prevent_history_mutation();

CREATE OR REPLACE FUNCTION annmitra_prevent_history_truncate()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Order status history cannot be truncated';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_order_history_no_truncate"
BEFORE TRUNCATE ON "order_status_history"
FOR EACH STATEMENT
EXECUTE FUNCTION annmitra_prevent_history_truncate();

