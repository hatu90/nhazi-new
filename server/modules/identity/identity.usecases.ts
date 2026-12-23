import type { IActor } from "@/server/shared/actor";
import type { IUseCase } from "@/server/shared/usecase";
import type { ISessionTokenIssuer, ITokenVerifier, IVerifiedIdentity, IZaloGateway } from "@/server/shared/auth";
import { phoneSchema } from "@/server/shared/schema";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/shared/errors";
import type { IAccountRepository } from "./identity.repository";
import type { IAccountResponse, IMeResponse, IRegisterCommand, ISessionResponse, IUpdateMeCommand, IZaloLinkPhoneCommand, IZaloSignInPayload } from "./identity.schema";

/** token -> verified identity (account may not exist yet). */
export class VerifyTokenUseCase implements IUseCase<{ token: string }, IVerifiedIdentity> {
  constructor(private readonly verifier: ITokenVerifier) {}
  execute({ token }: { token: string }) {
    return this.verifier.verify(token);
  }
}

/** token -> registered, active actor. */
export class AuthenticateUseCase implements IUseCase<{ token: string }, IActor> {
  constructor(
    private readonly verifier: ITokenVerifier,
    private readonly accounts: IAccountRepository,
  ) {}

  async execute({ token }: { token: string }): Promise<IActor> {
    const identity = await this.verifier.verify(token);
    const account = await this.accounts.findAccountIdByIdentity(identity.provider, identity.providerUserId);
    if (!account) throw new ForbiddenError("Account is not registered", "ACCOUNT_NOT_REGISTERED");
    if (!account.active) throw new ForbiddenError("Account is not active", "ACCOUNT_INACTIVE");
    return { accountId: account.id };
  }
}

export class RegisterUseCase implements IUseCase<IRegisterCommand, IAccountResponse> {
  constructor(private readonly accounts: IAccountRepository, private readonly onRegistered?: IUseCase<{ accountId: string; phoneNumber: string }, void>) {}

  async execute(command: IRegisterCommand): Promise<IAccountResponse> {
    const { identity } = command;
    // The phone number is the credential for invitations and tenancy, so only a verified one may be claimed:
    // the token must carry a verified phone, and the payload must agree with it (other providers prove no phone).
    if (!identity.phoneNumber) {
      throw new ForbiddenError("Sign in with a verified phone number to register", "PHONE_NOT_VERIFIED");
    }
    if (identity.phoneNumber !== command.phoneNumber) {
      throw new ValidationError("Phone number does not match the verified phone", {
        fieldErrors: { phoneNumber: ["Does not match the verified phone number"] },
      });
    }
    const existing = await this.accounts.findAccountIdByIdentity(identity.provider, identity.providerUserId);
    if (existing) throw new ConflictError("This login is already registered", "ALREADY_REGISTERED");
    const account = await this.accounts.createWithIdentity(command);
    // invitations sent to this phone before it had an account now reach a person
    await this.onRegistered?.execute({ accountId: account.id, phoneNumber: command.phoneNumber }).catch((err) => console.error("[notifications] backfill failed", err));
    return account;
  }
}

/**
 * Mini-app sign-in, by the Zalo user id behind the access token alone: no permission prompt, no phone number. A
 * returning person is recognised by that id; a new one gets an account without a phone number, which they may add
 * later with `ZaloLinkPhoneUseCase`.
 */
export class ZaloSignInUseCase implements IUseCase<IZaloSignInPayload, ISessionResponse> {
  constructor(
    private readonly zalo: IZaloGateway,
    private readonly accounts: IAccountRepository,
    private readonly sessions: ISessionTokenIssuer,
  ) {}

  async execute({ accessToken }: IZaloSignInPayload): Promise<ISessionResponse> {
    const profile = await this.zalo.getProfile(accessToken);
    const existing = await this.accounts.findAccountIdByIdentity("zalo", profile.id);
    if (existing) {
      if (!existing.active) throw new ForbiddenError("Account is not active", "ACCOUNT_INACTIVE");
      return this.sessions.issue(profile.id);
    }
    // Zalo shares the name only with permission; without it the person can rename themselves later.
    await this.accounts.createZaloAccount({ zaloUserId: profile.id, displayName: profile.name?.trim().slice(0, 100) || "Zalo" });
    return this.sessions.issue(profile.id);
  }
}

/**
 * "Link account": the signed-in person shares their Zalo-verified phone number. It is added to their account, or, if
 * an account with that number exists, their Zalo login moves onto it (see `IAccountRepository.linkZaloPhone`). The
 * access token must belong to the same Zalo user as the session.
 */
export class ZaloLinkPhoneUseCase implements IUseCase<IZaloLinkPhoneCommand, void> {
  constructor(
    private readonly zalo: IZaloGateway,
    private readonly accounts: IAccountRepository,
    private readonly onLinked?: IUseCase<{ accountId: string; phoneNumber: string }, void>,
  ) {}

  async execute({ actor, accessToken, phoneToken }: IZaloLinkPhoneCommand): Promise<void> {
    const profile = await this.zalo.getProfile(accessToken);
    const phone = phoneSchema.safeParse(await this.zalo.getPhoneNumber(accessToken, phoneToken));
    if (!phone.success) throw new ForbiddenError("Zalo did not share a usable phone number", "PHONE_NOT_VERIFIED");
    const { accountId } = await this.accounts.linkZaloPhone({ accountId: actor.accountId, zaloUserId: profile.id, phoneNumber: phone.data });
    // invitations sent to this phone before it had an account now reach a person
    await this.onLinked?.execute({ accountId, phoneNumber: phone.data }).catch((err) => console.error("[notifications] backfill failed", err));
  }
}

/** Zalo's `user.revoke.consent` event: the person withdrew consent, so their Zalo data is erased. */
export class ZaloRevokeConsentUseCase implements IUseCase<{ zaloUserId: string }, void> {
  constructor(private readonly accounts: IAccountRepository) {}
  execute({ zaloUserId }: { zaloUserId: string }) {
    return this.accounts.eraseIdentityData("zalo", zaloUserId);
  }
}

export class GetMeUseCase implements IUseCase<IActor, IMeResponse> {
  constructor(private readonly accounts: IAccountRepository) {}
  async execute(actor: IActor) {
    const me = await this.accounts.findMe(actor.accountId);
    if (!me) throw new NotFoundError("Account");
    return me;
  }
}

export class UpdateMeUseCase implements IUseCase<IUpdateMeCommand, IAccountResponse> {
  constructor(private readonly accounts: IAccountRepository) {}
  execute(command: IUpdateMeCommand) {
    return this.accounts.updateProfile(command);
  }
}
