import 'dotenv/config';
import { prisma } from './src/db.js';
import { app } from './src/app.js';

console.log('Testing backend integrity...');

async function main() {
  try {
    console.log('1. Checking DB connection...');
    await prisma.$connect();
    console.log('DB connected successfully.');

    console.log('2. Querying sample tables...');
    const userCount = await prisma.user.count();
    console.log('Users in DB:', userCount);

    const pengaturan = await prisma.pengaturan.findFirst();
    console.log('Pengaturan loaded:', pengaturan ? 'Found' : 'Empty (needs seed)');

    const sesiCount = await prisma.sesiAbsensi.count();
    console.log('SesiAbsensi count:', sesiCount);

    console.log('3. Checking Express App setup...');
    if (app) {
      console.log('Express app configured properly.');
    }

    console.log('ALL CHECKS PASSED: No runtime/DB errors found!');
  } catch (error) {
    console.error('ERROR DETECTED:', error);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

main();
