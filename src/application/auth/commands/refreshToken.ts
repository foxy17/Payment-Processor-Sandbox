import { JwtService } from '../../../infrastructure/auth/jwt.service';

export interface RefreshTokenCommand {
  refreshToken: string;
}

export interface RefreshTokenResult {
  accessToken: string;
}

export async function handleRefreshToken(command: RefreshTokenCommand): Promise<RefreshTokenResult> {
  const { refreshToken } = command;

  if (!refreshToken) {
    throw new Error('Refresh token required');
  }

  const payload = JwtService.verifyToken(refreshToken);
  
  const newAccessToken = JwtService.generateAccessToken({
    sub: payload.sub,
    name: payload.name,
  });

  return {
    accessToken: newAccessToken,
  };
} 