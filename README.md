# OAuth Authentication Guide — ExpressJS & NestJS

## Table of Contents

- [Introduction](#introduction)
- [What is OAuth?](#what-is-oauth)
- [Why OAuth Matters](#why-oauth-matters)
- [OAuth 2.0 vs OAuth 1.0](#oauth-20-vs-oauth-10)
- [OAuth Roles Explained](#oauth-roles-explained)
- [OAuth Grant Types](#oauth-grant-types)
- [Authorization Code Flow](#authorization-code-flow-most-important)
- [PKCE Flow](#pkce-flow)
- [Refresh Token Flow](#refresh-token-flow)
- [Access Token Lifecycle](#access-token-lifecycle)
- [OAuth Scopes](#oauth-scopes)
- [State Parameter / CSRF Protection](#state-parameter--csrf-protection)
- [Tokens Explained](#tokens-explained)
- [JWT vs Opaque Tokens](#jwt-vs-opaque-tokens)
- [Session vs Token Auth](#session-vs-token-auth)
- [Security Risks and Mitigation](#security-risks-and-mitigation)
- [Real World Architecture](#real-world-architecture)
- [Choosing Providers](#choosing-providers)
- [ExpressJS OAuth Implementation](#expressjs-oauth-implementation)
- [NestJS OAuth Implementation](#nestjs-oauth-implementation)
- [Advanced Topics](#advanced-topics)
- [Common Mistakes & Troubleshooting](#common-mistakes--troubleshooting)
- [Interview Questions](#interview-questions)
- [References & Further Reading](#references--further-reading)

---

## Introduction

This guide is a FAANG-level, production-ready reference for implementing OAuth authentication in Node.js backends using ExpressJS and NestJS. It targets developers new to OAuth and backend engineers preparing systems for production. It contains theory, diagrams, and complete TypeScript code patterns.

Audience: beginners through intermediate-to-senior engineers who want an authoritative, practical implementation guide.

---

## What is OAuth?

OAuth is an open standard for authorization. It allows applications to obtain limited access to user accounts on an HTTP service, delegating user authentication to the service that hosts the user account and authorizing third-party applications to access the account.

Key idea: separate authentication (who you are) from authorization (what you can do).

---

## Why OAuth Matters

- Enables secure delegated access without sharing passwords
- Standardizes third-party login (Google, GitHub, Facebook, Apple)
- Supports granular permissions via scopes
- Enables single sign-on (SSO) and integration with mobile/SPAs

---

## OAuth 2.0 vs OAuth 1.0

- OAuth 1.0: cryptographic signing, complex flows
- OAuth 2.0: token-based, simpler flows, widely adopted
- Security: OAuth2 requires careful implementation (redirects, PKCE, token handling)

---

## OAuth Roles Explained

- Resource Owner: user
- Client: your application (server-side or SPA)
- Authorization Server: issues tokens (e.g., Google)
- Resource Server: API that serves protected resources

---

## OAuth Grant Types

- Authorization Code (server-side apps) — most secure
- Authorization Code + PKCE (mobile & SPAs)
- Implicit (deprecated for security)
- Client Credentials (server-to-server)
- Resource Owner Password Credentials (legacy, discouraged)
- Refresh Token (token renewal)

---

## Authorization Code Flow (Most Important)

High-level:

1. Client redirects user to Authorization Server with client_id, redirect_uri, scope, state
2. User authenticates and grants consent
3. Auth server redirects back to client with authorization code
4. Client exchanges code for access token (+ optional refresh token)
5. Client uses access token to call resource server

Mermaid diagram:

```mermaid
sequenceDiagram
  participant U as User
  participant C as Client (Your App)
  participant AS as Authorization Server
  participant RS as Resource Server

  U->>C: Click "Login with Provider"
  C->>AS: Redirect (client_id, redirect_uri, state, scope)
  AS->>U: Login & Consent
  AS->>C: Redirect with code & state
  C->>AS: POST /token (code, client_secret)
  AS->>C: { access_token, refresh_token }
  C->>RS: GET /userinfo (Authorization: Bearer ...)
  RS->>C: User data
```

---

## PKCE Flow

- PKCE (Proof Key for Code Exchange) prevents interception of authorization code in public clients (mobile, SPA). Client generates code_verifier and sends code_challenge to authorization server.

Steps:

1. Generate `code_verifier` (random high-entropy string)
2. Compute `code_challenge = base64url(SHA256(code_verifier))`
3. Include `code_challenge` in authorization request
4. Exchange code with `code_verifier` at token endpoint

---

## Refresh Token Flow

- Use refresh tokens to obtain new access tokens without user interaction
- Store refresh tokens securely (HTTP-only secure cookies or secure DB with hashing)
- Implement rotation: on each refresh, issue a new refresh token and invalidate the old one

---

## Access Token Lifecycle

- Short-lived access tokens (minutes to hours)
- Refresh tokens long-lived (days to months) but should be rotated
- Revoke tokens on logout, password change, or suspicious activity

---

## OAuth Scopes

- Scopes define the permissions requested (e.g., `openid email profile`)
- Request minimal scopes needed (principle of least privilege)

---

## State Parameter / CSRF Protection

- Always include `state` parameter in auth request and validate it on callback
- Use cryptographically secure random values, tie to user's session

---

## Tokens Explained

- Access Token: used to access resources
- Refresh Token: used to obtain new access tokens
- ID Token (OpenID Connect): contains user identity claims (often a JWT)

---

## JWT vs Opaque Tokens

- JWT: self-contained, verifiable with signature; useful for stateless validation
- Opaque: require introspection at Authorization Server or maintained mapping in DB/Redis
- Tradeoffs: JWT reduces introspection calls, but revocation is harder. Use short lifetimes + revocation lists or token-versioning.

---

## Session vs Token Auth

- Session (server-side): server stores session state (cookie-based). Good for web apps.
- Token-based (stateless): tokens (JWT) sent via Authorization header. Good for APIs and microservices.
- Hybrid: use cookies for refresh tokens and short-lived access tokens in memory on client.

---

## Security Risks and Mitigation

- Open redirect -> validate callback URLs
- CSRF -> use `state`, same-site cookies, CSRF tokens
- Token theft -> HTTPS-only, HttpOnly cookies, rotate refresh tokens
- Token replay -> audience and signature checks, nonce for ID tokens
- Session fixation -> regenerate session after login
- Account linking attacks -> confirm ownership, email verification

---

## Real World Architecture

- Authorization server (third-party/provider) + your backend as client
- API gateway performing token validation and routing
- Auth service in microservices for user sessions, token revocation lists, and account linking
- Redis for session store and revocation state

Mermaid (high-level):

```mermaid
flowchart LR
  A[Client App] --> B[API Gateway]
  B --> C[Auth Service]
  B --> D[User Service]
  C --> E[Provider - OAuth Server]
  C --> F[Redis - Sessions / Revocation]
```

---

## Choosing Providers

- Google: wide user base, OpenID Connect support
- GitHub: developer-focused, good for developer tooling
- Apple: required for apps with "Sign in with Apple"
- Consider: user base, scopes, reliability, pricing, enterprise features

---

# ExpressJS OAuth Implementation

This section provides a production-ready ExpressJS TypeScript implementation using Passport strategies for Google and GitHub. It includes session handling, secure cookie usage, refresh token rotation, account linking, and production deployment notes.

## Prerequisites

- Node 18+ and npm or pnpm
- TypeScript project setup
- A database (Postgres recommended) — Prisma or TypeORM
- Redis for sessions and revocation lists in production

## Required Packages

Install these packages:

```bash
npm install express passport passport-google-oauth20 passport-github2 express-session cookie-parser helmet cors dotenv rate-limit-express ioredis connect-redis bcryptjs jsonwebtoken
npm install -D typescript @types/express @types/passport @types/express-session ts-node-dev
```

Notes:

- Use `connect-redis` or `connect-redis` compatible session store
- Use `bcryptjs` for hashing refresh tokens

## Folder Structure

Example minimal layout:

```
src/
  config/
    index.ts
  controllers/
    auth.controller.ts
  services/
    auth.service.ts
    user.service.ts
  strategies/
    google.strategy.ts
    github.strategy.ts
  middleware/
    rateLimiter.ts
  models/
    user.model.ts
  utils/
    token.util.ts
  app.ts
  server.ts
prisma/
  schema.prisma
 .env
 tsconfig.json
```

## Environment Variables

Example `.env`:

```
PORT=4000
NODE_ENV=production
SESSION_SECRET=change-me
JWT_ACCESS_SECRET=change-me-access
JWT_REFRESH_SECRET=change-me-refresh
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
BASE_URL=https://yourdomain.com
REDIS_URL=redis://localhost:6379
DATABASE_URL=postgresql://...
```

Security note: store secrets in Vault/Secrets Manager in production.

## Step-by-step Setup

1. Configure database and run migrations.
2. Setup Redis and session store.
3. Register OAuth apps with Google and GitHub to obtain client IDs/secrets and redirect URIs.
4. Implement Passport strategies and callback handlers.

### app.ts (core middleware)

```ts
import express from "express";
import session from "express-session";
import passport from "passport";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import Redis from "ioredis";
import connectRedis from "connect-redis";
import dotenv from "dotenv";

dotenv.config();

const RedisStore = connectRedis(session);
const redisClient = new Redis(process.env.REDIS_URL);

const app = express();

app.use(helmet());
app.use(express.json());
app.use(cookieParser());

app.use(
  cors({
    origin: process.env.BASE_URL,
    credentials: true,
  }),
);

app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));

app.use(
  session({
    store: new RedisStore({ client: redisClient }),
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24, // 1 day
    },
  }),
);

app.use(passport.initialize());
app.use(passport.session());

export default app;
```

### Passport Strategy Setup

`strategies/google.strategy.ts`

```ts
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { findOrCreateUserFromOAuth } from "../services/auth.service";

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: `${process.env.BASE_URL}/auth/google/callback`,
      passReqToCallback: true,
    },
    async (req, accessToken, refreshToken, profile, done) => {
      try {
        const user = await findOrCreateUserFromOAuth(
          "google",
          profile,
          accessToken,
          refreshToken,
        );
        return done(null, user);
      } catch (err) {
        return done(err as Error);
      }
    },
  ),
);

passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id: string, done) => {
  const user = await /* load user by id */ Promise.resolve({ id });
  done(null, user);
});
```

`strategies/github.strategy.ts` is similar, using `passport-github2`.

### Routes / Controllers

`controllers/auth.controller.ts`

```ts
import { Router } from "express";
import passport from "passport";
import { issueTokensForUser } from "../utils/token.util";

const router = Router();

router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    state: "auth-state",
  }),
);

router.get(
  "/google/callback",
  passport.authenticate("google", { failureRedirect: "/login", session: true }),
  async (req, res) => {
    // user is available in req.user
    const tokens = await issueTokensForUser(req.user);
    // Set refresh token in secure cookie
    res.cookie("refreshToken", tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 30,
    });
    res.redirect("/app");
  },
);

export default router;
```

### Token Generation Utility

`utils/token.util.ts`

```ts
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

export function signAccessToken(payload: object) {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, {
    expiresIn: "15m",
  });
}

export async function createRefreshTokenTokenHash(token: string) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(token, salt);
}

export function signRefreshToken(payload: object) {
  return jwt.sign(payload, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: "30d",
  });
}
```

Notes:

- Store only hashed refresh token in DB
- Store token version or rotation identifiers

## User Database Flow

- On OAuth callback, find user by provider id
- If exists, update tokens, last login
- If not, create new user and persist provider info
- Optionally create a local account and link providers

## Account Linking

- Allow users to link multiple providers to the same account
- Protect linking endpoints with authentication and re-verification (email or password)
- Avoid silent merges; request explicit user consent

## Refresh Token Rotation

- Issue a new refresh token on each refresh
- Store hashed refresh token and compare after hashing
- If reuse of old refresh token detected, revoke all sessions for that user

Pseudo:

```ts
// refresh handler
const incoming = req.cookies.refreshToken;
const payload = jwt.verify(incoming, process.env.JWT_REFRESH_SECRET!);
// verify hashed match in DB
// issue new refresh token + rotate
```

## Logout Flow

- Remove refresh token from DB (or mark revoked)
- Clear cookie on client with `Set-Cookie` expiry
- If using sessions, destroy session in session store

## Error Handling

- Centralize error handling middleware
- Handle OAuth-specific errors (invalid_grant, invalid_request)
- Log non-sensitive details; never log secrets or tokens

## Validation

- Validate `state` parameter
- Validate redirect URIs against a whitelist
- Validate ID token signatures (if using OIDC)

## Testing Strategy

- Unit tests for token utils and services (use Jest)
- Integration tests for routes (supertest) with mocked providers
- End-to-end tests with a test OAuth provider or test client (Auth0, Keycloak)

## Production Deployment

- Use HTTPS everywhere
- Secure cookies: `HttpOnly`, `Secure`, `SameSite=Lax` or `Strict` depending on UX
- Store secrets in a vault (AWS Secrets Manager, GCP Secret Manager)
- Use Redis for session store to support multiple instances
- Implement rate limiting and monitoring
- Log authentication events and setup alerting for suspicious patterns

Production checklist:

- Rotate refresh tokens
- Hash refresh tokens in DB
- Validate callback `state` and redirect
- Use CSP and helmet
- Ensure cookie domain/path are correct for your frontend

---

# NestJS OAuth Implementation

This section covers a NestJS TypeScript implementation using `@nestjs/passport`, `@nestjs/jwt`, and Passport strategies. Examples include Prisma integration and production-ready considerations.

## Prerequisites

- NestJS (v9+) CLI
- TypeScript
- Prisma (or TypeORM) + Postgres
- Redis

## Required Packages

```bash
npm install @nestjs/passport @nestjs/jwt passport passport-google-oauth20 passport-github2 bcryptjs cookie-parser express-session connect-redis ioredis @prisma/client
npm install -D prisma typescript ts-node-dev @types/passport
```

## Folder Structure

```
src/
  auth/
    auth.module.ts
    auth.service.ts
    auth.controller.ts
    strategies/
      google.strategy.ts
      github.strategy.ts
    guards/
      jwt-auth.guard.ts
    dto/
      create-user.dto.ts
  users/
    users.service.ts
  main.ts
prisma/
  schema.prisma
```

## Environment Variables

Same as Express section; Nest will use them via `@nestjs/config` or `dotenv`.

## Step-by-step Setup

1. Create `AuthModule` that imports `PassportModule` and `JwtModule`.
2. Implement `AuthService` to handle token creation, rotation, and user linkage.
3. Implement Passport strategies as Nest providers.

### auth.module.ts

```ts
import { Module } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { JwtModule } from "@nestjs/jwt";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";

@Module({
  imports: [
    PassportModule.register({ session: true }),
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET,
      signOptions: { expiresIn: "15m" },
    }),
  ],
  providers: [AuthService],
  controllers: [AuthController],
})
export class AuthModule {}
```

### Google Strategy (Nest provider)

```ts
import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-google-oauth20";
import { AuthService } from "../auth.service";

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor(private readonly authService: AuthService) {
    super({
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: `${process.env.BASE_URL}/auth/google/callback`,
      scope: ["email", "profile"],
      passReqToCallback: true,
    });
  }

  async validate(
    req: any,
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: Function,
  ) {
    const user = await this.authService.validateOAuthLogin(
      "google",
      profile,
      accessToken,
      refreshToken,
    );
    done(null, user);
  }
}
```

### AuthService (token generation)

```ts
import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}

  async generateTokens(user: any) {
    const payload = { sub: user.id, roles: user.roles };
    const accessToken = this.jwtService.sign(payload, { expiresIn: "15m" });
    const refreshToken = this.jwtService.sign(
      { sub: user.id },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: "30d" },
    );
    const hashed = await bcrypt.hash(refreshToken, 10);
    // store hashed in DB
    return { accessToken, refreshToken: hashed };
  }

  async validateOAuthLogin(
    provider: string,
    profile: any,
    accessToken: string,
    refreshToken: string,
  ) {
    // find or create user, link accounts, return user
  }
}
```

### Controllers & Guards

- Use controllers to expose `/auth/google` and `/auth/google/callback` routes
- Use `@UseGuards(AuthGuard('google'))` for route protection
- Implement `JwtAuthGuard` to protect API endpoints by verifying access tokens

### DTOs

- Create DTOs for user creation, linking requests, and token refresh requests.

## Prisma Example (schema excerpt)

```prisma
model User {
  id        String   @id @default(cuid())
  email     String   @unique
  name      String?
  providers Provider[]
  refreshTokens RefreshToken[]
}

model Provider {
  id        String @id @default(cuid())
  provider  String
  providerId String
  user      User   @relation(fields: [userId], references: [id])
  userId    String
}

model RefreshToken {
  id        String @id @default(cuid())
  tokenHash String
  user      User   @relation(fields: [userId], references: [id])
  userId    String
  revoked   Boolean @default(false)
  createdAt DateTime @default(now())
}
```

## Refresh Token Rotation & Revocation

- On refresh, create a new token and hash it in DB
- Mark previous token revoked
- If reuse of revoked token detected, revoke all sessions

## Logout Flow

- Endpoint to revoke refresh token and/or remove all user sessions

## Error Handling

- Use NestJS `ExceptionFilter` for structured errors
- Map OAuth errors to HTTP responses thoughtfully

## Validation & Security

- Validate `state`, redirect URIs, JWT claims (aud, iss, exp)
- Use `class-validator` for DTOs

## Testing Strategy

- Unit tests for `AuthService` token logic
- Integration tests with e2e module and mocked OAuth interactions

## Production Deployment

- Same production notes as Express, plus Nest-specific concerns: enable global validation pipe, set up health checks, use graceful shutdown to invalidate sessions on instance termination.

---

# Production Security Deep Dive (Guidelines)

## Secure Cookies

- `HttpOnly: true` prevents JavaScript access
- `Secure: true` ensures cookies sent only over HTTPS
- `SameSite=Lax` or `Strict` mitigates CSRF; for cross-site flows (third-party redirect), use `Lax` and `state` verification

## SameSite Settings

- `Strict`: blocks all third-party usage — safest but may break some flows
- `Lax`: good default for auth cookies while allowing top-level cross-site redirects

## HTTPS Only Cookies

- Enforce `secure` cookies and HSTS

## Refresh Token Hashing

- Never store refresh tokens in plaintext
- Hash tokens with bcrypt or argon2 and compare hashes

## Token Revocation

- Maintain revocation list in DB or Redis
- Add `tokenVersion` or `jti` to tokens to invalidate at issuance time

## CSRF Defense

- Use `state` param and same-site cookies
- For SPA, store refresh token in HttpOnly cookie and access token in memory

## Session Fixation Prevention

- Regenerate session ID after login

## Multi-device Login Handling

- Track sessions with `sessionId` and device metadata
- Provide endpoints to list and revoke sessions

## Redis Session Storage

- Use Redis for distributed session store to support horizontal scaling

## Rate Limiting

- Protect endpoints like `/auth` and `/token` with stricter rate limits

## Secrets Management

- Use cloud provider secret stores
- Do not check secrets into source control

## Logging and Monitoring

- Log login events, token refreshes, and revocations
- Avoid logging tokens or PII

## Horizontal Scaling

- Use sticky sessions OR shared session store (Redis) so multiple app instances can verify sessions

## OAuth Callback Security

- Verify `state`, `iss`, `aud` claims (OIDC), and timestamped tokens
- Reject unknown redirect URIs

## Open Redirect Prevention

- Keep an allowlist of redirect URIs; do not reflect arbitrary `redirect` query values

---

# Advanced Topics

## How FAANG Companies Structure Auth Systems

- Centralized authentication service (Auth Service) issuing short-lived tokens and managing sessions, coupled with an internal identity provider and audit logs
- Strong monitoring, anomaly detection, multi-factor authentication (MFA), and fine-grained RBAC

## Microservices Auth Architecture

- API Gateway performs token validation and routing
- Services trust gateway or perform local JWT validation
- Centralized revocation store (Redis)

## OAuth with Frontend SPA

- Use Authorization Code + PKCE
- Store refresh token in HttpOnly cookie, access token in memory

## Mobile OAuth Flow

- Use Authorization Code + PKCE
- Use platform secure storage (Keychain/Keystore) for tokens

## OAuth with API Gateway

- Gateway validates tokens, attaches identity to request context, enforces rate limits

## SSO Basics

- Single Sign-On: central IdP and SAML/OIDC integration across apps

## RBAC after OAuth login

- Map provider claims to roles in your app
- Use role service to fetch RBAC policies

## Multi-provider login strategy

- Normalize provider profiles to a common user model
- Allow linking providers with explicit consent

---

# Learning Aids

## Common Mistakes

- Storing refresh tokens in localStorage (vulnerable to XSS)
- Not validating `state` -> CSRF
- Using long-lived access tokens without revocation
- Leaking secrets in logs

## Troubleshooting

- Invalid redirect URI errors: check exact URI match in provider console
- Mismatched client secret: verify credentials and env vars
- Token signature verification fails: ensure correct public keys/algorithms

## Request / Response Examples

Exchange code for token (POST token endpoint):

```http
POST /oauth/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=AUTH_CODE&redirect_uri=https%3A%2F%2Fyourdomain.com%2Fauth%2Fcallback&client_id=...&client_secret=...
```

Response:

```json
{
  "access_token": "ey...",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "rt_...",
  "scope": "openid email profile"
}
```

## Flowcharts

Authorization Code flow above; Token lifecycle:

```mermaid
flowchart LR
  A[Client] --> B[Auth Server]
  B --> C[Access Token (short)]
  B --> D[Refresh Token (long)]
  C --> E[API]
  E -->|401| A
  A -->|use refresh| B
```

---

# Interview Questions

1. Explain Authorization Code flow and why it's secure.
2. What is PKCE and where is it used?
3. How do you implement refresh token rotation and why?
4. How to prevent open redirects and CSRF in OAuth flows?
5. Explain differences between JWT and opaque tokens and tradeoffs.

---

# Appendix: Minimal Express Example (complete quickstart)

See `src/` in this repo for a full example. Key files:

- `src/app.ts` — middleware and session setup
- `src/strategies/google.strategy.ts` — passport strategy
- `src/controllers/auth.controller.ts` — routes
- `src/utils/token.util.ts` — token signing & hashing

Run locally for development:

```bash
cp .env.example .env
# fill env
npm run dev
```

---

# Final Notes

This README gives a comprehensive, production-minded reference. For production deployments, complement this guide with provider documentation, a tested CI/CD pipeline, and threat modeling focused on your application's context.

If you want, I can:

- scaffold the example Express and Nest projects in this workspace
- add tests and CI config
- create Dockerfiles and Kubernetes manifests for production

---

# References & Further Reading

- OAuth 2.0 RFC: https://datatracker.ietf.org/doc/html/rfc6749
- PKCE RFC: https://datatracker.ietf.org/doc/html/rfc7636
- OpenID Connect: https://openid.net/connect/
- Passport.js docs: http://www.passportjs.org/
