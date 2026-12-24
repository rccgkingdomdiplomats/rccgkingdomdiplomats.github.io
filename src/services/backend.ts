import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getCountFromServer, getDoc, getDocs, getFirestore, limit,
  onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, Timestamp, updateDoc, where,
} from 'firebase/firestore';
import { env } from '@/config/env';
import type { AuthUser, Backend, ListOptions, Row } from './types';

const configured = !!(env.firebase.apiKey && env.firebase.projectId && env.firebase.appId) || env.useEmulators;

function create(): Backend {
  const app = initializeApp(env.useEmulators && !env.firebase.apiKey
    ? { apiKey: 'demo-key', projectId: 'demo-church', appId: 'demo-app', authDomain: 'demo-church.firebaseapp.com' }
    : env.firebase);
  if (env.appCheckKey) {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(env.appCheckKey), isTokenAutoRefreshEnabled: true });
  }
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (env.useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const toUser = (u: { uid: string; email: string | null; emailVerified: boolean }): AuthUser =>
    ({ uid: u.uid, email: u.email ?? '', emailVerified: u.emailVerified });
  const build = (col: string, o: ListOptions = {}) => query(
    collection(db, col),
    ...(o.where ?? []).map(([f, op, v]) => where(f, op, v)),
    ...(o.orderBy ? [orderBy(o.orderBy[0], o.orderBy[1])] : []),
    ...(o.after ? [startAfter(o.after)] : []),
    ...(o.limit ? [limit(o.limit)] : []),
  );
  return {
    configured: true,
    onAuth: (cb) => onAuthStateChanged(auth, (u) => cb(u ? toUser(u) : null)),
    signIn: async (email, password) => void (await signInWithEmailAndPassword(auth, email, password)),
    signInWithGoogle: async () => void (await signInWithPopup(auth, new GoogleAuthProvider())),
    signUp: async (email, password) => {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      sendEmailVerification(user).catch(() => undefined);
      return toUser(user);
    },
    signOut: () => signOut(auth),
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    get: async (col, id) => {
      const snap = await getDoc(doc(db, col, id));
      return snap.exists() ? ({ ...snap.data(), id: snap.id } as Row) : null;
    },
    list: async (col, options) => {
      const snap = await getDocs(build(col, options));
      return { rows: snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Row), cursor: snap.docs.at(-1) };
    },
    listen: (col, options, cb, onError) =>
      onSnapshot(build(col, options), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Row)), onError),
    count: async (col, w) => (await getCountFromServer(build(col, { where: w }))).data().count,
    newId: (col) => doc(collection(db, col)).id,
    set: (col, id, data, merge = false) => setDoc(doc(db, col, id), data, { merge }),
    update: (col, id, data) => updateDoc(doc(db, col, id), data as any),
    remove: (col, id) => deleteDoc(doc(db, col, id)),
    now: () => serverTimestamp(),
    timestamp: (d) => Timestamp.fromDate(d),
  };
}

export const backend: Backend = configured ? create() : ({
  configured: false,
  onAuth: (cb: (u: null) => void) => { cb(null); return () => undefined; },
  get: async () => null,
  list: async () => ({ rows: [], cursor: undefined }),
} as unknown as Backend);
