import { CONFIRM_BY, ENTREES, EVENT_LABEL } from "./constants";
import type { Registration } from "./db";

function guestLines(registration: Registration): string {
  if (!registration.guests.length) return "Guests: none";
  return registration.guests
    .map(
      (guest, index) =>
        `Guest ${index + 1} (pending approval): ${guest.name}, ${guest.title}, ${guest.company}`,
    )
    .join("\n");
}

export function editLink(code: string): string {
  const base = (process.env.PLANO_SITE_URL || "https://cciint.com").replace(/\/$/, "");
  return `${base}/plano#${code}`;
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
    `Email: ${registration.workEmail}`,
    `Mobile: ${registration.mobile}`,
    `Title: ${registration.title}`,
    `Company: ${registration.company}`,
    `Entrée: ${ENTREES[registration.entree] ?? registration.entree}`,
    registration.diet ? `Dietary notes: ${registration.diet}` : "",
    `Cocktail hour: ${registration.cocktail || "Not answered"}`,
    guestLines(registration),
    "",
    "Dinner is on us, and valet parking is included.",
    "To make a change, open your personal link:",
    editLink(registration.code),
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
    }),
  });
  if (!response.ok) {
    console.error("Plano confirmation email failed", response.status, await response.text());
    return false;
  }
  return true;
}
