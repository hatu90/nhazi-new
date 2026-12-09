import type { IAccountRepository } from "@/server/modules/identity/identity.repository";
import type {
  IAccountResponse,
  ILinkZaloCommand,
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

  linkZaloByPhone({ zaloUserId, phoneNumber, displayName }: ILinkZaloCommand): Promise<{ accountId: string }> {
    const identity = { provider: "zalo", providerUserId: zaloUserId } as const;
    return orConflict(
      () =>
        this.db.$transaction(async (tx) => {
          const existing = await tx.account.findFirst({ where: { phoneNumber, deletedAt: null }, select: { id: true, status: true } });
          if (existing && existing.status !== "active") throw new ForbiddenError("Account is not active", "ACCOUNT_INACTIVE");
          if (existing) {
            await tx.authIdentity.create({ data: { ...identity, accountId: existing.id } });
            return { accountId: existing.id };
          }
          const account = await tx.account.create({ data: { phoneNumber, displayName, authIdentities: { create: identity } }, select: { id: true } });
          return { accountId: account.id };
        }),
      // Two sign-ins racing, or a Zalo id that belongs to a deleted account.
      "This Zalo login is already linked",
      "ACCOUNT_EXISTS",
    );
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
