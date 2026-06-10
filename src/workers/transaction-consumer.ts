import amqplib, { ChannelModel, Channel } from 'amqplib';
import { PostgresTransactionRepository } from '../infrastructure/db/postgres.repository';

class TransactionConsumer {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private readonly queueName = 'txns.v1.main';
  private transactionRepo = new PostgresTransactionRepository();

  async connect(): Promise<void> {
    const amqpUrl = process.env.AMQP_URL || 'amqp://guest:guest@localhost:5672';
    
    try {
      this.connection = await amqplib.connect(amqpUrl);
      this.channel = await this.connection.createChannel();
      
      await this.channel?.prefetch(200);
      
      console.log('Transaction consumer connected to RabbitMQ');
    } catch (error) {
      console.error('Failed to connect transaction consumer to RabbitMQ:', error);
      throw error;
    }
  }

  async startConsuming(): Promise<void> {
    if (!this.channel) {
      await this.connect();
    }

    if (!this.channel) {
      throw new Error('RabbitMQ channel not available');
    }

    console.log('Starting to consume transactions...');

    await this.channel.consume(this.queueName, async (msg: any) => {
      if (!msg) return;

      try {
        const event = JSON.parse(msg.content.toString());
        console.log('Processing transaction:', event.fingerprint);

        if (event.forceFail === true && process.env.ENABLE_FORCE_FAIL === 'true') {
          throw new Error('Forced failure (dev fault injection)');
        }

        await this.transactionRepo.create({
          userId: event.userId,
          payee: event.payee,
          amount: event.amount,
          category: event.category,
          txnDate: new Date(event.date),
          isDeleted: false,
          version: 1,
          fingerprint: event.fingerprint,
        });

        this.channel!.ack(msg);
        console.log('Transaction processed successfully:', event.fingerprint);

      } catch (error: any) {
        console.error('Error processing transaction:', error);

        if (error.code === 'P2002' && error.meta?.target?.includes('fingerprint')) {
          console.log('Duplicate transaction ignored:', error.meta);
          this.channel!.ack(msg); 
        } else {
          console.log('Rejecting message to DLQ');
          this.channel!.nack(msg, false, false); 
        }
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

async function main() {
  const consumer = new TransactionConsumer();

  // Graceful shutdow
  process.on('SIGINT', async () => {
    console.log('Shutting down transaction consumer...');
    await consumer.close();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('Shutting down transaction consumer...');
    await consumer.close();
    process.exit(0);
  });

  try {
    await consumer.connect();
    await consumer.startConsuming();
    console.log('Transaction consumer is running. Press CTRL+C to stop.');
  } catch (error) {
    console.error('Failed to start transaction consumer:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}

export default TransactionConsumer; 