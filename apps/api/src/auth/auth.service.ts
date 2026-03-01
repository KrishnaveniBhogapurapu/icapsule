import { compare, hash } from 'bcrypt';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './login.dto.js';
import { SignupDto } from './signup.dto.js';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async signup(input: SignupDto) {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.logger.log(`signup_attempt email=${normalizedEmail}`);

    const existing = await this.usersService.findByEmail(input.email);
    if (existing) {
      this.logger.warn(`signup_conflict email=${normalizedEmail}`);
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await hash(input.password, 12);
    const user = await this.usersService.createLocalUser({
      name: input.name,
      email: input.email,
      passwordHash,
    });
    if (!user) {
      this.logger.error(`signup_failed_create_user email=${normalizedEmail}`);
      throw new InternalServerErrorException('Failed to create user');
    }

    this.logger.log(`signup_success userId=${user.id}`);
    return this.issueTokens(user.id, user.email, user.name);
  }

  async login(input: LoginDto) {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.logger.log(`login_attempt email=${normalizedEmail}`);

    const user = await this.usersService.findByEmail(input.email);
    if (!user?.password) {
      this.logger.warn(`login_failed_invalid_credentials email=${normalizedEmail}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    const ok = await compare(input.password, user.password);
    if (!ok) {
      this.logger.warn(`login_failed_password_mismatch email=${normalizedEmail}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    this.logger.log(`login_success userId=${user.id}`);
    return this.issueTokens(user.id, user.email, user.name);
  }

  async refresh(refreshToken?: string) {
    this.logger.log('refresh_attempt');

    if (!refreshToken) {
      this.logger.warn('refresh_failed_missing_token');
      throw new UnauthorizedException('Missing refresh token');
    }

    const payload = await this.jwtService.verifyAsync<{ sub: string; email: string }>(refreshToken, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
    });

    const user = await this.usersService.findById(payload.sub);
    if (!user?.refreshTokenHash) {
      this.logger.warn(`refresh_failed_user_or_hash_missing userId=${payload.sub}`);
      throw new UnauthorizedException('Invalid refresh token');
    }

    const ok = await compare(refreshToken, user.refreshTokenHash);
    if (!ok) {
      this.logger.warn(`refresh_failed_hash_mismatch userId=${payload.sub}`);
      throw new UnauthorizedException('Invalid refresh token');
    }

    this.logger.log(`refresh_success userId=${user.id}`);
    return this.issueTokens(user.id, user.email, user.name);
  }

  async logout(userId: string) {
    this.logger.log(`logout_attempt userId=${userId}`);
    await this.usersService.updateRefreshTokenHash(userId, null);
    this.logger.log(`logout_success userId=${userId}`);
  }

  attachAuthCookies(res: Response, accessToken: string, refreshToken: string) {
    const secure = this.config.get<string>('NODE_ENV') === 'production';

    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/auth/refresh',
    });
  }

  clearAuthCookies(res: Response) {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/auth/refresh' });
  }

  private async issueTokens(userId: string, email: string, name: string) {
    this.logger.log(`issue_tokens_started userId=${userId}`);
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email },
      {
        expiresIn: Number(this.config.get<string>('JWT_ACCESS_TTL_SECONDS', '900')),
      },
    );
    const refreshToken = await this.jwtService.signAsync(
      { sub: userId, email },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: Number(this.config.get<string>('JWT_REFRESH_TTL_SECONDS', '604800')),
      },
    );

    const refreshTokenHash = await hash(refreshToken, 12);
    await this.usersService.updateRefreshTokenHash(userId, refreshTokenHash);
    this.logger.log(`issue_tokens_success userId=${userId}`);

    return {
      accessToken,
      refreshToken,
      user: { id: userId, email, name },
    };
  }
}
