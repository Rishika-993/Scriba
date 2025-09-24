import { db } from '@/db';
import { documents } from '@/db/schema';

async function main() {
    const sampleDocument = {
        ownerId: 1,
        title: 'Sample PDF',
        s3Key: 'samples/sample.pdf',
        s3Bucket: 'pdf-annotations-bucket',
        s3Etag: '"68b329da9893e34099c7d8ad5cb9c940"',
        pageCount: 15,
        createdAt: new Date().toISOString(),
    };

    const result = await db.insert(documents).values(sampleDocument);
    
    console.log('✅ Document seeder completed successfully');
    console.log(`📄 Inserted document ID: ${result.lastInsertRowid}`);
}

main().catch((error) => {
    console.error('❌ Seeder failed:', error);
});