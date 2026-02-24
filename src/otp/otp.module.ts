import { Module } from '@nestjs/common';
import { OtpService } from './otp.service';
import { OtpScheduler } from './otp.scheduler';
import { EmailService } from '../common/services/email.service';

@Module({
  providers: [OtpService, OtpScheduler, EmailService],
  exports: [OtpService],
})
export class OtpModule {}
