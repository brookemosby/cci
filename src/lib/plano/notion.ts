import { NOTION_DATA_SOURCE_ID } from "./constants";
import type { Registration } from "./db";
import { registrationText } from "./email";

type NotionProperty = {
  type: string;
  select?: { options?: Array<{ name: string }> };
  status?: { options?: Array<{ name: string }> };
};

function textValue(content: string) {
  return [{ type: "text", text: { content: content.slice(0, 1900) } }];
}

function matchingOption(options: Array<{ name: string }> | undefined, wanted: string): string | null {
  if (!options?.length) return null;
  const exact = options.find((option) => option.name.toLowerCase() === wanted.toLowerCase());
  if (exact) return exact.name;
  const pattern = wanted === "waitlist" ? /wait/i : /regist|confirm|attend|held/i;
  return options.find((option) => pattern.test(option.name))?.name ?? null;
}

export async function syncNotion(registration: Registration): Promise<string | null> {
  const key = process.env.NOTION_API_KEY;
  if (!key) return null;

  const headers = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "Notion-Version": "2025-09-03",
  };
  const schemaResponse = await fetch(
    `https://api.notion.com/v1/data_sources/${NOTION_DATA_SOURCE_ID}`,
    { headers },
  );
  if (!schemaResponse.ok) {
    console.error("Notion schema lookup failed", schemaResponse.status, await schemaResponse.text());
    return null;
  }
  const schema = (await schemaResponse.json()) as { properties?: Record<string, NotionProperty> };
  const properties: Record<string, unknown> = {};
  const schemaProps = schema.properties ?? {};

  const write = (name: string, value: string) => {
    const prop = schemaProps[name];
    if (!prop || !value) return;
    if (prop.type === "title") properties[name] = { title: textValue(value) };
    else if (prop.type === "rich_text") properties[name] = { rich_text: textValue(value) };
    else if (prop.type === "email") properties[name] = { email: value };
    else if (prop.type === "phone_number") properties[name] = { phone_number: value };
    else if (prop.type === "url") properties[name] = { url: value };
    else if (prop.type === "select" || prop.type === "status") {
      const option = matchingOption(prop.select?.options ?? prop.status?.options, value);
      if (option) properties[name] = { [prop.type]: { name: option } };
    }
  };

  write("Name", `${registration.firstName} ${registration.lastName}`);
  write("Email", registration.workEmail);
  write("Owner", registration.invitedBy);
  write("Status", registration.status === "confirmed" ? "Registered" : "Waitlist");
  write("Title", registration.title);
  write("Company", registration.company);
  write("Source", "Plano registration");
  write("Notes", registrationText(registration));

  const created = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers,
    body: JSON.stringify({
      parent: { data_source_id: NOTION_DATA_SOURCE_ID },
      properties,
    }),
  });
  if (!created.ok) {
    console.error("Notion registration sync failed", created.status, await created.text());
    return null;
  }
  const page = (await created.json()) as { url?: string };
  return page.url ?? null;
}
