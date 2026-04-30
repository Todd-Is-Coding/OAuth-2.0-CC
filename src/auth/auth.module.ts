import { Module } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { UsersModule } from "../users/users.module";
import { PrismaService } from "../prisma/prisma.service";
import { PassportModule } from "@nestjs/passport";
import { GoogleStrategy } from "./strategies/google.strategy";
import { GithubStrategy } from "./strategies/github.strategy";

@Module({
  imports: [UsersModule, PassportModule.register({ session: false })],
  controllers: [AuthController],
  providers: [AuthService, PrismaService, GoogleStrategy, GithubStrategy],
  exports: [AuthService],
})
export class AuthModule {}
