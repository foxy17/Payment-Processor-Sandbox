import jwt from 'jsonwebtoken';

export interface JwtPayload {
  sub: string; // user ID
  name: string;
  iat?: number;
  exp?: number;
}

export class JwtService {
  private static readonly secret = process.env.JWT_SECRET || 'dev_secret';
  private static readonly accessTokenExpiry = '1h';
  private static readonly refreshTokenExpiry = '7d';

  static generateAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, this.secret, {
      expiresIn: this.accessTokenExpiry,
    });
  }

  static generateRefreshToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, this.secret, {
      expiresIn: this.refreshTokenExpiry,
    });
  }

  static verifyToken(token: string): JwtPayload {
    return jwt.verify(token, this.secret) as JwtPayload;
  }

  static generateTokenPair(payload: Omit<JwtPayload, 'iat' | 'exp'>) {
    return {
      accessToken: this.generateAccessToken(payload),
      refreshToken: this.generateRefreshToken(payload),
    };
  }
} 