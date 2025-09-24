import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { annotations, documents, documentCollaborators, users } from '@/db/schema';
import { eq, and, or, desc, asc } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/auth';

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id || isNaN(parseInt(id))) {
      return NextResponse.json({ 
        error: 'Valid ID is required',
        code: 'INVALID_ID'
      }, { status: 400 });
    }

    const body = await request.json();
    
    // Security check: reject if userId or documentId provided in body
    if ('userId' in body || 'user_id' in body || 'documentId' in body || 'document_id' in body) {
      return NextResponse.json({ 
        error: 'User ID and document ID cannot be modified',
        code: 'FORBIDDEN_FIELD' 
      }, { status: 400 });
    }

    const updateData: any = {};
    
    // Validate optional fields
    if ('pageNumber' in body) {
      const pageNumber = parseInt(body.pageNumber);
      if (isNaN(pageNumber) || pageNumber < 1) {
        return NextResponse.json({ 
          error: 'Page number must be a positive integer',
          code: 'INVALID_PAGE_NUMBER'
        }, { status: 400 });
      }
      updateData.pageNumber = pageNumber;
    }
    
    if ('type' in body) {
      const validTypes = ['highlight', 'note', 'rect'];
      if (!validTypes.includes(body.type)) {
        return NextResponse.json({ 
          error: 'Type must be one of: highlight, note, rect',
          code: 'INVALID_TYPE'
        }, { status: 400 });
      }
      updateData.type = body.type;
    }
    
    if ('rect' in body) {
      if (typeof body.rect !== 'object' || body.rect === null) {
        return NextResponse.json({ 
          error: 'Rect must be a valid JSON object',
          code: 'INVALID_RECT'
        }, { status: 400 });
      }
      updateData.rect = body.rect;
    }
    
    if ('color' in body) {
      updateData.color = body.color;
    }
    
    if ('comment' in body) {
      updateData.comment = body.comment;
    }

    // Check if there are fields to update
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ 
        error: 'No valid fields provided for update',
        code: 'NO_UPDATE_FIELDS'
      }, { status: 400 });
    }

    // Get the annotation to check permissions
    const annotation = await db.select({
      annotation: annotations,
      document: documents
    })
    .from(annotations)
    .leftJoin(documents, eq(annotations.documentId, documents.id))
    .leftJoin(
      documentCollaborators,
      and(
        eq(annotations.documentId, documentCollaborators.documentId),
        eq(documentCollaborators.userId, user.id)
      )
    )
    .where(
      and(
        eq(annotations.id, parseInt(id)),
        or(
          eq(documents.ownerId, user.id),
          eq(documentCollaborators.userId, user.id)
        )
      )
    )
    .limit(1);

    if (annotation.length === 0) {
      return NextResponse.json({ 
        error: 'Annotation not found or access denied',
        code: 'NOT_FOUND'
      }, { status: 404 });
    }

    const ann = annotation[0].annotation;
    const doc = annotation[0].document;

    // Check if user owns the annotation
    if (ann.userId !== user.id) {
      return NextResponse.json({ 
        error: 'You can only edit your own annotations',
        code: 'NOT_OWNER'
      }, { status: 403 });
    }

    // Check if user has editor/owner access to document
    const hasEditorAccess = doc.ownerId === user.id || 
      (annotation[0].documentCollaborators && 
       ['owner', 'editor'].includes(annotation[0].documentCollaborators.role));

    if (!hasEditorAccess) {
      return NextResponse.json({ 
        error: 'Insufficient permissions to edit annotations on this document',
        code: 'INSUFFICIENT_PERMISSIONS'
      }, { status: 403 });
    }

    // Update the annotation
    updateData.updatedAt = new Date().toISOString();
    updateData.version = (ann.version || 1) + 1;

    const updated = await db
      .update(annotations)
      .set(updateData)
      .where(eq(annotations.id, parseInt(id)))
      .returning();

    if (updated.length === 0) {
      return NextResponse.json({ 
        error: 'Annotation not found',
        code: 'NOT_FOUND'
      }, { status: 404 });
    }

    return NextResponse.json(updated[0], { status: 200 });

  } catch (error) {
    console.error('PATCH annotation error:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id || isNaN(parseInt(id))) {
      return NextResponse.json({ 
        error: 'Valid ID is required',
        code: 'INVALID_ID'
      }, { status: 400 });
    }

    // Get the annotation to check permissions
    const annotation = await db.select({
      annotation: annotations,
      document: documents
    })
    .from(annotations)
    .leftJoin(documents, eq(annotations.documentId, documents.id))
    .leftJoin(
      documentCollaborators,
      and(
        eq(annotations.documentId, documentCollaborators.documentId),
        eq(documentCollaborators.userId, user.id)
      )
    )
    .where(
      and(
        eq(annotations.id, parseInt(id)),
        or(
          eq(documents.ownerId, user.id),
          eq(documentCollaborators.userId, user.id)
        )
      )
    )
    .limit(1);

    if (annotation.length === 0) {
      return NextResponse.json({ 
        error: 'Annotation not found or access denied',
        code: 'NOT_FOUND'
      }, { status: 404 });
    }

    const ann = annotation[0].annotation;
    const doc = annotation[0].document;

    // Check if user owns the annotation
    if (ann.userId !== user.id) {
      return NextResponse.json({ 
        error: 'You can only delete your own annotations',
        code: 'NOT_OWNER'
      }, { status: 403 });
    }

    // Check if user has editor/owner access to document
    const hasEditorAccess = doc.ownerId === user.id || 
      (annotation[0].documentCollaborators && 
       ['owner', 'editor'].includes(annotation[0].documentCollaborators.role));

    if (!hasEditorAccess) {
      return NextResponse.json({ 
        error: 'Insufficient permissions to delete annotations on this document',
        code: 'INSUFFICIENT_PERMISSIONS'
      }, { status: 403 });
    }

    // Delete the annotation
    const deleted = await db
      .delete(annotations)
      .where(eq(annotations.id, parseInt(id)))
      .returning();

    if (deleted.length === 0) {
      return NextResponse.json({ 
        error: 'Annotation not found',
        code: 'NOT_FOUND'
      }, { status: 404 });
    }

    return NextResponse.json({ 
      message: 'Annotation deleted successfully',
      id: parseInt(id),
      annotation: deleted[0]
    }, { status: 200 });

  } catch (error) {
    console.error('DELETE annotation error:', error);
    return NextResponse.json({ 
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }, { status: 500 });
  }
}