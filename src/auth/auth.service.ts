import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { OtpService } from '../otp/otp.service';
import { RegisterDto } from './dto/register.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { User, OtpType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

type SafeUser = Omit<User, 'password'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly otpService: OtpService,
  ) { }

  // ─── Registration ──────────────────────────────────────────────────────────

  async requestRegistration(dto: RegisterDto): Promise<{ message: string }> {
    // Check if username or email already exists
    const existingUsername = await this.prisma.user.findUnique({
      where: { username: dto.username },
    });
    if (existingUsername) {
      throw new ConflictException('Username is already taken');
    }

    const existingEmail = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existingEmail) {
      throw new ConflictException('Email is already registered');
    }

    // Generate and send OTP
    const result = await this.otpService.generateAndSendOtp(
      dto.email,
      OtpType.EMAIL_VERIFICATION,
    );

    return {
      message: 'Verification OTP has been sent to your email address',
    };
  }

  async verifyEmailAndRegister(
    email: string,
    otp: string,
    username: string,
    fullName: string,
    mobileNo: string,
    password: string,
    profession?: string,
  ): Promise<AuthResponseDto> {
    // Verify OTP
    const otpRecord = await this.otpService.verifyOtp(
      email,
      otp,
      OtpType.EMAIL_VERIFICATION,
    );

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user and delete OTP
    const user = await this.prisma.$transaction(async (tx) => {
      // Double-check username and email availability
      const existingUsername = await tx.user.findUnique({
        where: { username },
      });
      if (existingUsername) {
        throw new ConflictException('Username is already taken');
      }

      const existingEmail = await tx.user.findUnique({
        where: { email },
      });
      if (existingEmail) {
        throw new ConflictException('Email is already registered');
      }

      // Create user with verified email
      const newUser = await tx.user.create({
        data: {
          username,
          fullName,
          mobileNo,
          email,
          emailVerified: true,
          ...(profession && { profession }),
          password: hashedPassword,
        },
      });

      // Delete used OTP
      await tx.otp.delete({
        where: { id: otpRecord.id },
      });

      return newUser;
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
        emailVerified: safeUser.emailVerified,
        profession: safeUser.profession,
        profilePhoto: safeUser.profilePhoto,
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

    return this.otpService.generateAndSendOtp(
      user.email,
      OtpType.FORGOT_PASSWORD,
      user.id,
    );
  }

  async verifyOtpOnly(email: string, otp: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('No user found with this email address');
    }

    await this.otpService.verifyOtp(
      user.email,
      otp,
      OtpType.FORGOT_PASSWORD,
      user.id,
    );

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

    const otpRecord = await this.otpService.verifyOtp(
      user.email,
      otp,
      OtpType.FORGOT_PASSWORD,
      user.id,
    );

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

    return this.otpService.generateAndSendOtp(
      user.email,
      OtpType.CHANGE_PASSWORD,
      user.id,
    );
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

    const otpRecord = await this.otpService.verifyOtp(
      user.email,
      otp,
      OtpType.CHANGE_PASSWORD,
      user.id,
    );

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

  // ─── Change Email (Logged In User) ────────────────────────────────────────

  async requestChangeEmail(
    userId: string,
    newEmail: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check if new email is same as current
    if (user.email === newEmail) {
      throw new BadRequestException('New email is the same as current email');
    }

    // Check if new email is already taken by another user
    const existingEmail = await this.prisma.user.findUnique({
      where: { email: newEmail },
    });
    if (existingEmail) {
      throw new ConflictException('Email is already registered to another account');
    }

    const result = await this.otpService.generateAndSendOtp(
      newEmail,
      OtpType.CHANGE_EMAIL,
      user.id,
    );

    return {
      message: 'OTP has been sent to your new email address',
    };
  }

  async verifyAndChangeEmail(
    userId: string,
    newEmail: string,
    otp: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const otpRecord = await this.otpService.verifyOtp(
      newEmail,
      otp,
      OtpType.CHANGE_EMAIL,
      user.id,
    );

    // Double-check email availability before updating
    const existingEmail = await this.prisma.user.findUnique({
      where: { email: newEmail },
    });
    if (existingEmail) {
      throw new ConflictException('Email is already registered to another account');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { email: newEmail },
      });

      // Delete used OTP
      await tx.otp.delete({
        where: { id: otpRecord.id },
      });
    });

    return { message: 'Email has been changed successfully' };
  }
}