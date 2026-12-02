const FIREBASE_WEB_API_KEY =
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ||
  "AIzaSyASuRDdHgpgVRtrRRTpQO7ptZ7mVB0tE8k";

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
}

/**
 * Verifica un Firebase ID Token contra Google Identity Toolkit.
 * Se usa en Route Handlers que escriben en servicios externos
 * (AureusERP/Resend) para evitar que endpoints internos queden abiertos a
 * llamadas anónimas.
 */
export async function verifyFirebaseIdToken(
  req: Request
): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;

  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        FIREBASE_WEB_API_KEY
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return null;

    const data = await res.json();
    const user = data?.users?.[0];
    if (!user?.localId) return null;

    return {
      uid: String(user.localId),
      email: typeof user.email === "string" ? user.email : undefined,
      emailVerified:
        typeof user.emailVerified === "boolean" ? user.emailVerified : undefined,
    };
  } catch {
    return null;
  }
}
