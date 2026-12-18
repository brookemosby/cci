export const SEAT_CAP = 25;
export const CONFIRM_BY = "January 20, 2027";
export const CONFIRM_DEADLINE = "2027-01-20T23:59:59-06:00";
export const EVENT_LABEL = "Thursday, January 28, 2027, 4:00 to 8:00 p.m. Central";
export const TEAM = ["Beau", "Kandace", "Tyler", "Adam", "Danielle"] as const;
export const ENTREES: Record<string, string> = {
  strip: "Dry aged bone-in strip",
  salmon: "Seared citrus glazed salmon",
  chicken: "Roasted chicken breast",
};
export const NOTION_DATA_SOURCE_ID =
  process.env.NOTION_DATA_SOURCE_ID || "4217f7d7-a362-81ff-bf93-000bf593d413";

export type TeamMember = (typeof TEAM)[number];

export function pastDeadline(now = new Date()): boolean {
  return now.getTime() > new Date(CONFIRM_DEADLINE).getTime();
}

export function isTeamMember(value: string): value is TeamMember {
  return (TEAM as readonly string[]).includes(value);
}
