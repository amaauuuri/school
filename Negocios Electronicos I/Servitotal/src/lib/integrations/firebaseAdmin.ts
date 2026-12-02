import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const ADMIN_APP_NAME = "servitotal-admin";

let adminApp: App | null | undefined;
let adminDb: Firestore | null | undefined;
let loggedError = false;

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n");
}

function readServiceAccount(): ServiceAccount | null {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (rawJson) {
    const json = rawJson.startsWith("{")
      ? rawJson
      : Buffer.from(rawJson, "base64").toString("utf8");
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const projectId = String(
      parsed.projectId ??
        parsed.project_id ??
        (process.env.FIREBASE_PROJECT_ID ?? "")
    ).trim();
    const clientEmail = String(
      parsed.clientEmail ?? parsed.client_email ?? ""
    ).trim();
    const privateKey = String(
      parsed.privateKey ?? parsed.private_key ?? ""
    ).trim();

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_JSON no contiene project_id/client_email/private_key."
      );
    }

    return {
      projectId,
      clientEmail,
      privateKey: normalizePrivateKey(privateKey),
    };
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID ?? "").trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL ?? "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? "").trim();

  if (!projectId || !clientEmail || !privateKey) return null;

  return {
    projectId,
    clientEmail,
    privateKey: normalizePrivateKey(privateKey),
  };
}

function getAdminApp(): App | null {
  if (adminApp !== undefined) return adminApp;

  try {
    const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
    if (existing) {
      adminApp = existing;
      return adminApp;
    }

    const serviceAccount = readServiceAccount();
    adminApp = initializeApp(
      serviceAccount
        ? {
            credential: cert(serviceAccount),
            projectId: serviceAccount.projectId,
          }
        : {
            credential: applicationDefault(),
            ...(process.env.FIREBASE_PROJECT_ID
              ? { projectId: process.env.FIREBASE_PROJECT_ID.trim() }
              : {}),
          },
      ADMIN_APP_NAME
    );
    return adminApp;
  } catch (err) {
    adminApp = null;
    if (!loggedError) {
      loggedError = true;
      console.error(
        "[aureus-outbox] No se pudo inicializar Firebase Admin. Configura FIREBASE_SERVICE_ACCOUNT_JSON o FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY.",
        err instanceof Error ? err.message : err
      );
    }
    return null;
  }
}

export function getAdminDb(): Firestore | null {
  if (adminDb !== undefined) return adminDb;

  const app = getAdminApp();
  if (!app) {
    adminDb = null;
    return adminDb;
  }

  try {
    adminDb = getFirestore(app);
    return adminDb;
  } catch (err) {
    adminDb = null;
    if (!loggedError) {
      loggedError = true;
      console.error(
        "[aureus-outbox] No se pudo obtener Firestore Admin.",
        err instanceof Error ? err.message : err
      );
    }
    return null;
  }
}

export function isFirebaseAdminConfigured(): boolean {
  try {
    if (readServiceAccount()) return true;
  } catch {
    // Si el JSON es inválido, aún puede existir ADC por archivo.
  }

  return Boolean(
    (process.env.GOOGLE_APPLICATION_CREDENTIALS ?? "").trim()
  );
}
