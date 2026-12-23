import type { IAccountRepository } from "@/server/modules/identity/identity.repository";
import type {
  IAccountResponse,
  ICreateZaloAccountCommand,
  ILinkZaloPhoneCommand,
  IMeResponse,
  IRegisterCommand,
  IUpdateMeCommand,
} from "@/server/modules/identity/identity.schema";
import type { AuthProvider } from "@/server/shared/auth";
import type { PrismaClient } from "../client";
import { ConflictError, ForbiddenError } from "@/server/shared/errors";
import { isoDateTime, orConflict } from "../mappers";
import { superAdminPhone } from "./access.repository";

const accountSelect = { id: true, phoneNumber: true, displayName: true, status: true, createdAt: true } as const;

const toAccount = (r: { id: string; phoneNumber: string; displayName: string; status: IAccountResponse["status"]; createdAt: Date }): IAccountResponse => ({
  id: r.id,
  phoneNumber: r.phoneNumber,
  displayName: r.displayName,
  status: r.status,
  createdAt: isoDateTime(r.createdAt),
});

export class PrismaAccountRepository implements IAccountRepository {
  constructor(private readonly db: PrismaClient) {}

  async findAccountIdByIdentity(provider: AuthProvider, providerUserId: string) {
    const row = await this.db.authIdentity.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
      select: { account: { select: { id: true, status: true, deletedAt: true } } },
    });
    if (!row || row.account.deletedAt) return null;
    return { id: row.account.id, active: row.account.status === "active" };
  }

  createWithIdentity(command: IRegisterCommand): Promise<IAccountResponse> {
    const { identity } = command;
    return orConflict(
      () =>
        this.db.$transaction(async (tx) => {
          const existing = await tx.account.findFirst({
            where: { phoneNumber: command.phoneNumber, deletedAt: null },
            // A Zalo login (mini app) does not stop the same verified phone from adding its web login.
            select: { id: true, _count: { select: { authIdentities: { where: { provider: { not: "zalo" } } } } } },
          });
          if (existing) {
            // Placeholder created by a landlord (tenant added by phone): claimable only with a *verified* matching phone.
            if (existing._count.authIdentities > 0 || identity.phoneNumber !== command.phoneNumber) {
              throw new ConflictError("Phone number is already registered", "ACCOUNT_EXISTS");
            }
            return toAccount(
              await tx.account.update({
                where: { id: existing.id },
                data: {
                  displayName: command.displayName,
                  authIdentities: { create: { provider: identity.provider, providerUserId: identity.providerUserId } },
                },
                select: accountSelect,
              }),
            );
          }
          return toAccount(
            await tx.account.create({
              data: {
                phoneNumber: command.phoneNumber,
                displayName: command.displayName,
                authIdentities: { create: { provider: identity.provider, providerUserId: identity.providerUserId } },
              },
              select: accountSelect,
            }),
          );
        }),
      "Phone number or login is already registered",
      "ACCOUNT_EXISTS",
    );
  }

  createZaloAccount({ zaloUserId, displayName }: ICreateZaloAccountCommand): Promise<{ accountId: string }> {
    return orConflict(
      async () => {
        // No phone number yet: "" (the unique index on phone numbers ignores it).
        const account = await this.db.account.create({
          data: { phoneNumber: "", displayName, authIdentities: { create: { provider: "zalo", providerUserId: zaloUserId } } },
          select: { id: true },
        });
        return { accountId: account.id };
      },
      // Two sign-ins racing.
      "This Zalo login is already registered",
      "ACCOUNT_EXISTS",
    );
  }

  linkZaloPhone({ accountId, zaloUserId, phoneNumber }: ILinkZaloPhoneCommand): Promise<{ accountId: string }> {
    return orConflict(
      () =>
        this.db.$transaction(async (tx) => {
          const identity = await tx.authIdentity.findUnique({
            where: { provider_providerUserId: { provider: "zalo", providerUserId: zaloUserId } },
            select: { accountId: true, account: { select: { phoneNumber: true, deletedAt: true } } },
          });
          if (!identity || identity.accountId !== accountId || identity.account.deletedAt) {
            throw new ForbiddenError("The Zalo sign-in does not match this session", "ZALO_REJECTED");
          }
          if (identity.account.phoneNumber) {
            // A different number is not swapped in silently: that would detach the account from its history.
            if (identity.account.phoneNumber === phoneNumber) return { accountId };
            throw new ConflictError("This account already has a phone number", "PHONE_ALREADY_LINKED");
          }

          const target = await tx.account.findFirst({ where: { phoneNumber, deletedAt: null, id: { not: accountId } }, select: { id: true, status: true } });
          if (!target) {
            await tx.account.update({ where: { id: accountId }, data: { phoneNumber } });
            return { accountId };
          }
          if (target.status !== "active") throw new ForbiddenError("Account is not active", "ACCOUNT_INACTIVE");
          if ((await tx.authIdentity.count({ where: { accountId: target.id, provider: "zalo" } })) > 0) {
            throw new ConflictError("That phone number belongs to an account with another Zalo login", "ACCOUNT_EXISTS");
          }

          // Moves everything of the phone-less account onto `target`, then retires it. Rows that would collide with
          // one `target` already has are dropped from the old account first.
          const from = { accountId };
          const to = { accountId: target.id };
          await tx.authIdentity.updateMany({ where: from, data: to });
          const memberOf = (await tx.accountProperty.findMany({ where: to, select: { propertyId: true } })).map((m) => m.propertyId);
          await tx.accountProperty.deleteMany({ where: { ...from, propertyId: { in: memberOf } } });
          await tx.accountProperty.updateMany({ where: from, data: to });
          await tx.accountSubscription.updateMany({ where: from, data: to });
          await tx.accountLease.updateMany({ where: from, data: to });
          await tx.pushToken.updateMany({ where: from, data: to });
          const seen = (await tx.notification.findMany({ where: { receiverId: target.id, dedupeKey: { not: null } }, select: { dedupeKey: true } })).map((n) => n.dedupeKey as string);
          await tx.notification.deleteMany({ where: { receiverId: accountId, dedupeKey: { in: seen } } });
          await tx.notification.updateMany({ where: { receiverId: accountId }, data: { receiverId: target.id } });
          await tx.notification.updateMany({ where: { actorId: accountId }, data: { actorId: target.id } });
          await tx.agreementTemplate.updateMany({ where: { createdBy: accountId }, data: { createdBy: target.id } });
          await tx.reading.updateMany({ where: { readBy: accountId }, data: { readBy: target.id } });
          await tx.invoice.updateMany({ where: { createdBy: accountId }, data: { createdBy: target.id } });
          await tx.payment.updateMany({ where: { createdBy: accountId }, data: { createdBy: target.id } });
          await tx.refund.updateMany({ where: { createdBy: accountId }, data: { createdBy: target.id } });
          await tx.request.updateMany({ where: { requestedBy: accountId }, data: { requestedBy: target.id } });
          await tx.request.updateMany({ where: { assignedTo: accountId }, data: { assignedTo: target.id } });
          await tx.requestComment.updateMany({ where: { authorId: accountId }, data: { authorId: target.id } });
          await tx.invitation.updateMany({ where: { invitedBy: accountId }, data: { invitedBy: target.id } });
          await tx.invitation.updateMany({ where: { respondedBy: accountId }, data: { respondedBy: target.id } });
          await tx.feedback.updateMany({ where: { answeredById: accountId }, data: { answeredById: target.id } });
          await tx.account.update({ where: { id: accountId }, data: { deletedAt: new Date() } });
          return { accountId: target.id };
        }),
      "This phone number or Zalo login is already linked",
      "ACCOUNT_EXISTS",
    );
  }

  async eraseIdentityData(provider: AuthProvider, providerUserId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const identity = await tx.authIdentity.findUnique({
        where: { provider_providerUserId: { provider, providerUserId } },
        select: { accountId: true },
      });
      if (!identity) return;
      const { accountId } = identity;
      await tx.authIdentity.delete({ where: { provider_providerUserId: { provider, providerUserId } } });
      if ((await tx.authIdentity.count({ where: { accountId } })) > 0) return;
      await tx.pushToken.deleteMany({ where: { accountId } });
      await tx.notification.deleteMany({ where: { receiverId: accountId } });
      await tx.account.update({
        where: { id: accountId },
        data: { displayName: "Deleted user", phoneNumber: "", status: "inactive", deletedAt: new Date() },
      });
    });
  }

  async findMe(accountId: string): Promise<IMeResponse | null> {
    const row = await this.db.account.findFirst({
      where: { id: accountId, deletedAt: null },
      select: {
        ...accountSelect,
        isPlatformAdmin: true,
        accountProperties: {
          where: { property: { deletedAt: null } },
          select: { role: true, property: { select: { id: true, propertyName: true } } },
          orderBy: { createdAt: "asc" },
        },
        _count: { select: { accountLeases: { where: { lease: { deletedAt: null } } } } },
      },
    });
    if (!row) return null;
    return {
      ...toAccount(row),
      properties: row.accountProperties.map((m) => ({ propertyId: m.property.id, propertyName: m.property.propertyName, role: m.role })),
      leaseCount: row._count.accountLeases,
      isPlatformAdmin: row.isPlatformAdmin,
      isSuperAdmin: row.phoneNumber === superAdminPhone(),
    };
  }

  async updateProfile({ actor, displayName }: IUpdateMeCommand): Promise<IAccountResponse> {
    const row = await this.db.account.update({
      where: { id: actor.accountId },
      data: { ...(displayName !== undefined && { displayName }) },
      select: accountSelect,
    });
    return toAccount(row);
  }
}
