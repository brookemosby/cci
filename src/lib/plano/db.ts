import { neon } from "@neondatabase/serverless";
import { SEAT_CAP, type TeamMember } from "./constants";

export type Guest = {
  name: string;
  title: string;
  company: string;
  email: string;
  mobile: string;
};

export type Invite = {
  code: string;
  firstName: string;
  lastName: string;
  email: string;
  invitedBy: string;
  createdAt: string;
};

export type Registration = Invite & {
  status: "confirmed" | "waitlist";
  confirmationCode: string;
  title: string;
  mobile: string;
  company: string;
  betweenRoles: boolean;
  invitationEmail: string;
  workEmail: string;
  entree: string;
  diet: string;
  discussion: string;
  cocktail: string;
  guests: Guest[];
  guestApproval: "none" | "pending" | "approved";
  emailed: boolean;
  notionUrl: string;
  registeredAt: string;
};

type InviteRow = {
  code: string;
  first_name: string;
  last_name: string;
  email: string;
  invited_by: string;
  created_at: string;
};

type RegistrationRow = InviteRow & {
  status: "confirmed" | "waitlist";
  confirmation_code: string;
  title: string;
  mobile: string;
  company: string;
  between_roles: boolean;
  invitation_email: string | null;
  work_email: string;
  entree: string;
  diet: string | null;
  discussion: string | null;
  cocktail: string | null;
  guests: Guest[] | string;
  guest_approval: "none" | "pending" | "approved";
  emailed: boolean;
  notion_url: string | null;
  registered_at: string;
};

let ready: Promise<void> | null = null;

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function ensureSchema(): Promise<void> {
  if (!ready) {
    const sql = db();
    ready = (async () => {
      await sql`create table if not exists plano_invites (
        code text primary key,
        first_name text not null,
        last_name text not null,
        email text not null,
        invited_by text not null,
        created_at timestamptz not null default now()
      )`;
      await sql`create table if not exists plano_registrations (
        code text primary key references plano_invites(code),
        registered_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        status text not null,
        confirmation_code text not null,
        first_name text not null,
        last_name text not null,
        title text not null,
        mobile text not null,
        company text not null,
        between_roles boolean not null default false,
        invitation_email text,
        work_email text not null,
        entree text not null,
        diet text,
        discussion text,
        cocktail text,
        invited_by text not null,
        guests jsonb not null default '[]'::jsonb,
        guest_approval text not null default 'none',
        emailed boolean not null default false,
        notion_url text
      )`;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

function inviteFrom(row: InviteRow): Invite {
  return {
    code: row.code,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    invitedBy: row.invited_by,
    createdAt: row.created_at,
  };
}

function guestsFrom(value: Guest[] | string): Guest[] {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(parsed) ? parsed : [];
}

function registrationFrom(row: RegistrationRow): Registration {
  return {
    ...inviteFrom(row),
    status: row.status,
    confirmationCode: row.confirmation_code,
    title: row.title,
    mobile: row.mobile,
    company: row.company,
    betweenRoles: row.between_roles,
    invitationEmail: row.invitation_email ?? "",
    workEmail: row.work_email,
    entree: row.entree,
    diet: row.diet ?? "",
    discussion: row.discussion ?? "",
    cocktail: row.cocktail ?? "",
    guests: guestsFrom(row.guests),
    guestApproval: row.guest_approval,
    emailed: row.emailed,
    notionUrl: row.notion_url ?? "",
    registeredAt: row.registered_at,
    createdAt: row.registered_at,
  };
}

export function makeInviteCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

export async function createInvite(input: {
  firstName: string;
  lastName: string;
  email: string;
  invitedBy: TeamMember;
}): Promise<Invite> {
  await ensureSchema();
  const sql = db();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeInviteCode();
    const rows = await sql`
      insert into plano_invites (code, first_name, last_name, email, invited_by)
      values (${code}, ${input.firstName}, ${input.lastName}, ${input.email}, ${input.invitedBy})
      on conflict (code) do nothing
      returning code, first_name, last_name, email, invited_by, created_at
    `;
    const row = rows[0] as InviteRow | undefined;
    if (row) return inviteFrom(row);
  }
  throw new Error("Could not create an invite code");
}

export async function getInvite(code: string): Promise<Invite | null> {
  await ensureSchema();
  const sql = db();
  const rows = await sql`
    select code, first_name, last_name, email, invited_by, created_at
    from plano_invites
    where code = ${code}
  `;
  const row = rows[0] as InviteRow | undefined;
  return row ? inviteFrom(row) : null;
}

export async function confirmedCount(exceptCode = ""): Promise<number> {
  await ensureSchema();
  const sql = db();
  const rows = await sql`
    select count(*)::int as count
    from plano_registrations
    where status = 'confirmed' and code <> ${exceptCode}
  `;
  return Number((rows[0] as { count: number } | undefined)?.count ?? 0);
}

export async function saveRegistration(input: {
  code: string;
  confirmationCode: string;
  firstName: string;
  lastName: string;
  title: string;
  mobile: string;
  company: string;
  betweenRoles: boolean;
  invitationEmail: string;
  workEmail: string;
  entree: string;
  diet: string;
  discussion: string;
  cocktail: string;
  invitedBy: string;
  guests: Guest[];
}): Promise<Registration> {
  await ensureSchema();
  const sql = db();
  const guestsJson = JSON.stringify(input.guests);
  const approval = input.guests.length ? "pending" : "none";
  const rows = await sql`
    insert into plano_registrations (
      code, status, confirmation_code, first_name, last_name, title, mobile, company,
      between_roles, invitation_email, work_email, entree, diet, discussion, cocktail,
      invited_by, guests, guest_approval
    )
    values (
      ${input.code},
      case
        when (select count(*) from plano_registrations where status = 'confirmed') >= ${SEAT_CAP}
        then 'waitlist' else 'confirmed'
      end,
      ${input.confirmationCode},
      ${input.firstName}, ${input.lastName}, ${input.title}, ${input.mobile}, ${input.company},
      ${input.betweenRoles}, ${input.invitationEmail}, ${input.workEmail}, ${input.entree},
      ${input.diet}, ${input.discussion}, ${input.cocktail}, ${input.invitedBy},
      ${guestsJson}::jsonb, ${approval}
    )
    on conflict (code) do update set
      updated_at = now(),
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      title = excluded.title,
      mobile = excluded.mobile,
      company = excluded.company,
      between_roles = excluded.between_roles,
      invitation_email = excluded.invitation_email,
      work_email = excluded.work_email,
      entree = excluded.entree,
      diet = excluded.diet,
      discussion = excluded.discussion,
      cocktail = excluded.cocktail,
      invited_by = excluded.invited_by,
      guests = excluded.guests,
      guest_approval = case
        when jsonb_array_length(excluded.guests) = 0 then 'none'
        when plano_registrations.guests = excluded.guests and plano_registrations.guest_approval = 'approved' then 'approved'
        else 'pending'
      end
    returning
      code, first_name, last_name, invited_by, status, confirmation_code, title, mobile,
      company, between_roles, invitation_email, work_email, entree, diet, discussion,
      cocktail, guests, guest_approval, emailed, notion_url, registered_at
  `;
  const saved = rows[0] as Omit<RegistrationRow, "email" | "created_at"> | undefined;
  if (!saved) throw new Error("Could not save registration");
  const invite = await getInvite(input.code);
  return registrationFrom({
    ...saved,
    email: invite?.email ?? input.invitationEmail,
    created_at: invite?.createdAt ?? saved.registered_at,
  });
}

export async function markDelivery(code: string, input: { emailed?: boolean; notionUrl?: string }) {
  await ensureSchema();
  const sql = db();
  if (input.emailed !== undefined) {
    await sql`update plano_registrations set emailed = ${input.emailed} where code = ${code}`;
  }
  if (input.notionUrl) {
    await sql`update plano_registrations set notion_url = ${input.notionUrl} where code = ${code}`;
  }
}

export async function listInvites(): Promise<Array<Invite & { registered: boolean; status: string }>> {
  await ensureSchema();
  const sql = db();
  const rows = await sql`
    select i.code, i.first_name, i.last_name, i.email, i.invited_by, i.created_at,
           r.status
    from plano_invites i
    left join plano_registrations r on r.code = i.code
    order by i.created_at desc
  `;
  return (rows as Array<InviteRow & { status: string | null }>).map((row) => ({
    ...inviteFrom(row),
    registered: Boolean(row.status),
    status: row.status ?? "invited",
  }));
}

export async function listRegistrations(): Promise<Registration[]> {
  await ensureSchema();
  const sql = db();
  const rows = await sql`
    select r.code, r.first_name, r.last_name, i.email, r.invited_by, i.created_at,
           r.status, r.confirmation_code, r.title, r.mobile, r.company, r.between_roles,
           r.invitation_email, r.work_email, r.entree, r.diet, r.discussion, r.cocktail,
           r.guests, r.guest_approval, r.emailed, r.notion_url, r.registered_at
    from plano_registrations r
    join plano_invites i on i.code = r.code
    order by r.registered_at desc
  `;
  return (rows as RegistrationRow[]).map(registrationFrom);
}

export async function promoteRegistration(code: string): Promise<boolean> {
  await ensureSchema();
  const taken = await confirmedCount(code);
  if (taken >= SEAT_CAP) return false;
  const sql = db();
  const rows = await sql`
    update plano_registrations
    set status = 'confirmed', updated_at = now()
    where code = ${code} and status = 'waitlist'
    returning code
  `;
  return rows.length > 0;
}

export async function deleteRegistration(code: string): Promise<void> {
  await ensureSchema();
  const sql = db();
  await sql`delete from plano_registrations where code = ${code}`;
}

export async function deleteInvite(code: string): Promise<void> {
  await ensureSchema();
  const sql = db();
  await sql`delete from plano_registrations where code = ${code}`;
  await sql`delete from plano_invites where code = ${code}`;
}

export async function setGuestApproval(code: string, approval: "pending" | "approved") {
  await ensureSchema();
  const sql = db();
  await sql`
    update plano_registrations
    set guest_approval = ${approval}, updated_at = now()
    where code = ${code} and guest_approval <> 'none'
  `;
}

export function makeConfirmationCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}
