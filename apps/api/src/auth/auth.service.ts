import {
  ConflictException, Injectable, NotFoundException, UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const PUBLIC_USER = { id: true, name: true, email: true, createdAt: true } as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private sign(user: { id: string; email: string }) {
    return this.jwt.signAsync({ sub: user.id, email: user.email });
  }

  private async claimGuestSession(
    userId: string,
    bodySessionKey?: string,
    headerSessionKey?: string,
  ): Promise<number> {
    const key = bodySessionKey?.trim() || headerSessionKey?.trim() || '';
    if (!key || key.length > 120) return 0;

    const [attempts] = await Promise.all([
      this.prisma.exerciseAttempt.updateMany({
        where: { sessionKey: key, userId: null },
        data: { userId, sessionKey: null },
      }),
      this.prisma.aiInteraction.updateMany({
        where: { sessionKey: key, userId: null },
        data: { userId, sessionKey: null },
      }),
    ]);

    return attempts.count;
  }

  async register(dto: RegisterDto, headerSessionKey?: string) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('El correo ya está registrado');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: { name: dto.name.trim(), email, passwordHash },
      select: PUBLIC_USER,
    });
    const migratedAttempts = await this.claimGuestSession(
      user.id,
      dto.sessionKey,
      headerSessionKey,
    );
    return { user, accessToken: await this.sign(user), migratedAttempts };
  }

  async login(dto: LoginDto, headerSessionKey?: string) {
    const email = dto.email.trim().toLowerCase();
    const found = await this.prisma.user.findUnique({ where: { email } });
    const ok = found && (await bcrypt.compare(dto.password, found.passwordHash));
    if (!found || !ok) throw new UnauthorizedException('Credenciales inválidas');

    const user = {
      id: found.id,
      name: found.name,
      email: found.email,
      createdAt: found.createdAt,
    };
    const migratedAttempts = await this.claimGuestSession(
      user.id,
      dto.sessionKey,
      headerSessionKey,
    );
    return { user, accessToken: await this.sign(user), migratedAttempts };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER,
    });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }
}
