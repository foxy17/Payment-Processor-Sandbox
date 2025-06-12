import amqplib, { ChannelModel, ConfirmChannel } from 'amqplib';

class RabbitPublisher {
  private connection: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;
  private readonly exchangeName = 'txns.v1.ex';

  async connect(): Promise<void> {
    if (this.connection && this.channel) return;

    const amqpUrl = process.env.AMQP_URL || 'amqp://guest:guest@localhost:5672';
    
    try {
      this.connection = await amqplib.connect(amqpUrl);
      this.channel = await this.connection.createConfirmChannel();
      
      // Assert exchange exists
      await this.channel.assertExchange(this.exchangeName, 'direct', { durable: true });
      
      console.log('RabbitMQ publisher connected');
    } catch (error) {
      console.error('Failed to connect to RabbitMQ:', error);
      throw error;
    }
  }

  async publishTx(event: object): Promise<void> {
    if (!this.channel) {
      await this.connect();
    }

    if (!this.channel) {
      throw new Error('RabbitMQ channel not available');
    }

    try {
      this.channel.publish(
        this.exchangeName,
        'txns.v1',
        Buffer.from(JSON.stringify(event)),
        { persistent: true }
      );
      
      await this.channel.waitForConfirms();
    } catch (error) {
      console.error('Failed to publish transaction:', error);
      throw error;
    }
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