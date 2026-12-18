import { planoRegistrationHtml } from "./content";

export async function GET() {
  return new Response(planoRegistrationHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
