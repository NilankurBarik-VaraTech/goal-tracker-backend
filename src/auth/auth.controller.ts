import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiConflictResponse,
  ApiUnauthorizedResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { RequestChangePasswordDto } from './dto/request-change-password.dto';
import { VerifyChangePasswordDto } from './dto/verify-change-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { RequestChangeEmailDto } from './dto/request-change-email.dto';
import { VerifyChangeEmailDto } from './dto/verify-change-email.dto';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Request as ExpressRequest } from 'express';
import { User } from '@prisma/client';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // POST /api/v1/auth/register/request
  @Public()
  @Post('register/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request registration OTP' })
  @ApiBody({ type: RegisterDto })
  @ApiOkResponse({ description: 'OTP sent to email' })
  @ApiConflictResponse({ description: 'Username or email already taken' })
  async requestRegistration(@Body() dto: RegisterDto): Promise<{ message: string }> {
    return this.authService.requestRegistration(dto);
  }

  // POST /api/v1/auth/register/verify
  @Public()
  @Post('register/verify')
  @ApiOperation({ summary: 'Verify OTP and complete registration' })
  @ApiBody({ type: VerifyEmailDto })
  @ApiCreatedResponse({ type: AuthResponseDto, description: 'User created, JWT returned' })
  @ApiBadRequestResponse({ description: 'Invalid or expired OTP' })
  @ApiConflictResponse({ description: 'Username or email already taken' })
  async verifyEmailAndRegister(@Body() dto: VerifyEmailDto): Promise<AuthResponseDto> {
    return this.authService.verifyEmailAndRegister(
      dto.email,
      dto.otp,
      dto.username,
      dto.fullName,
      dto.mobileNo,
      dto.password,
      dto.profession,
    );
  }

  // POST /api/v1/auth/login
  @Public()
  @Post('login')
  @UseGuards(LocalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with username + password' })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: AuthResponseDto, description: 'JWT + user data (no password)' })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  async login(
    @Request() req: ExpressRequest & { user: Omit<User, 'password'> },
  ): Promise<AuthResponseDto> {
    return this.authService.login(req.user);
  }

  // ─── Forgot Password Flow ──────────────────────────────────────────────────

  // POST /api/v1/auth/forgot-password
  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset OTP' })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiOkResponse({ description: 'OTP sent to email' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.requestPasswordReset(dto.email);
  }

  // POST /api/v1/auth/verify-otp
  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP without resetting password' })
  @ApiBody({ type: VerifyOtpDto })
  @ApiOkResponse({ description: 'OTP verified successfully' })
  @ApiBadRequestResponse({ description: 'Invalid or expired OTP' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async verifyOtp(@Body() dto: VerifyOtpDto): Promise<{ message: string }> {
    return this.authService.verifyOtpOnly(dto.email, dto.otp);
  }

  // POST /api/v1/auth/reset-password
  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with OTP' })
  @ApiBody({ type: ResetPasswordDto })
  @ApiOkResponse({ description: 'Password reset successfully' })
  @ApiBadRequestResponse({ description: 'Invalid or expired OTP' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.resetPassword(dto.email, dto.otp, dto.newPassword);
  }

  // ─── Change Password Flow (Logged In) ──────────────────────────────────────

  // POST /api/v1/auth/change-password/request
  @Post('change-password/request')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Request OTP to change password (requires authentication)' })
  @ApiBody({ type: RequestChangePasswordDto })
  @ApiOkResponse({ description: 'OTP sent to email' })
  @ApiUnauthorizedResponse({ description: 'Invalid current password or not authenticated' })
  async requestChangePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: RequestChangePasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.requestChangePassword(userId, dto.currentPassword);
  }

  // POST /api/v1/auth/change-password/verify
  @Post('change-password/verify')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify OTP and change password (requires authentication)' })
  @ApiBody({ type: VerifyChangePasswordDto })
  @ApiOkResponse({ description: 'Password changed successfully' })
  @ApiBadRequestResponse({ description: 'Invalid or expired OTP' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated' })
  async verifyChangePassword(
    @CurrentUser('sub') userId: string,
    @Body() dto: VerifyChangePasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.verifyAndChangePassword(
      userId,
      dto.otp,
      dto.newPassword,
    );
  }

  // ─── Change Email Flow (Logged In) ─────────────────────────────────────────

  // POST /api/v1/auth/change-email/request
  @Post('change-email/request')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Request OTP to change email (requires authentication)' })
  @ApiBody({ type: RequestChangeEmailDto })
  @ApiOkResponse({ description: 'OTP sent to new email address' })
  @ApiConflictResponse({ description: 'Email already registered to another account' })
  @ApiBadRequestResponse({ description: 'New email is same as current email' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated' })
  async requestChangeEmail(
    @CurrentUser('sub') userId: string,
    @Body() dto: RequestChangeEmailDto,
  ): Promise<{ message: string }> {
    return this.authService.requestChangeEmail(userId, dto.newEmail);
  }

  // POST /api/v1/auth/change-email/verify
  @Post('change-email/verify')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify OTP and change email (requires authentication)' })
  @ApiBody({ type: VerifyChangeEmailDto })
  @ApiOkResponse({ description: 'Email changed successfully' })
  @ApiBadRequestResponse({ description: 'Invalid or expired OTP' })
  @ApiConflictResponse({ description: 'Email already registered to another account' })
  @ApiUnauthorizedResponse({ description: 'Not authenticated' })
  async verifyChangeEmail(
    @CurrentUser('sub') userId: string,
    @Body() dto: VerifyChangeEmailDto,
  ): Promise<{ message: string }> {
    return this.authService.verifyAndChangeEmail(
      userId,
      dto.newEmail,
      dto.otp,
    );
  }
}