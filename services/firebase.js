// Compatibility shim: keep Firebase initialization in one module so web,
// native, and legacy screens share the same app, auth, and database instances.
export { app, auth, db, realtimeDb, functions } from './firebase.ts';
