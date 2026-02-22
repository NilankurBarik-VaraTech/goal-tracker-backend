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
      emailVerified: true,
      profession: 'Software Engineer',
      profilePhoto: 'https://api.dicebear.com/7.x/avataaars/svg?seed=johndoe',
      createdAt: '2025-01-01T00:00:00.000Z',
    },
  })
  user: {
    id: string;
    username: string;
    fullName: string;
    mobileNo: string;
    email: string;
    emailVerified: boolean;
    profession: string | null;
    profilePhoto: string;
    createdAt: Date;
  };
}