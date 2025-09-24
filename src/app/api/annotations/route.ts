import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { annotations, documents, documentCollaborators, users } from '@/db/schema';
import { eq, and, or, inArray, desc, asc, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';

const annotationTypeSchema = z.enum(['highlight', 'note', 'rect']);

const createAnnotationSchema = z.object({
  documentId: z.number().int().positive(),
  pageNumber: z.number().int().min(1),
  type: annotationTypeSchema,
  rect: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number()
  }).optional(),
  color: z.string().max(16).optional(),
  comment: z.string().optional()
});

async function checkDocumentAccess(userId: number, documentId: number): Promise<{ hasAccess: boolean; role?: 'owner' | 'editor' | 'viewer' }> {
  try {
    // Check if user is owner
    const document = await db.select()
      .from(documents)
      .where(eq(documents.id, documentId))
      .limit(1);
    
    if (document.length > 0 && document[0].ownerId === userId) {
      return { hasAccess: true, role: 'owner' };
    }

    // Check if user is collaborator
    const collaborator = await db.select()
      .from(documentCollaborators)
      .where(and(
        eq(documentCollaborators.documentId, documentId),
        eq(documentCollaborators.userId, userId)
      ))
      .limit(1);

    if (collaborator.length > 0) {
      return { hasAccess: true, role: collaborator[0].role as 'owner' | 'editor' | 'viewer' };
    }

    return { hasAccess: false };
  } catch (error) {
    console.error('Error checking document access:', error);
    return { hasAccess: false };
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const documentId = searchParams.get('document_id');

    if (!documentId || isNaN(parseInt(documentId))) {
      return NextResponse.json({ 
        error: 'Valid document_id query parameter is required',
        code: 'INVALID_DOCUMENT_ID'
      }, { status: 400 });
    }

    const docId = parseInt(documentId);

    // Check document access
    const access = await checkDocumentAccess(user.id, docId);
    if (!access.hasAccess) {
      return NextResponse.json({ error: 'Document not found or access denied' }, { status: 404 });
    }

    // Get annotations for the document
    const documentAnnotations = await db.select()
      .from(annotations)
      .where(eq(annotations.documentId, docId))
      .orderBy(desc(annotations.createdAt));

    return NextResponse.json(documentAnnotations);
  } catch (error) {
    console.error('GET annotations error:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await request.json();

    // Security check: reject if userId provided in body
    if ('userId' in body || 'user_id' in body || 'authorId' in body) {
      return NextResponse.json({ 
        error: "User ID cannot be provided in request body",
        code: "USER_ID_NOT_ALLOWED" 
      }, { status: 400 });
    }

    // Validate input
    const validationResult = createAnnotationSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json({ 
        error: 'Validation failed',
        details: validationResult.error.errors,
        code: 'VALIDATION_ERROR'
      }, { status: 400 });
    }

    const { documentId, pageNumber, type, rect, color, comment } = validationResult.data;

    // Check document access
    const access = await checkDocumentAccess(user.id, documentId);
    if (!access.hasAccess) {
      return NextResponse.json({ error: 'Document not found or access denied' }, { status: 404 });
    }

    // Check permissions (only owners and editors can create)
    if (access.role === 'viewer') {
      return NextResponse.json({ 
        error: 'Insufficient permissions. Only owners and editors can create annotations.',
        code: 'INSUFFICIENT_PERMISSIONS'
      }, { status: 403 });
    }

    // Create annotation
    const newAnnotation = await db.insert(annotations)
      .values({
        documentId,
        userId: user.id, // From session, never from request
        pageNumber,
        type,
        rect: rect ? JSON.stringify(rect) : null,
        color,
        comment,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: 1
      })
      .returning();

    return NextResponse.json(newAnnotation[0], { status: 201 });
  } catch (error) {
    console.error('POST annotation error:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }, { status: 500 });
  }
}