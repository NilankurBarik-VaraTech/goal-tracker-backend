import { ApiProperty } from '@nestjs/swagger';

export class AuthResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken: string;

  @ApiProperty({
    example: {
      id: 'uuid',
      username: 'johndoe',
      fullName: 'John Doe',
      mobileNo: '+919876543210',
      email: 'john@example.com',
      profession: 'Software Engineer',
      createdAt: '2025-01-01T00:00:00.000Z',
    },
  })
  user: {
    id: string;
    username: string;
    fullName: string;
    mobileNo: string;
    email: string;
    profession: string | null;
    createdAt: Date;
  };
}