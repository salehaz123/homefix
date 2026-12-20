-- AlterTable
ALTER TABLE "Appliance" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "NightCheck" ADD COLUMN     "required" TEXT[] DEFAULT ARRAY[]::TEXT[];
