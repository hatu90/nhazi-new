import type { AuthProvider } from "@/server/shared/auth";
import type { IAccountResponse, IMeResponse, ILinkZaloCommand, IRegisterCommand, IUpdateMeCommand } from "./identity.schema";

export interface IAccountRepository {
  /** Resolve a verified credential to a registered account (null = not registered). */
  findAccountIdByIdentity(provider: AuthProvider, providerUserId: string): Promise<{ id: string; active: boolean } | null>;
  /** Throws ConflictError when the phone number or identity is already taken. */
  createWithIdentity(command: IRegisterCommand): Promise<IAccountResponse>;
  /**
   * Attach a Zalo login to the account owning this Zalo-verified phone, creating the account if there is none.
   * Throws ForbiddenError when that account is not active.
   */
  linkZaloByPhone(command: ILinkZaloCommand): Promise<{ accountId: string }>;
  findMe(accountId: string): Promise<IMeResponse | null>;
  updateProfile(command: IUpdateMeCommand): Promise<IAccountResponse>;
}
