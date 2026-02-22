import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: Transporter;
  private readonly fromEmail: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = this.configService.get<number>('SMTP_PORT', 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (!host || !user || !pass) {
      this.logger.warn('SMTP configuration not complete');
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user,
        pass,
      },
    });

    this.fromEmail = this.configService.get<string>(
      'FROM_EMAIL',
      'noreply@example.com',
    );
  }

  async sendOtpEmail(
    to: string,
    otp: string,
    type: 'email-verification' | 'forgot-password' | 'change-password' | 'change-email',
  ): Promise<void> {
    let subject: string;
    
    switch (type) {
      case 'email-verification':
        subject = 'Verify Your Email - OTP';
        break;
      case 'forgot-password':
        subject = 'Reset Your Password - OTP';
        break;
      case 'change-password':
        subject = 'Change Password - OTP Verification';
        break;
      case 'change-email':
        subject = 'Change Email - OTP Verification';
        break;
    }

    const html = this.buildOtpEmailHtml(otp, type);

    try {
      await this.transporter.sendMail({
        from: this.fromEmail,
        to,
        subject,
        html,
      });
      this.logger.log(`OTP email sent to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send OTP email to ${to}`, error);
      throw error;
    }
  }

  private buildOtpEmailHtml(
    otp: string,
    type: 'email-verification' | 'forgot-password' | 'change-password' | 'change-email',
  ): string {
    let title: string;
    let message: string;

    switch (type) {
      case 'email-verification':
        title = 'Verify Your Email';
        message = 'Welcome! Please use the OTP below to verify your email and complete registration:';
        break;
      case 'forgot-password':
        title = 'Reset Your Password';
        message = 'You requested to reset your password. Use the OTP below to proceed:';
        break;
      case 'change-password':
        title = 'Change Your Password';
        message = 'You requested to change your password. Use the OTP below to verify:';
        break;
      case 'change-email':
        title = 'Change Your Email';
        message = 'You requested to change your email address. Use the OTP below to verify your new email:';
        break;
    }

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${title}</title>
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background-color: #f4f4f4; padding: 20px; border-radius: 5px;">
            <h2 style="color: #2c3e50; margin-top: 0;">${title}</h2>
            <p>${message}</p>
            <div style="background-color: #fff; padding: 20px; border-radius: 5px; text-align: center; margin: 20px 0;">
              <h1 style="color: #3498db; font-size: 36px; letter-spacing: 5px; margin: 0;">${otp}</h1>
            </div>
            <p style="color: #e74c3c; font-weight: bold;">This OTP will expire in 10 minutes.</p>
            <p style="color: #7f8c8d; font-size: 14px;">If you didn't request this, please ignore this email.</p>
          </div>
        </body>
      </html>
    `;
  }
}
