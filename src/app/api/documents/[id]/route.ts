import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { documents } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/auth';

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { id } = params;
    
    if (!id || isNaN(parseInt(id))) {
      return NextResponse.json({ 
        error: 'Valid ID is required',
        code: 'INVALID_ID'
      }, { status: 400 });
    }

    // Get document only if owned by user
    const document = await db.select()
      .from(documents)
      .where(and(
        eq(documents.id, parseInt(id)),
        eq(documents.ownerId, user.id)
      ))
      .limit(1);

    if (document.length === 0) {
      return NextResponse.json({ 
        error: 'Document not found or access denied',
        code: 'NOT_FOUND'
      }, { status: 404 });
    }

    return NextResponse.json(document[0]);
  } catch (error) {
    console.error('GET document error:', error);
    return NextResponse.json({ 
      error: 'Internal server error: ' + error 
    }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { id } = params;
    
    if (!id || isNaN(parseInt(id))) {
      return NextResponse.json({ 
        error: 'Valid ID is required',
        code: 'INVALID_ID'
      }, { status: 400 });
    }

    // Delete document only if owned by user
    const deleted = await db.delete(documents)
      .where(and(
        eq(documents.id, parseInt(id)),
        eq(documents.ownerId, user.id)
      ))
      .returning();

    if (deleted.length === 0) {
      return NextResponse.json({ 
        error: 'Document not found or access denied',
        code: 'NOT_FOUND'
      }, { status: 404 });
    }

    return NextResponse.json({ 
      message: 'Document deleted successfully',
      id: parseInt(id),
      document: deleted[0]
    });
  } catch (error) {
    console.error('DELETE document error:', error);
    return NextResponse.json({ 
      error: 'Internal server error: ' + error 
    }, { status: 500 });
  }
}