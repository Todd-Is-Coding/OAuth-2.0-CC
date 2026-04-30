import { Module } from "@nestjs/common";
import { UsersService } from "./users.service";
import { PrismaService } from "../prisma/prisma.service";
import { UsersController } from "./users.controller";
import { JwtModule } from '@nestjs/jwt';

const jwtSecret = process.env.JWT_ACCESS_SECRET || 'dev-access-secret';

@Module({
  imports: [JwtModule.register({ secret: jwtSecret, signOptions: { expiresIn: '15m' } })],
  providers: [UsersService, PrismaService],
  controllers: [UsersController],
  exports: [UsersService],
})
export class UsersModule {}
