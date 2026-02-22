-- AlterEnum
ALTER TYPE "OtpType" ADD VALUE 'EMAIL_VERIFICATION';

-- AlterTable
ALTER TABLE "otps" ALTER COLUMN "userId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "emailVerified" BOOLEAN NOT NULL DEFAULT true;
