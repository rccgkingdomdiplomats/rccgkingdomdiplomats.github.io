const e = import.meta.env;

/**
 * Public identifiers for this church's project. Firebase web config and the Cloudinary cloud name/preset
 * are not secrets (the Security Rules protect the data). Environment variables override them.
 */
const fallback = {
  apiKey: 'AIzaSyB92x7uJH-NQ277a9MfhMTgywfElq9H7F4',
  authDomain: 'rccg-kingdom-diplomats.firebaseapp.com',
  projectId: 'rccg-kingdom-diplomats',
  messagingSenderId: '886507906534',
  appId: '1:886507906534:web:8c520e4dd73af2ad376227',
  cloudName: 'thqcrj5y',
  uploadPreset: 'kingdom_diplomats_upload',
};
const useFallback = e.MODE !== 'e2e' && e.MODE !== 'test';

export const env = {
  firebase: {
    apiKey: e.VITE_FIREBASE_API_KEY || (useFallback ? fallback.apiKey : undefined),
    authDomain: e.VITE_FIREBASE_AUTH_DOMAIN || (useFallback ? fallback.authDomain : undefined),
    projectId: e.VITE_FIREBASE_PROJECT_ID || (useFallback ? fallback.projectId : undefined),
    messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID || (useFallback ? fallback.messagingSenderId : undefined),
    appId: e.VITE_FIREBASE_APP_ID || (useFallback ? fallback.appId : undefined),
  },
  appCheckKey: e.VITE_FIREBASE_APPCHECK_KEY as string | undefined,
  useEmulators: e.VITE_USE_EMULATORS === 'true',
  cloudName: (e.VITE_CLOUDINARY_CLOUD_NAME as string | undefined) || (useFallback ? fallback.cloudName : undefined),
  uploadPreset: (e.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined) || (useFallback ? fallback.uploadPreset : undefined),
  orgId: (e.VITE_DEFAULT_ORGANIZATION_ID as string) || 'kingdom-diplomats',
  branchId: (e.VITE_DEFAULT_BRANCH_ID as string) || 'main',
};
