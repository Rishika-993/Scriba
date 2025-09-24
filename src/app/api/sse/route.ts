import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { documents, documentCollaborators, annotationEvents, users } from '@/db/schema';
import { eq, and, or } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/auth';

// In-memory pub/sub system
const documentChannels = new Map<number, Set<ReadableStreamDefaultController>>();

export function publishEvent(documentId: number, event: any) {
  const clients = documentChannels.get(documentId);
  if (!clients || clients.size === 0) return;
  
  const message = `data: ${JSON.stringify({
    type: 'annotation_event',
    payload: event
  })}\n\n`;
  
  clients.forEach(controller => {
    try {
      controller.enqueue(new TextEncoder().encode(message));
    } catch (error) {
      // Client disconnected, will be cleaned up on next heartbeat
    }
  });
}

async function hasDocumentAccess(userId: number, documentId: number): Promise<boolean> {
  // Check if user is the owner
  const ownerCheck = await db.select()
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.ownerId, userId)))
    .limit(1);
  
  if (ownerCheck.length > 0) return true;
  
  // Check if user is a collaborator
  const collaboratorCheck = await db.select()
    .from(documentCollaborators)
    .where(and(eq(documentCollaborators.documentId, documentId), eq(documentCollaborators.userId, userId)))
    .limit(1);
  
  return collaboratorCheck.length > 0;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  
  const searchParams = request.nextUrl.searchParams;
  const documentId = searchParams.get('document_id');
  
  if (!documentId || isNaN(parseInt(documentId))) {
    return NextResponse.json({ 
      error: "Valid document_id parameter is required",
      code: "INVALID_DOCUMENT_ID" 
    }, { status: 400 });
  }
  
  const docId = parseInt(documentId);
  
  // Verify document exists and user has access
  const hasAccess = await hasDocumentAccess(user.id, docId);
  if (!hasAccess) {
    return NextResponse.json({ error: 'Document not found or no access' }, { status: 404 });
  }
  
  const stream = new ReadableStream({
    start(controller) {
      // Add client to the document channel
      if (!documentChannels.has(docId)) {
        documentChannels.set(docId, new Set());
      }
      documentChannels.get(docId)!.add(controller);
      
      // Send initial connection message
      const initMessage = `data: ${JSON.stringify({
        type: 'connected',
        payload: { documentId: docId, timestamp: new Date().toISOString() }
      })}\n\n`;
      controller.enqueue(new TextEncoder().encode(initMessage));
      
      // Send heartbeat every 30 seconds
      const heartbeatInterval = setInterval(() => {
        try {
          const heartbeat = `data: ${JSON.stringify({
            type: 'heartbeat',
            payload: { timestamp: new Date().toISOString() }
          })}\n\n`;
          controller.enqueue(new TextEncoder().encode(heartbeat));
        } catch (error) {
          clearInterval(heartbeatInterval);
          // Clean up on error
          const clients = documentChannels.get(docId);
          if (clients) {
            clients.delete(controller);
            if (clients.size === 0) {
              documentChannels.delete(docId);
            }
          }
        }
      }, 30000);
      
      // Clean up function
      const cleanup = () => {
        clearInterval(heartbeatInterval);
        const clients = documentChannels.get(docId);
        if (clients) {
          clients.delete(controller);
          if (clients.size === 0) {
            documentChannels.delete(docId);
          }
        }
      };
      
      // Handle client disconnect
      request.signal.addEventListener('abort', cleanup);
    },
    cancel() {
      // Clean up when stream is cancelled
      const clients = documentChannels.get(docId);
      if (clients) {
        clients.forEach((clientController, clientControllerRef) => {
          if (clientController === this.controller) {
            clients.delete(clientController);
          }
        });
        if (clients.size === 0) {
          documentChannels.delete(docId);
        }
      }
    }
  });
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    }
  });
}

// Example usage in other APIs:
/*
import { publishEvent } from '@/app/api/annotations/sse/route';

// After creating/updating/deleting an annotation
const event = {
  eventType: 'created', // 'updated' or 'deleted'
  annotationId: newAnnotation.id,
  documentId: newAnnotation.documentId,
  payload: newAnnotation,
  userId: user.id,
  timestamp: new Date().toISOString()
};

publishEvent(newAnnotation.documentId, event);
*/

// Client-side JavaScript example:
/*
const eventSource = new EventSource('/api/annotations/sse?document_id=123');
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'annotation_event') {
    console.log('Annotation event:', data.payload);
    // Handle the annotation event (created/updated/deleted)
    handleAnnotationEvent(data.payload);
  } else if (data.type === 'heartbeat') {
    // Keep-alive received
    console.log('Heartbeat received at', data.payload.timestamp);
  }
};

eventSource.onerror = (error) => {
  console.error('SSE error:', error);
  eventSource.close();
};
*/