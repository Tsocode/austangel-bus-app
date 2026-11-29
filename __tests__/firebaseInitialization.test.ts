import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore';

jest.mock('firebase/app', () => ({
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({ name: 'test-app' })),
}));
jest.mock('firebase/auth', () => ({
  connectAuthEmulator: jest.fn(),
  getAuth: jest.fn(() => ({})),
  getReactNativePersistence: jest.fn(() => ({})),
  initializeAuth: jest.fn(() => ({})),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('firebase/database', () => ({
  connectDatabaseEmulator: jest.fn(),
  getDatabase: jest.fn(() => ({})),
}));
jest.mock('firebase/firestore', () => ({
  connectFirestoreEmulator: jest.fn(),
  initializeFirestore: jest.fn(() => ({})),
}));
jest.mock('firebase/functions', () => ({
  connectFunctionsEmulator: jest.fn(),
  getFunctions: jest.fn(() => ({})),
}));

describe('Firebase initialization', () => {
  const originalFlag = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
  const originalHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    else process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = originalFlag;
    if (originalHost === undefined) delete process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;
    else process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = originalHost;
    jest.restoreAllMocks();
  });

  it('uses long polling and does not connect to an emulator when disabled', () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = 'false';
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.isolateModules(() => {
      jest.requireActual('@/services/firebase.ts');
    });

    expect(initializeFirestore).toHaveBeenCalledWith(
      { name: 'test-app' },
      { experimentalForceLongPolling: true }
    );
    expect(connectFirestoreEmulator).not.toHaveBeenCalled();
  });

  it('warns and connects to the configured emulator when enabled', () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = 'true';
    process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = '192.0.2.1';
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.clearAllMocks();
    jest.isolateModules(() => {
      jest.requireActual('@/services/firebase.ts');
    });

    expect(connectFirestoreEmulator).toHaveBeenCalledWith(expect.anything(), '192.0.2.1', 8080);
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('Firebase emulators enabled'));
  });
});
