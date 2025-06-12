import { PasswordService } from '../../../infrastructure/auth/password.service';
import { JwtService } from '../../../infrastructure/auth/jwt.service';
import prisma from '../../../infrastructure/db/prismaClient';

export interface RegisterUserCommand {
  name: string;
  password: string;
}

export interface RegisterUserResult {
  message: string;
  user: {
    id: string;
    name: string;
  };
  accessToken: string;
  refreshToken: string;
}

export async function handleRegisterUser(command: RegisterUserCommand): Promise<RegisterUserResult> {
  const { name, password } = command;

  const existingUser = await prisma.user.findUnique({
    where: { name },
  });

  if (existingUser) {
    throw new Error('User already exists');
  }

  const hashedPassword = await PasswordService.hash(password);
  const user = await prisma.user.create({
    data: {
      name,
      password: hashedPassword,
    },
  });

  const tokens = JwtService.generateTokenPair({
    sub: user.id,
    name: user.name,
  });

  return {
    message: 'User created successfully',
    user: {
      id: user.id,
      name: user.name,
    },
    ...tokens,
  };
} 