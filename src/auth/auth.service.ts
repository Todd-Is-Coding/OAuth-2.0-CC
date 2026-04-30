import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";

const REFRESH_TOKEN_COOKIE =
  process.env.REFRESH_TOKEN_COOKIE_NAME || "refresh_token";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async registerLocal(email: string, password: string, name?: string) {
    const existing = await this.usersService.findByEmail(email);
    if (existing) throw new BadRequestException("Email already in use");
    const user = await this.usersService.createLocalUser(email, password, name);
    return this.generateTokensForUser(user);
  }

  async validateLocalUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user || !user.passwordHash)
      throw new UnauthorizedException("Invalid credentials");
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException("Invalid credentials");
    return user;
  }

  async loginLocal(email: string, password: string) {
    const user = await this.validateLocalUser(email, password);
    return this.generateTokensForUser(user);
  }

  async generateTokensForUser(user: any) {
    const accessToken = this.jwtService.sign({
      sub: user.id,
      roles: user.role,
    });
    const refreshToken = uuidv4();
    const tokenHash = await bcrypt.hash(refreshToken, 10);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30); // 30 days
    await this.prisma.refreshToken.create({
      data: { tokenHash, userId: user.id, expiresAt },
    });
    return { accessToken, refreshToken, expiresAt };
  }

  async refreshTokens(incomingToken: string) {
    if (!incomingToken) throw new UnauthorizedException("No refresh token");
    // find token record by scanning recent tokens (we store hash only)
    const tokens = await this.prisma.refreshToken.findMany({
      where: { revoked: false },
      take: 50,
    });
    for (const t of tokens) {
      const match = await bcrypt.compare(incomingToken, t.tokenHash);
      if (match) {
        if (t.expiresAt < new Date()) {
          throw new UnauthorizedException("Refresh token expired");
        }
        // rotate: revoke old and issue new
        await this.prisma.refreshToken.update({
          where: { id: t.id },
          data: { revoked: true },
        });
        const user = await this.prisma.user.findUnique({
          where: { id: t.userId },
        });
        if (!user) throw new UnauthorizedException("User not found");
        return this.generateTokensForUser(user);
      }
    }
    throw new UnauthorizedException("Invalid refresh token");
  }

  async logout(refreshToken: string) {
    if (!refreshToken) return;
    // mark matching tokens revoked
    const tokens = await this.prisma.refreshToken.findMany({
      where: { revoked: false },
      take: 50,
    });
    for (const t of tokens) {
      const match = await bcrypt.compare(refreshToken, t.tokenHash);
      if (match)
        await this.prisma.refreshToken.update({
          where: { id: t.id },
          data: { revoked: true },
        });
    }
  }

  async revokeAllSessionsForUser(userId: string) {
    await this.prisma.refreshToken.updateMany({
      where: { userId },
      data: { revoked: true },
    });
  }

  // OAuth login: find user by provider or by email, create/link accounts
  async handleOAuthLogin(
    provider: string,
    providerId: string,
    profile: any,
    email?: string,
  ) {
    // find existing oauth account
    const account = await this.prisma.oAuthAccount
      .findFirst({
        where: { provider, providerAccountId: providerId },
        include: { user: true },
      })
      .catch(() => null);
    if (account) return this.generateTokensForUser(account.user);

    // if not found, try to find user by email and link
    if (email) {
      const user = await this.prisma.user.findUnique({ where: { email } });
      if (user) {
        await this.prisma.oAuthAccount.create({
          data: { provider, providerAccountId: providerId, userId: user.id },
        });
        return this.generateTokensForUser(user);
      }
    }

    // create new user and oauth account
    const newUser = await this.prisma.user.create({
      data: {
        email: email || `${provider}-${providerId}@example.com`,
        name: profile.displayName || null,
      },
    });
    await this.prisma.oAuthAccount.create({
      data: { provider, providerAccountId: providerId, userId: newUser.id },
    });
    return this.generateTokensForUser(newUser);
  }
}
