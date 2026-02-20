import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../common/services/email.service';
import { RegisterDto } from './dto/register.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { User, OtpType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

type SafeUser = Omit<User, 'password'>;

@Injectable()
export class AuthService {
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly OTP_LENGTH = 6;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
  ) { }

  // ─── Registration ──────────────────────────────────────────────────────────

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const user = await this.prisma.$transaction(async (tx) => {
      const existingUsername = await tx.user.findUnique({
        where: { username: dto.username },
      });
      if (existingUsername) throw new ConflictException('Username is already taken');

      const existingEmail = await tx.user.findUnique({
        where: { email: dto.email },
      });
      if (existingEmail) throw new ConflictException('Email is already registered');

      return tx.user.create({
        data: {
          username: dto.username,
          fullName: dto.fullName,
          mobileNo: dto.mobileNo,
          email: dto.email,
          ...(dto.profession && { profession: dto.profession }),
          password: hashedPassword,
        },
      });
    });

    return this.buildAuthResponse(user);
  }

  // ─── Login ─────────────────────────────────────────────────────────────────

  async login(user: SafeUser): Promise<AuthResponseDto> {
    return this.buildAuthResponse(user as User);
  }

  // ─── Validation (used by LocalStrategy) ───────────────────────────────────

  async validateUser(
    username: string,
    password: string,
  ): Promise<SafeUser | null> {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) return null;

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return null;

    const { password: _pw, ...safeUser } = user;
    return safeUser;
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private buildAuthResponse(user: User | SafeUser): AuthResponseDto {
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
    };

    const { password: _pw, ...safeUser } = user as User;

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: safeUser.id,
        username: safeUser.username,
        fullName: safeUser.fullName,
        mobileNo: safeUser.mobileNo,
        email: safeUser.email,
        profession: safeUser.profession,
        createdAt: safeUser.createdAt,
      },
    };
  }

  // ─── Forgot Password ───────────────────────────────────────────────────────

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('No user found with this email address');
    }

    const otp = this.generateOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      // Delete any existing OTPs for this user and type
      await tx.otp.deleteMany({
        where: {
          userId: user.id,
          type: OtpType.FORGOT_PASSWORD,
        },
      });

      // Create new OTP
      await tx.otp.create({
        data: {
          email: user.email,
          otpHash,
          type: OtpType.FORGOT_PASSWORD,
          expiresAt,
          userId: user.id,
        },
      });
    });

    // Send OTP via email
    await this.emailService.sendOtpEmail(user.email, otp, 'forgot-password');

    return {
      message: 'OTP has been sent to your email address',
    };
  }

  async verifyOtpOnly(email: string, otp: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('No user found with this email address');
    }

    const otpRecord = await this.prisma.otp.findFirst({
      where: {
        userId: user.id,
        email: user.email,
        type: OtpType.FORGOT_PASSWORD,
      },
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

    return { message: 'OTP verified successfully' };
  }

  async resetPassword(
    email: string,
    otp: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('No user found with this email address');
    }

    const otpRecord = await this.prisma.otp.findFirst({
      where: {
        userId: user.id,
        email: user.email,
        type: OtpType.FORGOT_PASSWORD,
      },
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

    // Hash new password and update user
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { password: hashedPassword },
      });

      // Delete used OTP
      await tx.otp.delete({
        where: { id: otpRecord.id },
      });
    });

    return { message: 'Password has been reset successfully' };
  }

  // ─── Change Password (Logged In User) ─────────────────────────────────────

  async requestChangePassword(
    userId: string,
    currentPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const otp = this.generateOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      // Delete any existing OTPs for this user and type
      await tx.otp.deleteMany({
        where: {
          userId: user.id,
          type: OtpType.CHANGE_PASSWORD,
        },
      });

      // Create new OTP
      await tx.otp.create({
        data: {
          email: user.email,
          otpHash,
          type: OtpType.CHANGE_PASSWORD,
          expiresAt,
          userId: user.id,
        },
      });
    });

    // Send OTP via email
    await this.emailService.sendOtpEmail(user.email, otp, 'change-password');

    return {
      message: 'OTP has been sent to your email address',
    };
  }

  async verifyAndChangePassword(
    userId: string,
    otp: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const otpRecord = await this.prisma.otp.findFirst({
      where: {
        userId: user.id,
        type: OtpType.CHANGE_PASSWORD,
      },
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

    // Hash new password and update user
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { password: hashedPassword },
      });

      // Delete used OTP
      await tx.otp.delete({
        where: { id: otpRecord.id },
      });
    });

    return { message: 'Password has been changed successfully' };
  }

  // ─── OTP Helpers ───────────────────────────────────────────────────────────

  private generateOtp(): string {
    return crypto.randomInt(100000, 999999).toString();
  }
}