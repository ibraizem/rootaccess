import { Redis } from 'ioredis';

// Create a mock Redis implementation for testing environments
class MockRedis {
  private data: Map<string, any> = new Map();

  async get(key: string) {
    return this.data.get(key);
  }

  async set(key: string, value: any) {
    this.data.set(key, value);
    return 'OK';
  }

  async del(key: string) {
    this.data.delete(key);
    return 1;
  }

  // Add other Redis methods as needed for your tests
}

// Normalize REDIS_URL: http:// is invalid for ioredis, convert to redis://
const rawUrl = process.env.REDIS_URL;
const redisUrl = rawUrl?.replace(/^http:/i, 'redis:');

// Use real Redis if REDIS_URL is defined, otherwise use MockRedis
export const ioRedis = redisUrl
  ? new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      connectTimeout: 10000,
    })
  : (new MockRedis() as unknown as Redis); // Type cast to Redis to maintain interface compatibility
