import { db } from '@/db';
import { users } from '@/db/schema';
import bcrypt from 'bcrypt';

async function main() {
    const passwordHash = bcrypt.hashSync('password123', 10);
    
    const testUser = [
        {
            email: 'test@example.com',
            passwordHash: passwordHash,
            createdAt: new Date().toISOString(),
        }
    ];

    await db.insert(users).values(testUser);
    
    console.log('✅ Users seeder completed successfully');
}

main().catch((error) => {
    console.error('❌ Seeder failed:', error);
});