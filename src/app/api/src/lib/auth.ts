import { NextRequest } from 'next/server';

export interface User {
  id: number;
  email: string;
}

export async function getCurrentUser(request: NextRequest): Promise<User | null> {
  try {
    const authHeader = request.headers.get('Authorization');
    
    if (!authHeader) {
      return null;
    }

    // Mock user for testing purposes
    return {
      id: 1,
      email: 'test@example.com'
    };
  } catch (error) {
    console.error('Error getting current user:', error);
    return null;
  }
}