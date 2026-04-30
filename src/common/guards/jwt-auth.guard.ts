import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const auth = req.headers["authorization"];
    if (!auth) throw new UnauthorizedException("Missing authorization");
    const parts = auth.split(" ");
    if (parts.length !== 2)
      throw new UnauthorizedException("Bad authorization header");
    const token = parts[1];
    try {
      const payload = this.jwtService.verify(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
      req.user = { id: payload.sub, roles: payload.roles };
      return true;
    } catch (err) {
      throw new UnauthorizedException("Invalid token");
    }
  }
}
