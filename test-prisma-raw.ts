// Simple test to verify database connectivity using raw pg
import 'dotenv/config';
import pg from 'pg';
const { Pool } = pg;

async function main() {
  console.log('Testing raw PostgreSQL connection...');
  
  const connectionString = process.env.DATABASE_URL;
  console.log('Connection string present:', !!connectionString);
  console.log('DATABASE_URL value:', connectionString ? 'yes (hidden)' : 'NO');
  
  if (!connectionString) {
    console.error('❌ DATABASE_URL not set!');
    process.exit(1);
  }
  
  const pool = new Pool({ 
    connectionString,
    ssl: {
      rejectUnauthorized: false
    }
  });
  
  try {
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful!');
    console.log('Current time from database:', result.rows[0]);
    
    // Check if tables exist
    const tablesResult = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
    `);
    
    console.log('\n📊 Tables in database:');
    if (tablesResult.rows.length > 0) {
      tablesResult.rows.forEach(row => {
        console.log('  -', row.table_name);
      });
    } else {
      console.log('  (no tables found)');
    }
    
    console.log('\n✅ Raw PostgreSQL connection works!');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
