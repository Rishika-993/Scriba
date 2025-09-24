import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { documents } from '@/db/schema';
import { eq, and, like } from 'drizzle-orm';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';

const createDocumentSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  s3_key: z.string().min(1, 'S3 key is required'),
  s3_bucket: z.string().min(1, 'S3 bucket is required'),
  s3_etag: z.string().optional(),
  page_count: z.number().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const searchParams = request.nextUrl.searchParams;
    const limit = Math.min(parseInt(searchParams.get('limit') || '10'), 100);
    const offset = parseInt(searchParams.get('offset') || '0');
    const search = searchParams.get('search');

    let query = db.select()
      .from(documents)
      .where(eq(documents.ownerId, user.id));

    if (search) {
      query = db.select()
        .from(documents)
        .where(and(
          eq(documents.ownerId, user.id),
          like(documents.title, `%${search}%`)
        ));
    }

    const results = await query.limit(limit).offset(offset);

    return NextResponse.json(results);
  } catch (error) {
    console.error('GET documents error:', error);
    return NextResponse.json({ 
      error: 'Internal server error: ' + error 
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const body = await request.json();

    // SECURITY: Check for forbidden fields
    if ('ownerId' in body || 'owner_id' in body || 'userId' in body || 'user_id' in body) {
      return NextResponse.json({ 
        error: "User ID cannot be provided in request body",
        code: "USER_ID_NOT_ALLOWED" 
      }, { status: 400 });
    }

    const validation = createDocumentSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json({ 
        error: 'Validation failed',
        details: validation.error.errors 
      }, { status: 400 });
    }

    const newDocument = await db.insert(documents)
      .values({
        ownerId: user.id,
        title: validation.data.title,
        s3Key: validation.data.s3_key,
        s3Bucket: validation.data.s3_bucket,
        s3Etag: validation.data.s3_etag || null,
        pageCount: validation.data.page_count || 0,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return NextResponse.json(newDocument[0], { status: 201 });
  } catch (error) {
    console.error('POST document error:', error);
    return NextResponse.json({ 
      error: 'Internal server error: ' + error 
    }, { status: 500 });
  }
}