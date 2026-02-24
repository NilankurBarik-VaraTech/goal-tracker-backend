import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../common/services/email.service';
import { OtpType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

@Injectable()
export class OtpService {
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly COOLDOWN_SECONDS = 30;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  async generateAndSendOtp(
    email: string,
    type: OtpType,
    userId?: string,
  ): Promise<{ message: string }> {
    // Check for recent OTP request (cooldown)
    await this.checkCooldown(email, type, userId);

    // Generate OTP
    const otp = this.generateOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      // Delete any existing OTPs for this email/user and type
      const deleteWhere: any = { type };
      
      if (userId) {
        deleteWhere.userId = userId;
      } else {
        deleteWhere.email = email;
      }

      await tx.otp.deleteMany({ where: deleteWhere });

      // Create new OTP
      await tx.otp.create({
        data: {
          email,
          otpHash,
          type,
          expiresAt,
          ...(userId && { userId }),
        },
      });
    });

    // Send OTP via email
    const emailType = this.getEmailType(type);
    await this.emailService.sendOtpEmail(email, otp, emailType);

    return {
      message: 'OTP has been sent to your email address',
    };
  }

  async verifyOtp(
    email: string,
    otp: string,
    type: OtpType,
    userId?: string,
  ): Promise<{ id: string; email: string }> {
    const whereClause: any = {
      email,
      type,
    };

    if (userId) {
      whereClause.userId = userId;
    }

    const otpRecord = await this.prisma.otp.findFirst({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw new BadRequestException('No OTP found. Please request a new one');
    }

    if (new Date() > otpRecord.expiresAt) {
      throw new BadRequestException('OTP has expired. Please request a new one');
    }

    const isValid = await bcrypt.compare(otp, otpRecord.otpHash);
    if (!isValid) {
      throw new BadRequestException('Invalid OTP');
    }

    return { id: otpRecord.id, email: otpRecord.email };
  }

  async deleteOtp(otpId: string): Promise<void> {
    await this.prisma.otp.delete({
      where: { id: otpId },
    });
  }

  private async checkCooldown(
    email: string,
    type: OtpType,
    userId?: string,
  ): Promise<void> {
    const whereClause: any = { type };
    
    if (userId) {
      whereClause.userId = userId;
    } else {
      whereClause.email = email;
    }

    const recentOtp = await this.prisma.otp.findFirst({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    if (recentOtp) {
      const cooldownTime = new Date(Date.now() - this.COOLDOWN_SECONDS * 1000);
      if (recentOtp.createdAt > cooldownTime) {
        const secondsRemaining = Math.ceil(
          (recentOtp.createdAt.getTime() + this.COOLDOWN_SECONDS * 1000 - Date.now()) / 1000,
        );
        throw new BadRequestException(
          `Please wait ${secondsRemaining} seconds before requesting a new OTP`,
        );
      }
    }
  }

  private generateOtp(): string {
    return crypto.randomInt(100000, 999999).toString();
  }

  private getEmailType(otpType: OtpType): 'email-verification' | 'forgot-password' | 'change-password' | 'change-email' {
    const typeMap: Record<OtpType, 'email-verification' | 'forgot-password' | 'change-password' | 'change-email'> = {
      [OtpType.EMAIL_VERIFICATION]: 'email-verification',
      [OtpType.FORGOT_PASSWORD]: 'forgot-password',
      [OtpType.CHANGE_PASSWORD]: 'change-password',
      [OtpType.CHANGE_EMAIL]: 'change-email',
    };
    return typeMap[otpType];
  }
}
