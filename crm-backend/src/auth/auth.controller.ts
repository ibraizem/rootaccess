import { All, Controller, Inject, Req, Res } from "@nestjs/common";
import { toNodeHandler } from "better-auth/node";
import { AUTH_PROVIDER } from "./auth.provider";
import type { Auth } from "better-auth";

@Controller("auth")
export class AuthController {
  constructor(@Inject(AUTH_PROVIDER) private readonly authService: Auth) { }

  @All("*")
  async handleAuth(@Req() req: any, @Res() res: any) {
    return toNodeHandler(this.authService)(req, res);
  }
}
