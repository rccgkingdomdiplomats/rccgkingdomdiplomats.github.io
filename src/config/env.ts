const e = import.meta.env;

export const env = {
  firebase: {
    apiKey: e.VITE_FIREBASE_API_KEY as string | undefined,
    authDomain: e.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
    projectId: e.VITE_FIREBASE_PROJECT_ID as string | undefined,
    messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
    appId: e.VITE_FIREBASE_APP_ID as string | undefined,
  },
  appCheckKey: e.VITE_FIREBASE_APPCHECK_KEY as string | undefined,
  useEmulators: e.VITE_USE_EMULATORS === 'true',
  cloudName: e.VITE_CLOUDINARY_CLOUD_NAME as string | undefined,
  uploadPreset: e.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined,
  orgId: (e.VITE_DEFAULT_ORGANIZATION_ID as string) || 'kingdom-diplomats',
  branchId: (e.VITE_DEFAULT_BRANCH_ID as string) || 'main',
};
