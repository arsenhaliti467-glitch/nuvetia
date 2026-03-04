/**
 * Data Integrity Verification Script
 * 
 * This script queries the Prisma database to verify data integrity
 * by counting records in all tables and showing sample data.
 */

import { prismaClient } from '../lib/prisma';

interface TableCount {
  tableName: string;
  count: number;
}

async function getTableCounts(): Promise<TableCount[]> {
  const counts: TableCount[] = [];

  // Count all 14 tables
  const tables = [
    { name: 'users', model: prismaClient.user },
    { name: 'businesses', model: prismaClient.business },
    { name: 'brands', model: prismaClient.brand },
    { name: 'products', model: prismaClient.product },
    { name: 'product_images', model: prismaClient.productImage },
    { name: 'warehouses', model: prismaClient.warehouse },
    { name: 'stores', model: prismaClient.store },
    { name: 'inventory', model: prismaClient.inventory },
    { name: 'inventory_transactions', model: prismaClient.inventoryTransaction },
    { name: 'orders', model: prismaClient.order },
    { name: 'order_items', model: prismaClient.orderItem },
    { name: 'notifications', model: prismaClient.notification },
    { name: 'password_resets', model: prismaClient.passwordReset },
    { name: 'supplier_searches', model: prismaClient.supplierSearch },
  ];

  for (const table of tables) {
    try {
      const count = await table.model.count();
      counts.push({ tableName: table.name, count });
    } catch (error) {
      counts.push({ tableName: table.name, count: -1 });
      console.error(`Error counting ${table.name}:`, error);
    }
  }

  return counts;
}

async function getSampleData() {
  console.log('\n--- SAMPLE DATA ---');

  // Sample users
  const users = await prismaClient.user.findMany({
    take: 3,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
      createdAt: true
    }
  });
  console.log('\n📋 Users (sample):');
  console.table(users);

  // Sample businesses
  const businesses = await prismaClient.business.findMany({
    take: 3,
    select: {
      id: true,
      businessName: true,
      businessEmail: true,
      status: true,
      city: true,
      country: true,
      createdAt: true
    }
  });
  console.log('\n🏢 Businesses (sample):');
  console.table(businesses);

  // Sample brands
  const brands = await prismaClient.brand.findMany({
    take: 5,
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      createdAt: true
    }
  });
  console.log('\n🏷️ Brands (sample):');
  console.table(brands);

  // Sample products
  const products = await prismaClient.product.findMany({
    take: 5,
    select: {
      id: true,
      sku: true,
      name: true,
      brandId: true,
      basePrice: true,
      isActive: true,
      createdAt: true
    }
  });
  console.log('\n📦 Products (sample):');
  console.table(products);

  // Sample orders with order items
  const orders = await prismaClient.order.findMany({
    take: 3,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      totalAmount: true,
      customerEmail: true,
      createdAt: true
    }
  });
  console.log('\n🛒 Orders (sample):');
  console.table(orders);

  // Get order items for the sample orders
  if (orders.length > 0) {
    const orderIds = orders.map(o => o.id);
    const orderItems = await prismaClient.orderItem.findMany({
      where: { orderId: { in: orderIds } },
      take: 10,
      select: {
        id: true,
        orderId: true,
        productName: true,
        quantity: true,
        unitPrice: true,
        totalAmount: true
      }
    });
    console.log('\n📝 Order Items (sample):');
    console.table(orderItems);
  }

  // Sample warehouses
  const warehouses = await prismaClient.warehouse.findMany({
    take: 5,
    select: {
      id: true,
      name: true,
      code: true,
      city: true,
      country: true,
      isActive: true,
      isPrimary: true,
      createdAt: true
    }
  });
  console.log('\n🏭 Warehouses (sample):');
  console.table(warehouses);

  // Sample stores
  const stores = await prismaClient.store.findMany({
    take: 5,
    select: {
      id: true,
      name: true,
      code: true,
      warehouseId: true,
      city: true,
      country: true,
      isActive: true,
      createdAt: true
    }
  });
  console.log('\n🏪 Stores (sample):');
  console.table(stores);

  // Sample inventory
  const inventory = await prismaClient.inventory.findMany({
    take: 5,
    select: {
      id: true,
      productId: true,
      locationType: true,
      warehouseId: true,
      quantityAvailable: true,
      quantityReserved: true,
      quantityOnHand: true,
      status: true,
      lastUpdated: true
    }
  });
  console.log('\n📊 Inventory (sample):');
  console.table(inventory);

  // Sample notifications
  const notifications = await prismaClient.notification.findMany({
    take: 5,
    select: {
      id: true,
      userId: true,
      type: true,
      title: true,
      isRead: true,
      createdAt: true
    }
  });
  console.log('\n🔔 Notifications (sample):');
  console.table(notifications);
}

async function main() {
  console.log('🔍 DATABASE DATA INTEGRITY VERIFICATION');
  console.log('========================================\n');

  try {
    // Test connection first
    console.log('Testing database connection...');
    await prismaClient.$connect();
    console.log('✅ Database connected successfully!\n');

    // Get table counts
    console.log('📊 TABLE RECORD COUNTS');
    console.log('-----------------------');
    const counts = await getTableCounts();
    
    // Display counts in a formatted table
    console.log('\n');
    counts.forEach(({ tableName, count }) => {
      const formattedCount = count === -1 ? 'ERROR' : count.toLocaleString();
      const icon = count > 0 ? '✅' : count === 0 ? '⚠️' : '❌';
      console.log(`${icon} ${tableName.padEnd(25)}: ${formattedCount}`);
    });

    // Summary
    console.log('\n--- SUMMARY ---');
    const totalRecords = counts.reduce((sum, c) => sum + (c.count > 0 ? c.count : 0), 0);
    const populatedTables = counts.filter(c => c.count > 0).length;
    console.log(`Total populated tables: ${populatedTables}/${counts.length}`);
    console.log(`Total records across all tables: ${totalRecords.toLocaleString()}`);

    // Get sample data
    await getSampleData();

    console.log('\n✅ Data integrity verification complete!');

  } catch (error) {
    console.error('❌ Error during verification:', error);
    process.exit(1);
  } finally {
    await prismaClient.$disconnect();
  }
}

main();
