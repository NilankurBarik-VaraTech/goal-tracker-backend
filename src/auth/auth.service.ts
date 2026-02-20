import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

type SafeUser = Omit<User, 'password'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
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
}