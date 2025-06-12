import amqplib, { ChannelModel, Channel } from 'amqplib';


export interface MessageHandler<T = unknown> {
  (message: T): Promise<void>;
}

export class RabbitConsumer {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  async connect(amqpUrl?: string): Promise<void> {
    const url = amqpUrl || process.env.AMQP_URL || 'amqp://guest:guest@localhost:5672';
    
    try {
      this.connection = await amqplib.connect(url);
      this.channel = await this.connection.createChannel();
      
      console.log('RabbitMQ consumer connected');
    } catch (error) {
      console.error('Failed to connect to RabbitMQ:', error);
      throw error;
    }
  }

  async consume<T = unknown>(
    queueName: string, 
    handler: MessageHandler<T>, 
    options: { prefetch?: number } = {}
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not available');
    }

    if (options.prefetch) {
      await this.channel.prefetch(options.prefetch);
    }

    await this.channel.consume(queueName, async (msg: amqplib.ConsumeMessage | null) => {
      if (!msg) return;

      try {
        const content = JSON.parse(msg.content.toString());
        await handler(content);
        this.channel!.ack(msg);
      } catch (error) {
        console.error('Error processing message:', error);
        this.channel!.nack(msg, false, false); // Send to DLQ
      }
    });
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