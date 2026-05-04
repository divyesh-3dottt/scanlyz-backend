-- AlterTable
ALTER TABLE "findings" ADD COLUMN     "plain_explanation" TEXT,
ADD COLUMN     "why_it_matters" TEXT;

-- AlterTable
ALTER TABLE "scans" ADD COLUMN     "is_restricted" BOOLEAN DEFAULT false,
ADD COLUMN     "pdf_url" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "current_plan" VARCHAR(50),
ADD COLUMN     "plan_activated_at" TIMESTAMP(6),
ADD COLUMN     "refresh_token" TEXT,
ADD COLUMN     "total_credits" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "used_credits" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "scan_id" UUID,
    "order_id" TEXT NOT NULL,
    "payment_id" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" VARCHAR(10) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "plan_type" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_order_id_key" ON "payments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_payment_id_key" ON "payments"("payment_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
