/**
 * Firebase Diagnostic Module
 * 
 * This module provides low-level diagnostic tests for Firebase connectivity
 * independent of the full application stack. Used to isolate Firebase issues
 * on physical devices.
 * 
 * DEVELOPMENT ONLY - Not for production use
 */

import { Platform } from 'react-native';

export interface FirebaseDiagnosticResult {
  timestamp: number;
  platform: string;
  stage: string;
  success: boolean;
  duration: number;
  error?: string;
  errorCode?: string;
  details?: Record<string, any>;
}

const results: FirebaseDiagnosticResult[] = [];

function logResult(stage: string, success: boolean, duration: number, error?: Error, details?: Record<string, any>) {
  const result: FirebaseDiagnosticResult = {
    timestamp: Date.now(),
    platform: Platform.OS,
    stage,
    success,
    duration,
    error: error?.message,
    errorCode: (error as any)?.code,
    details,
  };
  results.push(result);
  console.log(`[Firebase Diagnostic] ${stage}: ${success ? 'OK' : 'FAILED'} (${duration}ms)`, result);
  return result;
}

/**
 * Test 1: Check Firebase SDK initialization
 */
export async function testFirebaseInitialization(): Promise<FirebaseDiagnosticResult> {
  const start = Date.now();
  try {
    const { app, auth, db } = await import('./firebase');
    const duration = Date.now() - start;
    
    return logResult('Firebase Initialization', true, duration, undefined, {
      appName: app.name,
      appOptions: app.options,
      authCurrentUser: auth.currentUser?.uid,
      dbType: db.constructor.name,
    });
  } catch (error) {
    return logResult('Firebase Initialization', false, Date.now() - start, error as Error);
  }
}

/**
 * Test 2: Test Authentication API connectivity directly via REST
 * This bypasses the Firebase SDK to test raw HTTP connectivity.
 */
export async function testAuthenticationRestApi(
  apiKey: string = 'AIzaSyDzYIy3bPjJD5DJPBjNqQWzuWjbkL3Vj_o'
): Promise<FirebaseDiagnosticResult> {
  const start = Date.now();
  try {
    const signUpUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`;
    
    const response = await fetch(signUpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `diagnostic-${Date.now()}@test.invalid`,
        password: 'TestPassword123',
        returnSecureToken: true,
      }),
    });
    
    const duration = Date.now() - start;
    const responseBody = await response.text();
    
    if (response.ok) {
      return logResult('Authentication REST API', true, duration, undefined, {
        statusCode: response.status,
        hasIdToken: responseBody.includes('idToken'),
      });
    } else {
      const error = new Error(`HTTP ${response.status}: ${responseBody}`);
      (error as any).code = `http/${response.status}`;
      return logResult('Authentication REST API', false, duration, error);
    }
  } catch (error) {
    return logResult('Authentication REST API', false, Date.now() - start, error as Error);
  }
}

/**
 * Test 3: Test Firebase Auth SDK signup operation
 */
export async function testFirebaseAuthSignup(
  email?: string,
  password?: string
): Promise<FirebaseDiagnosticResult> {
  const start = Date.now();
  try {
    const { auth } = await import('./firebase');
    const { createUserWithEmailAndPassword } = await import('firebase/auth');
    
    const testEmail = email || `diagnostic-${Date.now()}@test.invalid`;
    const testPassword = password || 'TestPassword123';
    
    const userCredential = await createUserWithEmailAndPassword(auth, testEmail, testPassword);
    const duration = Date.now() - start;
    
    // Clean up the test account
    try {
      await userCredential.user.delete();
    } catch (cleanup) {
      // Ignore cleanup errors
    }
    
    return logResult('Firebase Auth Signup', true, duration, undefined, {
      uid: userCredential.user.uid,
      email: userCredential.user.email,
    });
  } catch (error) {
    return logResult('Firebase Auth Signup', false, Date.now() - start, error as Error, {
      errorCode: (error as any)?.code,
    });
  }
}

/**
 * Test 4: Test Firestore connectivity
 */
export async function testFirestoreConnectivity(): Promise<FirebaseDiagnosticResult> {
  const start = Date.now();
  try {
    const { db } = await import('./firebase');
    const { collection, getDocs, query, limit } = await import('firebase/firestore');
    
    const colRef = collection(db, 'users');
    const q = query(colRef, limit(1));
    await getDocs(q);
    
    const duration = Date.now() - start;
    return logResult('Firestore Connectivity', true, duration);
  } catch (error) {
    return logResult('Firestore Connectivity', false, Date.now() - start, error as Error, {
      errorCode: (error as any)?.code,
    });
  }
}

/**
 * Run all diagnostic tests and return results
 */
export async function runAllDiagnostics(): Promise<FirebaseDiagnosticResult[]> {
  results.length = 0;
  
  console.log('[Firebase Diagnostic] Starting diagnostics...');
  
  await testFirebaseInitialization();
  await testAuthenticationRestApi();
  await testFirebaseAuthSignup();
  await testFirestoreConnectivity();
  
  console.log('[Firebase Diagnostic] Completed all tests', results);
  return results;
}

/**
 * Get all recorded results
 */
export function getDiagnosticResults(): FirebaseDiagnosticResult[] {
  return [...results];
}

/**
 * Clear results
 */
export function clearDiagnosticResults(): void {
  results.length = 0;
}

/**
 * Format results as a readable report
 */
export function formatDiagnosticReport(): string {
  const lines = [
    '=== Firebase Diagnostic Report ===',
    `Generated: ${new Date().toISOString()}`,
    `Platform: ${Platform.OS}`,
    '',
    'Test Results:',
  ];
  
  for (const result of results) {
    const status = result.success ? '✓' : '✗';
    lines.push(`${status} ${result.stage} (${result.duration}ms)`);
    if (result.error) {
      lines.push(`  Error: ${result.error}`);
      if (result.errorCode) {
        lines.push(`  Code: ${result.errorCode}`);
      }
    }
    if (result.details) {
      lines.push(`  Details: ${JSON.stringify(result.details, null, 2)}`);
    }
  }
  
  const passed = results.filter(r => r.success).length;
  const total = results.length;
  lines.push('', `Summary: ${passed}/${total} tests passed`);
  
  return lines.join('\n');
}
