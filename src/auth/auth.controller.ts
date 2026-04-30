import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { Request, Response } from "express";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import passport from "passport";

const REFRESH_COOKIE = process.env.REFRESH_TOKEN_COOKIE_NAME || "refresh_token";

@Controller("auth")
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post("register")
  async register(@Body() dto: RegisterDto, @Res() res: Response) {
    const tokens = await this.authService.registerLocal(
      dto.email,
      dto.password,
      dto.name,
    );
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });
    return res.json({ accessToken: tokens.accessToken });
  }

  @Post("login")
  async login(@Body() dto: LoginDto, @Res() res: Response) {
    const tokens = await this.authService.loginLocal(dto.email, dto.password);
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });
    return res.json({ accessToken: tokens.accessToken });
  }

  @Post("refresh")
  async refresh(@Req() req: Request, @Res() res: Response) {
    const incoming = req.cookies[REFRESH_COOKIE];
    const tokens = await this.authService.refreshTokens(incoming);
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });
    return res.json({ accessToken: tokens.accessToken });
  }

  @Post("logout")
  async logout(@Req() req: Request, @Res() res: Response) {
    const incoming = req.cookies[REFRESH_COOKIE];
    await this.authService.logout(incoming);
    res.clearCookie(REFRESH_COOKIE);
    return res.json({ ok: true });
  }

  // OAuth endpoints
  @Get("google")
  googleAuth(@Req() req, @Res() res) {
    return passport.authenticate("google", { scope: ["profile", "email"] })(
      req,
      res,
    );
  }

  @Get("google/callback")
  googleCallback(@Req() req: Request, @Res() res: Response) {
    return passport.authenticate("google", async (err, user, info) => {
      if (err) return res.redirect("/auth/error");
      // passport strategy will have created tokens and attach in req.user or handled via AuthService
      // for simplicity redirect to frontend
      return res.redirect(process.env.FRONTEND_URL || "/");
    })(req, res);
  }

  @Get("github")
  githubAuth(@Req() req, @Res() res) {
    return passport.authenticate("github", { scope: ["user:email"] })(req, res);
  }

  @Get("github/callback")
  githubCallback(@Req() req, @Res() res) {
    return passport.authenticate("github", async (err, user, info) => {
      if (err) return res.redirect("/auth/error");
      return res.redirect(process.env.FRONTEND_URL || "/");
    })(req, res);
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  async me(@Req() req) {
    const user = req.user;
    return { user };
  }
}
