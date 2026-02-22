import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, MaxLength, Matches, IsUrl } from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Jane Doe' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: '+919876543211' })
  @IsString()
  @IsOptional()
  @Matches(/^\+?[0-9]{7,15}$/, { message: 'mobileNo must be a valid phone number' })
  mobileNo?: string;

  @ApiPropertyOptional({ example: 'Software Engineer' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  profession?: string;

  @ApiPropertyOptional({ 
    example: 'https://api.dicebear.com/7.x/avataaars/svg?seed=johndoe',
    description: 'Profile photo URL'
  })
  @IsUrl({}, { message: 'profilePhoto must be a valid URL' })
  @IsOptional()
  profilePhoto?: string;
}