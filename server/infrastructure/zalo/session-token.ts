import { decodeJwt, jwtVerify, SignJWT } from "jose";
import type { ISessionTokenIssuer, ITokenVerifier, IVerifiedIdentity } from "@/server/shared/auth";
import { AppError, UnauthorizedError } from "@/server/shared/errors";

/**
 * Our own session token for the Zalo mini app (Firebase phone sign-in doesn't run there). It carries only the Zalo user
 * id; the account and whether it is still active are read per request, like for any other login.
 */
const ISSUER = "handly";
const AUDIENCE = "handly:miniapp";
const TTL_SECONDS = 24 * 60 * 60;

function key() {
  const secret = process.env.SESSION_JWT_SECRET;
  if (!secret || secret.length < 32) {
    console.error("SESSION_JWT_SECRET is not configured (32+ characters required)");
    throw new AppError(503, "ZALO_NOT_CONFIGURED", "Mini app sign-in is not configured on the server");
  }
  return new TextEncoder().encode(secret);
}

export class SessionTokenIssuer implements ISessionTokenIssuer {
  async issue(zaloUserId: string) {
    const expiresAt = new Date(Date.now() + TTL_SECONDS * 1000);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(zaloUserId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(key());
    return { token, expiresAt: expiresAt.toISOString() };
  }
}

/** Routing hint only (reads the issuer without verifying): Firebase tokens and ours share the Bearer header. */
const isSessionToken = (token: string) => {
  try {
    return decodeJwt(token).iss === ISSUER;
  } catch {
    return false;
  }
};

/** Verifies mini-app session tokens; everything else goes to the wrapped verifier. */
export class SessionAwareTokenVerifier implements ITokenVerifier {
  constructor(private readonly other: ITokenVerifier) {}

  async verify(token: string): Promise<IVerifiedIdentity> {
    if (!isSessionToken(token)) return this.other.verify(token);
    const secret = key();
    try {
      const { payload } = await jwtVerify(token, secret, { issuer: ISSUER, audience: AUDIENCE, algorithms: ["HS256"], requiredClaims: ["sub", "exp"] });
      // No phoneNumber: a session token must not be usable to register or claim an account.
      return { provider: "zalo", providerUserId: payload.sub!, phoneNumber: null, displayName: null };
    } catch {
      throw new UnauthorizedError("Invalid or expired token");
    }
  }
}
