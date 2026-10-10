import { Injectable } from "@nestjs/common";
import * as crypto from "crypto";
import * as bcrypt from "bcrypt";
import * as jwt from "jsonwebtoken";

const ALGORITHM = "aes-256-cbc";
const ENCRYPTION_KEY =
  process.env.SOCIAL_ENCRYPTION_KEY ||
  process.env.JWT_SECRET ||
  "default-social-encryption-key-32chars!";
const JWT_SECRET =
  process.env.SOCIAL_JWT_SECRET ||
  process.env.JWT_SECRET ||
  "default-social-jwt-secret";

function getKey(): Buffer {
  return crypto.scryptSync(ENCRYPTION_KEY, "salt", 32);
}

function getIv(): Buffer {
  return crypto.randomBytes(16);
}

@Injectable()
export class AuthService {
  static fixedEncryption(plaintext: string): string {
    const key = getKey();
    const iv = getIv();
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(plaintext, "utf8", "hex");
    encrypted += cipher.final("hex");
    return `${iv.toString("hex")}:${encrypted}`;
  }

  static fixedDecryption(ciphertext: string): string {
    const key = getKey();
    const [ivHex, encrypted] = ciphertext.split(":");
    const iv = Buffer.from(ivHex, "hex");
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  }

  static signJWT(payload: Record<string, unknown>): string {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
  }

  static verifyJWT(token: string): Record<string, unknown> {
    return jwt.verify(token, JWT_SECRET) as Record<string, unknown>;
  }

  static async hashPassword(plaintext: string): Promise<string> {
    return bcrypt.hash(plaintext, 10);
  }

  getOrgFromCookie(orgToken: string): {
    id: string;
    orgId: string;
    role: 'USER' | 'ADMIN';
  } | null {
    try {
      const payload = AuthService.verifyJWT(orgToken) as {
        id?: string;
        orgId?: string;
        role?: 'USER' | 'ADMIN';
      };
      if (payload.id && payload.orgId && payload.role) {
        return {
          id: payload.id,
          orgId: payload.orgId,
          role: payload.role,
        };
      }
      return null;
    } catch {
      return null;
    }
  }
}
