import type { AuthProvider } from "@/server/shared/auth";
import type { IAccountResponse, IMeResponse, ICreateZaloAccountCommand, ILinkZaloPhoneCommand, IRegisterCommand, IUpdateMeCommand } from "./identity.schema";

export interface IAccountRepository {
  /** Resolve a verified credential to a registered account (null = not registered). */
  findAccountIdByIdentity(provider: AuthProvider, providerUserId: string): Promise<{ id: string; active: boolean } | null>;
  /** Throws ConflictError when the phone number or identity is already taken. */
  createWithIdentity(command: IRegisterCommand): Promise<IAccountResponse>;
  /** A mini-app account for a Zalo user, without a phone number (`phoneNumber` is ""). */
  createZaloAccount(command: ICreateZaloAccountCommand): Promise<{ accountId: string }>;
  /**
   * Add a Zalo-verified phone to the account signed in with this Zalo user. If another account already has that phone
   * (the website, a landlord's placeholder) the Zalo login moves onto it and the phone-less account is merged in.
   * Returns the account that holds the login afterwards. Throws ForbiddenError when the session does not match the
   * Zalo user or the other account is not active, ConflictError when the account already has a different phone.
   */
  linkZaloPhone(command: ILinkZaloPhoneCommand): Promise<{ accountId: string }>;
  findMe(accountId: string): Promise<IMeResponse | null>;
  updateProfile(command: IUpdateMeCommand): Promise<IAccountResponse>;
}
