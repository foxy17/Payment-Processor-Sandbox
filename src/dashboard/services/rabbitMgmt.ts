import { config } from '../config';

export interface QueueStats {
  messagesReady: number;
  messagesUnacked: number;
  messagesTotal: number;
}

export interface DlqMessage {
  fingerprint: string | null;
  reason: 'rejected' | 'expired' | 'unknown';
}

/**
 * Thin client for the RabbitMQ Management HTTP API (port 15672).
 * Used for queue depth stats and non-destructive DLQ inspection.
 */
class RabbitMgmtClient {
  private authHeader = 'Basic ' + Buffer.from(`${config.rabbitMgmtUser}:${config.rabbitMgmtPass}`).toString('base64');

  private async request(method: string, path: string, body?: object): Promise<Response> {
    return fetch(`${config.rabbitMgmtUrl}${path}`, {
      method,
      headers: {
        authorization: this.authHeader,
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async getQueue(name: string): Promise<QueueStats> {
    const res = await this.request('GET', `/api/queues/%2F/${encodeURIComponent(name)}`);
    if (!res.ok) {
      throw new Error(`Queue stats failed for ${name}: ${res.status}`);
    }
    const data = (await res.json()) as {
      messages_ready?: number;
      messages_unacknowledged?: number;
      messages?: number;
    };
    return {
      messagesReady: data.messages_ready ?? 0,
      messagesUnacked: data.messages_unacknowledged ?? 0,
      messagesTotal: data.messages ?? 0,
    };
  }

  /**
   * Reads up to `count` messages from the DLQ without consuming them
   * (ack_requeue_true puts them back). Safe here because txns.v1.dl is a
   * classic queue; do not use this on the quorum main queue.
   */
  async peekDlq(count = 50): Promise<DlqMessage[]> {
    const res = await this.request('POST', `/api/queues/%2F/${encodeURIComponent(config.dlQueue)}/get`, {
      count,
      ackmode: 'ack_requeue_true',
      encoding: 'auto',
    });
    if (!res.ok) {
      throw new Error(`DLQ peek failed: ${res.status}`);
    }

    const messages = (await res.json()) as Array<{
      payload: string;
      properties?: { headers?: { 'x-death'?: Array<{ reason?: string }> } };
    }>;

    return messages.map((msg) => {
      let fingerprint: string | null = null;
      try {
        fingerprint = JSON.parse(msg.payload).fingerprint ?? null;
      } catch {
        // non-JSON payload; leave fingerprint null
      }

      const deathReason = msg.properties?.headers?.['x-death']?.[0]?.reason;
      const reason: DlqMessage['reason'] =
        deathReason === 'rejected' ? 'rejected' : deathReason === 'expired' ? 'expired' : 'unknown';

      return { fingerprint, reason };
    });
  }

  async purgeDlq(): Promise<void> {
    const res = await this.request('DELETE', `/api/queues/%2F/${encodeURIComponent(config.dlQueue)}/contents`);
    if (!res.ok && res.status !== 404) {
      throw new Error(`DLQ purge failed: ${res.status}`);
    }
  }

  async isReachable(): Promise<boolean> {
    try {
      const res = await this.request('GET', '/api/overview');
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const rabbitMgmt = new RabbitMgmtClient();
