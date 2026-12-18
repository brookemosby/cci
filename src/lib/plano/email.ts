import { readFile } from "node:fs/promises";
import path from "node:path";
import { CONFIRM_BY, ENTREES, EVENT_LABEL } from "./constants";
import type { Registration } from "./db";

const PDF_NAME = "CCI-Plano-Fireside-Registration.pdf";

let pdfBase64: Promise<string> | null = null;

function pdf(): Promise<string> {
  if (!pdfBase64) {
    pdfBase64 = readFile(path.join(process.cwd(), "public/plano", PDF_NAME)).then((buf) =>
      buf.toString("base64"),
    );
  }
  return pdfBase64;
}

function guestLines(registration: Registration): string {
  if (!registration.guests.length) return "Guests: none";
  return registration.guests
    .map(
      (guest, index) =>
        `Guest ${index + 1} (pending approval): ${guest.name}, ${guest.title}, ${guest.company}`,
    )
    .join("\n");
}

export function registrationText(registration: Registration): string {
  const seated = registration.status === "confirmed";
  return [
    seated
      ? `You're registered for the CX, AI & Infrastructure fireside chat.`
      : `The 25 seats are full, so you're on the waitlist for the CX, AI & Infrastructure fireside chat.`,
    "",
    `The Capital Grille, Plano`,
    EVENT_LABEL,
    `Confirmation code: ${registration.confirmationCode}`,
    "",
    `Name: ${registration.firstName} ${registration.lastName}`,
    `Work email: ${registration.workEmail}`,
    `Mobile: ${registration.mobile}`,
    `Title: ${registration.title}`,
    `Company: ${registration.company}`,
    `Entrée: ${ENTREES[registration.entree] ?? registration.entree}`,
    registration.diet ? `Dietary notes: ${registration.diet}` : "",
    `Cocktail hour: ${registration.cocktail || "Not answered"}`,
    guestLines(registration),
    "",
    "Dinner is on us, and valet parking is included.",
    "The attached form is there if you'd rather not use the link.",
    `Please keep your reply current through ${CONFIRM_BY}.`,
    "",
    "Questions? Reply to this email.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export async function sendConfirmation(registration: Registration): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const from = process.env.CONTACT_FROM_EMAIL || "CCI Events <onboarding@resend.dev>";
  const to = [registration.workEmail];
  if (registration.email && registration.email.toLowerCase() !== registration.workEmail.toLowerCase()) {
    to.push(registration.email);
  }
  const seated = registration.status === "confirmed";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      bcc: ["beau@cciint.com"],
      reply_to: "beau@cciint.com",
      subject: seated
        ? "Your seat at The Capital Grille on January 28"
        : "You're on the waitlist for January 28",
      text: registrationText(registration),
      attachments: [
        {
          filename: PDF_NAME,
          content: await pdf(),
        },
      ],
    }),
  });
  if (!response.ok) {
    console.error("Plano confirmation email failed", response.status, await response.text());
    return false;
  }
  return true;
}
