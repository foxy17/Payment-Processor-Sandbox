import amqplib, { ChannelModel, ConfirmChannel } from 'amqplib';

class RabbitPublisher {
  private connection: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;
  private connecting: Promise<void> | null = null;
  private readonly exchangeName = 'txns.v1.ex';

  async connect(): Promise<void> {
    if (this.connection && this.channel) return;

    // Coalesce concurrent callers onto a single connection attempt
    if (!this.connecting) {
      this.connecting = this.establishConnection().finally(() => {
        this.connecting = null;
      });
    }

    return this.connecting;
  }

  private async establishConnection(): Promise<void> {
    const amqpUrl = process.env.AMQP_URL || 'amqp://guest:guest@localhost:5672';

    try {
      const connection = await amqplib.connect(amqpUrl);

      // Without an error listener an emitted 'error' crashes the process;
      // 'close' always follows, so recovery is handled there.
      connection.on('error', (err: Error) => {
        console.error('RabbitMQ publisher connection error:', err.message);
      });
      connection.on('close', () => {
        if (this.connection === connection) {
          this.connection = null;
          this.channel = null;
          console.warn('RabbitMQ publisher connection closed; will reconnect on next publish');
        }
      });

      const channel = await connection.createConfirmChannel();
      channel.on('error', (err: Error) => {
        console.error('RabbitMQ publisher channel error:', err.message);
      });

      // Assert exchange exists
      await channel.assertExchange(this.exchangeName, 'direct', { durable: true });

      this.connection = connection;
      this.channel = channel;

      console.log('RabbitMQ publisher connected');
    } catch (error) {
      console.error('Failed to connect to RabbitMQ:', error);
      throw error;
    }
  }

  async publishTx(event: object): Promise<void> {
    try {
      await this.publishOnce(event);
    } catch (error) {
      // The cached channel can be stale after a broker restart — drop it,
      // reconnect, and retry once before surfacing the failure.
      console.error('Publish failed, reconnecting and retrying once:', error);
      this.connection = null;
      this.channel = null;

      try {
        await this.publishOnce(event);
      } catch (retryError) {
        console.error('Failed to publish transaction:', retryError);
        throw retryError;
      }
    }
  }

  private async publishOnce(event: object): Promise<void> {
    if (!this.channel) {
      await this.connect();
    }

    if (!this.channel) {
      throw new Error('RabbitMQ channel not available');
    }

    this.channel.publish(
      this.exchangeName,
      'txns.v1',
      Buffer.from(JSON.stringify(event)),
      { persistent: true }
    );

    await this.channel.waitForConfirms();
  }

  async close(): Promise<void> {
    if (this.channel) {
      await this.channel.close();
      this.channel = null;
    }
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
    }
  }
}

const publisher = new RabbitPublisher();

publisher.connect().catch(console.error);

process.on('beforeExit', async () => {
  await publisher.close();
});

export const publishTx = publisher.publishTx.bind(publisher);
export default publisher;
