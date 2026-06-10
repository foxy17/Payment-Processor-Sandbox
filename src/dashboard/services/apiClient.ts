import { config } from '../config';

export interface SubmitItem {
  payee: string;
  amount: number;
  category?: string;
  date: string;
  forceFail?: boolean;
}

export interface SubmitResult {
  accepted: string[];
}

/**
 * Talks to the sandbox API on behalf of the dashboard, so the browser never
 * deals with JWTs. Provisions a demo user on first use and re-logs-in when
 * the access token expires.
 */
class ApiClient {
  private accessToken: string | null = null;

  private async authenticate(): Promise<void> {
    const body = JSON.stringify(config.demoUser);
    const headers = { 'content-type': 'application/json' };

    const registerRes = await fetch(`${config.apiUrl}/api/auth/register`, {
      method: 'POST',
      headers,
      body,
    });

    if (registerRes.ok) {
      const data = (await registerRes.json()) as { accessToken: string };
      this.accessToken = data.accessToken;
      return;
    }

    if (registerRes.status !== 409) {
      throw new Error(`Demo user registration failed: ${registerRes.status} ${await registerRes.text()}`);
    }

    const loginRes = await fetch(`${config.apiUrl}/api/auth/login`, {
      method: 'POST',
      headers,
      body,
    });

    if (!loginRes.ok) {
      throw new Error(`Demo user login failed: ${loginRes.status} ${await loginRes.text()}`);
    }

    const data = (await loginRes.json()) as { accessToken: string };
    this.accessToken = data.accessToken;
  }

  async submit(transactions: SubmitItem[], idempotencyKey: string): Promise<SubmitResult> {
    if (!this.accessToken) {
      await this.authenticate();
    }

    const doPost = () =>
      fetch(`${config.apiUrl}/api/transactions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.accessToken}`,
          'x-idempotency-key': idempotencyKey,
        },
        body: JSON.stringify(transactions),
      });

    let res = await doPost();

    if (res.status === 401) {
      await this.authenticate();
      res = await doPost();
    }

    if (res.status !== 202) {
      throw new Error(`Transaction submit failed: ${res.status} ${await res.text()}`);
    }

    return (await res.json()) as SubmitResult;
  }

  async isReachable(): Promise<boolean> {
    try {
      const res = await fetch(`${config.apiUrl}/health`);
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const apiClient = new ApiClient();
