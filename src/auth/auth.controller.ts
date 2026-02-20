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
import { LocalAuthGuard } from './guards/local-auth.guard';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Request as ExpressRequest } from 'express';
import { User } from '@prisma/client';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // POST /api/v1/auth/register
  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new user' })
  @ApiBody({ type: RegisterDto })
  @ApiCreatedResponse({ type: AuthResponseDto, description: 'User created, JWT returned' })
  @ApiConflictResponse({ description: 'Username or userId already taken' })
  async register(@Body() dto: RegisterDto): Promise<AuthResponseDto> {
    return this.authService.register(dto);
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
}