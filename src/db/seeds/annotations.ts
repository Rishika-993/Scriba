import { db } from '@/db';
import { annotations } from '@/db/schema';

async function main() {
    const sampleAnnotations = [
        {
            documentId: 1,
            userId: 1,
            pageNumber: 1,
            type: 'highlight' as const,
            rect: { x: 100, y: 200, width: 250, height: 18 },
            color: '#ffff00',
            comment: 'Important point',
            createdAt: new Date('2024-01-15T10:30:00').toISOString(),
            updatedAt: new Date('2024-01-15T10:30:00').toISOString(),
            version: 1,
        },
        {
            documentId: 1,
            userId: 1,
            pageNumber: 1,
            type: 'highlight' as const,
            rect: { x: 75, y: 340, width: 180, height: 18 },
            color: '#ff9800',
            comment: null,
            createdAt: new Date('2024-01-15T10:32:00').toISOString(),
            updatedAt: new Date('2024-01-15T10:32:00').toISOString(),
            version: 1,
        },
        {
            documentId: 1,
            userId: 1,
            pageNumber: 1,
            type: 'highlight' as const,
            rect: { x: 120, y: 480, width: 300, height: 18 },
            color: '#4caf50',
            comment: 'Key concept',
            createdAt: new Date('2024-01-15T10:35:00').toISOString(),
            updatedAt: new Date('2024-01-15T10:35:00').toISOString(),
            version: 1,
        },
        {
            documentId: 1,
            userId: 1,
            pageNumber: 1,
            type: 'highlight' as const,
            rect: { x: 85, y: 620, width: 220, height: 18 },
            color: '#ffff00',
            comment: null,
            createdAt: new Date('2024-01-15T10:38:00').toISOString(),
            updatedAt: new Date('2024-01-15T10:38:00').toISOString(),
            version: 1,
        },
        {
            documentId: 1,
            userId: 1,
            pageNumber: 1,
            type: 'highlight' as const,
            rect: { x: 95, y: 760, width: 275, height: 18 },
            color: '#ff9800',
            comment: 'Review this section',
            createdAt: new Date('2024-01-15T10:42:00').toISOString(),
            updatedAt: new Date('2024-01-15T10:42:00').toISOString(),
            version: 1,
        }
    ];

    await db.insert(annotations).values(sampleAnnotations);
    
    console.log('✅ Annotations seeder completed successfully');
}

main().catch((error) => {
    console.error('❌ Seeder failed:', error);
});