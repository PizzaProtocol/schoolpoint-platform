import { authStorageService } from '../../services/auth';

interface TokenInfo {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

class TokenManager {
  private currentToken: TokenInfo | null = null;

  setToken(token: TokenInfo): void {
    this.currentToken = token;
    authStorageService.saveAccessToken(token.accessToken);
  }

  getAccessToken(): string | null {
    return authStorageService.getAccessToken();
  }

  clearToken(): void {
    this.currentToken = null;
    authStorageService.clearToken();
  }

  hasToken(): boolean {
    return !!this.getAccessToken();
  }

  getTokenInfo(): TokenInfo | null {
    return this.currentToken;
  }
}

export const tokenManager = new TokenManager();
