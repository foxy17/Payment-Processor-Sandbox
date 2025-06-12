// Commands
import { 
  RegisterUserCommand, 
  RegisterUserResult, 
  handleRegisterUser 
} from './commands/registerUser';
import { 
  LoginUserCommand, 
  LoginUserResult, 
  handleLoginUser 
} from './commands/loginUser';
import { 
  RefreshTokenCommand, 
  RefreshTokenResult, 
  handleRefreshToken 
} from './commands/refreshToken';

export class AuthHandlers {
  async registerUser(command: RegisterUserCommand): Promise<RegisterUserResult> {
    return handleRegisterUser(command);
  }

  async loginUser(command: LoginUserCommand): Promise<LoginUserResult> {
    return handleLoginUser(command);
  }

  async refreshToken(command: RefreshTokenCommand): Promise<RefreshTokenResult> {
    return handleRefreshToken(command);
  }
} 