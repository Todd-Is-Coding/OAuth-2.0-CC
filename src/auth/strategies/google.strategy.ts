import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-google-oauth20";
import { AuthService } from "../auth.service";

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor(private authService: AuthService) {
    super({
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: `${process.env.BASE_URL || "http://localhost:4000"}/auth/google/callback`,
      scope: ["email", "profile"],
      passReqToCallback: false,
    });
  }

  async validate(accessToken: string, refreshToken: string, profile: any) {
    const email = profile.emails?.[0]?.value;
    const providerId = profile.id;
    const tokens = await this.authService.handleOAuthLogin(
      "google",
      providerId,
      profile,
      email,
    );
    // In a production app you'd attach tokens to response via cookie; Passport expects a user object
    return { id: profile.id, tokens };
  }
}
