import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "plano_admin";

export function adminConfigured(): boolean {
  return Boolean(process.env.PLANO_ADMIN_PASSWORD);
}

function sessionToken(password: string): string {
  return createHmac("sha256", password).update("cci-plano-admin-v1").digest("hex");
}

function same(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function isAdmin(): Promise<boolean> {
  const password = process.env.PLANO_ADMIN_PASSWORD;
  if (!password) return false;
  const jar = await cookies();
  const got = jar.get(COOKIE)?.value ?? "";
  return same(got, sessionToken(password));
}

export function passwordMatches(given: string): boolean {
  const password = process.env.PLANO_ADMIN_PASSWORD;
  if (!password || !given) return false;
  return same(given, password);
}

export async function startAdminSession(): Promise<void> {
  const password = process.env.PLANO_ADMIN_PASSWORD;
  if (!password) throw new Error("Admin login is not configured");
  const jar = await cookies();
  jar.set(COOKIE, sessionToken(password), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function endAdminSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}
