import { PasswordService } from '../../../infrastructure/auth/password.service';
import { JwtService } from '../../../infrastructure/auth/jwt.service';
import prisma from '../../../infrastructure/db/prismaClient';

export interface LoginUserCommand {
  name: string;
  password: string;
}

export interface LoginUserResult {
  message: string;
  user: {
    id: string;
    name: string;
  };
  accessToken: string;
  refreshToken: string;
}

export async function handleLoginUser(command: LoginUserCommand): Promise<LoginUserResult> {
  const { name, password } = command;

  const user = await prisma.user.findUnique({
    where: { name },
  });

  if (!user) {
    throw new Error('Invalid credentials');
  }

  const isValidPassword = await PasswordService.verify(user.password, password);
  if (!isValidPassword) {
    throw new Error('Invalid credentials');
  }

  const tokens = JwtService.generateTokenPair({
    sub: user.id,
    name: user.name,
  });

  return {
    message: 'Login successful',
    user: {
      id: user.id,
      name: user.name,
    },
    ...tokens,
  };
} 