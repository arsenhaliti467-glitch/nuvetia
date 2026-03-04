// Test script to verify Prisma connection to Prisma.io database
import 'dotenv/config';
import prisma from './lib/prisma';

async function main() {
  console.log('Testing Prisma connection to Prisma.io database...');
  console.log('Database URL:', process.env.DATABASE_URL ? 'configured (hidden)' : 'NOT configured');
  
  try {
    await prisma.$connect();
    console.log('✅ Database connection successful!');
    
    // Try a simple query to verify the connection
    const userCount = await prisma.user.count();
    console.log('📊 Current number of users in database:', userCount);
    
    const productCount = await prisma.product.count();
    console.log('📊 Current number of products in database:', productCount);
    
    const orderCount = await prisma.order.count();
    console.log('📊 Current number of orders in database:', orderCount);
    
    console.log('\n✅ All queries successful - Prisma is fully connected to Prisma.io database!');
    
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
