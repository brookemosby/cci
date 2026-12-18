import { pastDeadline, SEAT_CAP } from "@/lib/plano/constants";
import { confirmedCount, databaseConfigured, getInvite } from "@/lib/plano/db";

export const dynamic = "force-dynamic";

const CODE = /^[a-z0-9]{6}$/;

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code")?.trim().toLowerCase() ?? "";
  if (!CODE.test(code)) {
    return Response.json({ error: "This invitation link isn't valid." }, { status: 400 });
  }
  if (!databaseConfigured()) {
    return Response.json({ error: "Registration isn't available yet." }, { status: 503 });
  }
  try {
    const invite = await getInvite(code);
    if (!invite) {
      return Response.json({ error: "This invitation link isn't valid." }, { status: 404 });
    }
    const taken = await confirmedCount(code);
    return Response.json({
      first: invite.firstName,
      last: invite.lastName,
      email: invite.email,
      invitedBy: invite.invitedBy,
      closed: pastDeadline(),
      waitlist: taken >= SEAT_CAP,
      seatsRemaining: Math.max(0, SEAT_CAP - taken),
    });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Registration isn't available yet." }, { status: 503 });
  }
}
