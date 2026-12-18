"use server";

import { redirect } from "next/navigation";
import { isTeamMember } from "@/lib/plano/constants";
import {
  endAdminSession,
  isAdmin,
  passwordMatches,
  startAdminSession,
} from "@/lib/plano/auth";
import { createInvite, deleteInvite, deleteRegistration, promoteRegistration, setGuestApproval } from "@/lib/plano/db";

function clean(value: FormDataEntryValue | null, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export async function login(formData: FormData) {
  if (!passwordMatches(clean(formData.get("password"), 200))) {
    redirect("/plano/admin?error=password");
  }
  await startAdminSession();
  redirect("/plano/admin");
}

export async function logout() {
  await endAdminSession();
  redirect("/plano/admin");
}

export async function holdSeat(formData: FormData) {
  if (!(await isAdmin())) redirect("/plano/admin");
  const firstName = clean(formData.get("first"), 80);
  const lastName = clean(formData.get("last"), 80);
  const email = clean(formData.get("email"), 200).toLowerCase();
  const invitedBy = clean(formData.get("invitedBy"), 40);
  if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !isTeamMember(invitedBy)) {
    redirect("/plano/admin?error=invite");
  }
  let code = "";
  try {
    const invite = await createInvite({ firstName, lastName, email, invitedBy });
    code = invite.code;
  } catch {
    redirect("/plano/admin?error=save");
  }
  redirect(`/plano/admin?created=${code}`);
}

export async function reviewGuests(formData: FormData) {
  if (!(await isAdmin())) redirect("/plano/admin");
  const code = clean(formData.get("code"), 6).toLowerCase();
  const approval = clean(formData.get("approval"), 20);
  if (/^[a-z0-9]{6}$/.test(code) && (approval === "pending" || approval === "approved")) {
    await setGuestApproval(code, approval);
  }
  redirect("/plano/admin");
}

export async function removeInvite(formData: FormData) {
  if (!(await isAdmin())) redirect("/plano/admin");
  const code = clean(formData.get("code"), 6).toLowerCase();
  if (/^[a-z0-9]{6}$/.test(code)) await deleteInvite(code);
  redirect("/plano/admin");
}

export async function removeRegistration(formData: FormData) {
  if (!(await isAdmin())) redirect("/plano/admin");
  const code = clean(formData.get("code"), 6).toLowerCase();
  if (/^[a-z0-9]{6}$/.test(code)) await deleteRegistration(code);
  redirect("/plano/admin");
}

export async function promote(formData: FormData) {
  if (!(await isAdmin())) redirect("/plano/admin");
  const code = clean(formData.get("code"), 6).toLowerCase();
  if (!/^[a-z0-9]{6}$/.test(code)) redirect("/plano/admin");
  const moved = await promoteRegistration(code);
  redirect(moved ? "/plano/admin" : "/plano/admin?error=full");
}
