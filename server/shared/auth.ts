export type AuthProvider = "phone" | "google" | "facebook" | "apple" | "password" | "zalo";

/** Identity proven by a verified credential (e.g. a Firebase ID token). Not yet an account. */
export interface IVerifiedIdentity {
  provider: AuthProvider;
  providerUserId: string;
  phoneNumber: string | null;
  displayName: string | null;
}

/** Port: turns a bearer token into a verified identity or throws UnauthorizedError. */
export interface ITokenVerifier {
  verify(token: string): Promise<IVerifiedIdentity>;
}

/** Port: Zalo's Graph API, which proves who is using the mini app. Throws when Zalo rejects the tokens. */
export interface IZaloGateway {
  getProfile(accessToken: string): Promise<{ id: string; name: string | null }>;
  /** `phoneToken` is the one-time token of the mini app's `getPhoneNumber()`. */
  getLocation(accessToken: string, locationToken: string): Promise<{ lat: number; lng: number }>;
  getPhoneNumber(accessToken: string, phoneToken: string): Promise<string>;
}

/** Port: our own bearer token for the mini app. */
export interface ISessionTokenIssuer {
  issue(zaloUserId: string): Promise<{ token: string; expiresAt: string }>;
}
