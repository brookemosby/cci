import { NextResponse } from "next/server";

export const runtime = "nodejs";

const RECIPIENT = "beau@cciint.com";

const ENTREES: Record<string, string> = {
  strip: "Dry aged bone-in strip",
  salmon: "Seared citrus glazed salmon",
  chicken: "Roasted chicken breast",
};

type Guest = {
  name?: string;
  title?: string;
  company?: string;
  email?: string;
  mobile?: string;
};

type Registration = {
  first?: string;
  last?: string;
  title?: string;
  mobile?: string;
  company?: string;
  between?: boolean;
  email?: string;
  work?: string;
  entree?: string;
  diet?: string;
  q2?: string;
  guests?: Guest[];
  cocktail?: string;
  token?: string;
  code?: string;
};

function clip(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function isEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

export async function POST(req: Request) {
  let body: Registration;
  try {
    body = (await req.json()) as Registration;
  } catch {
    return NextResponse.json({ error: "Invalid registration" }, { status: 400 });
  }

  const first = clip(body.first, 80);
  const last = clip(body.last, 80);
  const title = clip(body.title, 120);
  const mobile = clip(body.mobile, 40);
  const company = clip(body.company, 160);
  const work = clip(body.work, 160);
  const entree = clip(body.entree, 40);

  if (!first || !last || !title || !mobile || !company || !isEmail(work) || !ENTREES[entree]) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const guests = Array.isArray(body.guests) ? body.guests.slice(0, 2) : [];
  const guestLines = guests
    .map((guest, index) => {
      const name = clip(guest?.name, 120);
      const guestTitle = clip(guest?.title, 120);
      const guestCompany = clip(guest?.company, 160);
      if (!name && !guestTitle && !guestCompany && !clip(guest?.email, 160) && !clip(guest?.mobile, 40)) {
        return "";
      }
      return [
        `Guest ${index + 1}: ${name || "Not provided"}`,
        `  Title: ${guestTitle || "Not provided"}`,
        `  Company: ${guestCompany || "Not provided"}`,
        `  Email: ${clip(guest?.email, 160) || "Not provided"}`,
        `  Mobile: ${clip(guest?.mobile, 40) || "Not provided"}`,
      ].join("\n");
    })
    .filter(Boolean);

  const text = [
    "New Plano fireside registration",
    "",
    `Name: ${first} ${last}`,
    `Title: ${title}`,
    `Company: ${company}`,
    `Between roles: ${body.between ? "Yes" : "No"}`,
    `Mobile: ${mobile}`,
    `Work email: ${work}`,
    `Invitation email: ${clip(body.email, 160) || "Not provided"}`,
    `Entrée: ${ENTREES[entree]}`,
    `Dietary: ${clip(body.diet, 300) || "None"}`,
    `Cocktail hour: ${clip(body.cocktail, 40) || "Not provided"}`,
    `Discussion question: ${clip(body.q2, 2000) || "None"}`,
    `Invite token: ${clip(body.token, 40) || "Walk-in"}`,
    `Confirmation code: ${clip(body.code, 20) || "Not provided"}`,
    "",
    guestLines.length ? guestLines.join("\n\n") : "Guests: None",
  ].join("\n");

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.CONTACT_FROM_EMAIL || "CCI Events <onboarding@resend.dev>";
  if (!apiKey) {
    return NextResponse.json({ error: "Registration email is not configured" }, { status: 503 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [RECIPIENT],
        reply_to: work,
        subject: `Plano fireside registration from ${first} ${last}`,
        text,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error("Plano registration email failed", response.status);
      return NextResponse.json({ error: "Could not save registration" }, { status: 502 });
    }
  } catch (error) {
    console.error("Plano registration email failed", error);
    return NextResponse.json({ error: "Could not save registration" }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }

  return NextResponse.json({ ok: true });
}
