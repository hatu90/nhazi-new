import { getContainer } from "@/server/container";
import { authedRoute, noContent, parseBody } from "@/server/http/route";
import { toZaloLinkPhoneCommand, zaloLinkPhonePayloadSchema } from "@/server/modules/identity/identity.schema";

// POST /api/auth/zalo/phone   body: { accessToken, phoneToken }   "Link account": adds the person's Zalo phone number to
// the account they are signed in to, or merges into the account that already has it. Needs the mini app session.
export const POST = authedRoute(async ({ request, actor }) => {
  await getContainer().zaloLinkPhone.execute(toZaloLinkPhoneCommand(await parseBody(zaloLinkPhonePayloadSchema, request), actor));
  return noContent();
});
