import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { SafeUser, DoubleSafeUser } from './interfaces/user.interface';
import { User } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) { }

  private toSafeUser(user: User): SafeUser {
    const { password: _pw, ...safe } = user;
    return safe;
  }

  private toDoubleSafeUser(user: User): DoubleSafeUser {
    const { password: _pw, mobileNo: _mob, email: _email, ...doubleSafe } = user;
    return doubleSafe;
  }

  // ─── Public: all users (no pagination for now — add skip/take if needed) ──

  async findAll(): Promise<DoubleSafeUser[]> {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return users.map((u) => this.toDoubleSafeUser(u));
  }

  // ─── Get one user by UUID (own profile → SafeUser, others → DoubleSafeUser)

  async findOne(
    id: string,
    requesterId: string,
  ): Promise<SafeUser | DoubleSafeUser> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return id === requesterId
      ? this.toSafeUser(user)
      : this.toDoubleSafeUser(user);
  }

  // ─── Public: get one user by UUID (returns SafeUser) ──────────────────────

  async findOnePublic(id: string): Promise<SafeUser> {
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

    const updated = await this.prisma.$transaction(async (tx) => {
      // Ensure user exists within transaction
      const user = await tx.user.findUnique({ where: { id } });
      if (!user) throw new NotFoundException(`User ${id} not found`);

      // Check email uniqueness if email is being updated
      if (dto.email && dto.email !== user.email) {
        const existingEmail = await tx.user.findUnique({
          where: { email: dto.email },
        });
        if (existingEmail) {
          throw new ConflictException('Email is already registered');
        }
      }

      return tx.user.update({
        where: { id },
        data: dto,
      });
    });

    return this.toSafeUser(updated);
  }

  // ─── Delete (only own account) ────────────────────────────────────────────

  async remove(id: string, requesterId: string): Promise<{ message: string }> {
    if (id !== requesterId) {
      throw new ForbiddenException('You can only delete your own account');
    }

    await this.prisma.$transaction(async (tx) => {
      // Verify user exists before deletion
      const user = await tx.user.findUnique({ where: { id } });
      if (!user) throw new NotFoundException(`User ${id} not found`);

      await tx.user.delete({ where: { id } });
    });

    return { message: 'Account deleted successfully' };
  }
}