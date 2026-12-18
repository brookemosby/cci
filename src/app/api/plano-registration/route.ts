import { ENTREES, pastDeadline } from "@/lib/plano/constants";
import {
  databaseConfigured,
  getInvite,
  makeConfirmationCode,
  markDelivery,
  saveRegistration,
  type Guest,
} from "@/lib/plano/db";
import { sendConfirmation } from "@/lib/plano/email";
import { syncNotion } from "@/lib/plano/notion";

export const dynamic = "force-dynamic";

const CODE = /^[a-z0-9]{6}$/;
const PERSONAL = /@(gmail|yahoo|hotmail|outlook|aol|icloud|me|mac|live|msn|comcast|sbcglobal|att|verizon|ymail|googlemail|proton|protonmail|pm)\./i;

function clip(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function guestsFrom(value: unknown): Guest[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 2).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const guest = item as Record<string, unknown>;
    const name = clip(guest.name, 120);
    if (!name) return [];
    return [
      {
        name,
        title: clip(guest.title, 120),
        company: clip(guest.company, 160),
        email: clip(guest.email, 200),
        mobile: clip(guest.mobile, 40),
      },
    ];
  });
}

export async function POST(request: Request) {
  if (!databaseConfigured()) {
    return Response.json(
      { error: "Registration isn't available yet. Please reply to your invitation email." },
      { status: 503 },
    );
  }
  if (pastDeadline()) {
    return Response.json(
      { error: "Registration closed on January 20. Please reply to your invitation email." },
      { status: 403 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Please complete the form and try again." }, { status: 400 });
  }

  const code = clip(body.token, 6).toLowerCase();
  const firstName = clip(body.first, 80);
  const lastName = clip(body.last, 80);
  const title = clip(body.title, 120);
  const mobile = clip(body.mobile, 40);
  const company = clip(body.company, 160);
  const workEmail = clip(body.work, 200).toLowerCase();
  const invitationEmail = clip(body.email, 200).toLowerCase();
  const entree = clip(body.entree, 20);
  const diet = clip(body.diet, 300);
  const discussion = clip(body.q2, 500);
  const cocktail = clip(body.cocktail, 40);
  const betweenRoles = Boolean(body.between);
  const guests = guestsFrom(body.guests);

  if (!CODE.test(code)) {
    return Response.json({ error: "Open the personal link from your invitation." }, { status: 400 });
  }
  if (!firstName || !lastName || !title || !mobile || !company || !workEmail || !entree) {
    return Response.json({ error: "Please fill in every required field." }, { status: 400 });
  }
  if (!isEmail(workEmail) || (!betweenRoles && PERSONAL.test(workEmail))) {
    return Response.json({ error: "Please use your work email." }, { status: 400 });
  }
  if (!ENTREES[entree]) {
    return Response.json({ error: "Please choose an entrée." }, { status: 400 });
  }
  if (
    guests.some(
      (guest) =>
        !guest.title ||
        !guest.company ||
        !guest.mobile ||
        !isEmail(guest.email) ||
        PERSONAL.test(guest.email),
    )
  ) {
    return Response.json(
      { error: "Each guest needs a name, title, company, work email, and mobile." },
      { status: 400 },
    );
  }

  try {
    const invite = await getInvite(code);
    if (!invite) {
      return Response.json({ error: "This invitation link isn't valid." }, { status: 404 });
    }
    const saved = await saveRegistration({
      code,
      confirmationCode: makeConfirmationCode(),
      firstName,
      lastName,
      title,
      mobile,
      company,
      betweenRoles,
      invitationEmail: invitationEmail || invite.email,
      workEmail,
      entree,
      diet,
      discussion,
      cocktail,
      invitedBy: invite.invitedBy,
      guests,
    });

    let emailed = false;
    try {
      emailed = await sendConfirmation(saved);
    } catch (error) {
      console.error(error);
    }
    let notionUrl: string | null = null;
    try {
      notionUrl = await syncNotion(saved);
    } catch (error) {
      console.error(error);
    }
    if (emailed || notionUrl) {
      await markDelivery(code, { emailed: emailed || undefined, notionUrl: notionUrl ?? undefined });
    }

    return Response.json({
      ok: true,
      status: saved.status,
      confirmationCode: saved.confirmationCode,
      emailed,
    });
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: "Something went wrong saving your registration. Please reply to your invitation email." },
      { status: 500 },
    );
  }
}
