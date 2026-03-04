import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const { Pool } = pg;

// PrismaClient is attached by Prisma to the `global` object in development
// to prevent exhausting your database connection limit during development
const globalForPrisma = globalThis as unknown as {
  prismaClient: PrismaClient | undefined;
};

// Create the connection pool - load DATABASE_URL from env
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is not set');
}

const pool = new Pool({ 
  connectionString,
  ssl: {
    rejectUnauthorized: false
  }
});

// Create the Prisma adapter
const adapter = new PrismaPg(pool);

// Create the Prisma Client instance with the adapter
export const prismaClient = globalForPrisma.prismaClient !== undefined 
  ? globalForPrisma.prismaClient 
  : new PrismaClient({ 
      adapter,
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaClient = prismaClient;
}

// Export a helper function to check the database connection
export async function testConnection(): Promise<boolean> {
  try {
    await prismaClient.$connect();
    console.log('✅ Database connection successful!');
    return true;
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    return false;
  } finally {
    await prismaClient.$disconnect();
  }
}

// Export default for convenience
export default prismaClient;
