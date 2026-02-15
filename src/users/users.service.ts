import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { SafeUser } from './interfaces/user.interface';
import { User } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private toSafeUser(user: User): SafeUser {
    const { password: _pw, ...safe } = user;
    return safe;
  }

  // ─── Public: all users (no pagination for now — add skip/take if needed) ──

  async findAll(): Promise<SafeUser[]> {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return users.map(this.toSafeUser);
  }

  // ─── Get one user by UUID ─────────────────────────────────────────────────

  async findOne(id: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return this.toSafeUser(user);
  }

  // ─── Update (only own profile) ────────────────────────────────────────────

  async update(
    id: string,
    requesterId: string,
    dto: UpdateUserDto,
  ): Promise<SafeUser> {
    if (id !== requesterId) {
      throw new ForbiddenException('You can only update your own profile');
    }
    await this.findOne(id); // ensures user exists

    const updated = await this.prisma.user.update({
      where: { id },
      data: dto,
    });
    return this.toSafeUser(updated);
  }

  // ─── Delete (only own account) ────────────────────────────────────────────

  async remove(id: string, requesterId: string): Promise<{ message: string }> {
    if (id !== requesterId) {
      throw new ForbiddenException('You can only delete your own account');
    }
    await this.findOne(id);
    await this.prisma.user.delete({ where: { id } });
    return { message: 'Account deleted successfully' };
  }
}