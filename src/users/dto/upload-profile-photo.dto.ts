import { ApiProperty } from '@nestjs/swagger';

export class UploadProfilePhotoDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'Profile photo file (jpg, jpeg, png, gif, webp)',
  })
  file: Express.Multer.File;
}
