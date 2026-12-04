-- Phase 4A: order fulfillment and pickup preparation.
-- This migration is forward-only and preserves existing rows and constraints.

-- CreateEnum
CREATE TYPE "fulfillment_method" AS ENUM ('Delivery', 'Pickup');

-- AlterTable
ALTER TABLE "farmer_profiles" ADD COLUMN     "pickup_address_line_1" VARCHAR(255),
ADD COLUMN     "pickup_address_line_2" VARCHAR(255),
ADD COLUMN     "pickup_city" VARCHAR(100),
ADD COLUMN     "pickup_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pickup_location_name" VARCHAR(150),
ADD COLUMN     "pickup_postal_code" VARCHAR(12),
ADD COLUMN     "pickup_state" VARCHAR(100);

-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "delivery_recipient_name" DROP NOT NULL,
ALTER COLUMN "delivery_phone" DROP NOT NULL,
ALTER COLUMN "delivery_line_1" DROP NOT NULL,
ALTER COLUMN "delivery_city" DROP NOT NULL,
ALTER COLUMN "delivery_state" DROP NOT NULL,
ALTER COLUMN "delivery_postal_code" DROP NOT NULL;

-- AlterTable
ALTER TABLE "farmer_orders" ADD COLUMN     "fulfillment_method" "fulfillment_method" NOT NULL DEFAULT 'Delivery',
ADD COLUMN     "pickup_address_line_1_snapshot" VARCHAR(255),
ADD COLUMN     "pickup_address_line_2_snapshot" VARCHAR(255),
ADD COLUMN     "pickup_city_snapshot" VARCHAR(100),
ADD COLUMN     "pickup_location_name_snapshot" VARCHAR(150),
ADD COLUMN     "pickup_postal_code_snapshot" VARCHAR(12),
ADD COLUMN     "pickup_state_snapshot" VARCHAR(100);
