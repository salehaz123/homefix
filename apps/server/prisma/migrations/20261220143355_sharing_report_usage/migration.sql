-- AlterEnum
ALTER TYPE "HomeRole" ADD VALUE 'VIEWER';

-- AlterTable
ALTER TABLE "MaintenanceLog" ADD COLUMN     "loggedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "MaintenanceTask" ADD COLUMN     "assigneeId" TEXT;

-- AlterTable
ALTER TABLE "Repair" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "reportedById" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activeHomeId" TEXT;

-- CreateTable
CREATE TABLE "HomeInvite" (
    "code" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "role" "HomeRole" NOT NULL DEFAULT 'MEMBER',
    "createdById" TEXT,
    "usedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "HomeInvite_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE INDEX "HomeInvite_homeId_idx" ON "HomeInvite"("homeId");

-- AddForeignKey
ALTER TABLE "HomeInvite" ADD CONSTRAINT "HomeInvite_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeInvite" ADD CONSTRAINT "HomeInvite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeInvite" ADD CONSTRAINT "HomeInvite_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceTask" ADD CONSTRAINT "MaintenanceTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repair" ADD CONSTRAINT "Repair_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
