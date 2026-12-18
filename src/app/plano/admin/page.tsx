import { headers } from "next/headers";
import { adminConfigured, isAdmin } from "@/lib/plano/auth";
import { CONFIRM_BY, ENTREES, SEAT_CAP, TEAM } from "@/lib/plano/constants";
import { confirmedCount, databaseConfigured, getInvite, listInvites, listRegistrations } from "@/lib/plano/db";
import { holdSeat, login, logout, promote, removeInvite, removeRegistration, reviewGuests } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Plano registrations",
  robots: { index: false, follow: false },
};

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function PlanoAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string }>;
}) {
  const params = await searchParams;
  const ready = adminConfigured() && databaseConfigured();
  const authed = ready && (await isAdmin());

  return (
    <main className="plano-admin">
      <style>{`
        .plano-admin { max-width: 1080px; margin: 0 auto; padding: 32px 20px 80px; color: #102033; }
        .plano-admin h1 { font-size: 28px; margin: 0 0 8px; }
        .plano-admin h2 { font-size: 18px; margin: 28px 0 12px; }
        .plano-admin p { line-height: 1.45; }
        .plano-admin form { display: grid; gap: 12px; }
        .plano-admin .row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .plano-admin label { display: grid; gap: 4px; font-size: 13px; font-weight: 600; }
        .plano-admin input, .plano-admin select { font: inherit; padding: 10px 12px; border: 1px solid #c9d3df; border-radius: 8px; }
        .plano-admin button, .plano-admin .button { font: inherit; background: #081f4b; color: white; border: 0; border-radius: 8px; padding: 10px 14px; cursor: pointer; }
        .plano-admin .quiet { background: transparent; color: #081f4b; border: 1px solid #c9d3df; }
        .plano-admin .banner { background: #e7f6fb; border-radius: 10px; padding: 14px 16px; }
        .plano-admin .warn { background: #fff4e5; border-radius: 10px; padding: 14px 16px; }
        .plano-admin table { width: 100%; border-collapse: collapse; font-size: 14px; }
        .plano-admin th, .plano-admin td { text-align: left; vertical-align: top; border-bottom: 1px solid #e4ebf2; padding: 10px 8px; }
        .plano-admin .inline { display: flex; gap: 8px; align-items: center; }
        .plano-admin code { font-size: 13px; }
        @media (max-width: 800px) { .plano-admin .row { grid-template-columns: 1fr; } }
      `}</style>
      <h1>Plano fireside</h1>
      <p>Hold a seat, then send the personal link. Guests confirm by {CONFIRM_BY}. The first {SEAT_CAP} are seated. Everyone after that is waitlisted.</p>
      {!ready ? (
        <p className="warn">The registration list is not connected yet.</p>
      ) : authed ? (
        <AdminHome created={params.created} error={params.error} />
      ) : (
        <form action={login}>
          {params.error === "password" ? <p className="warn">That password did not match.</p> : null}
          <label>
            Team password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button type="submit">Sign in</button>
        </form>
      )}
    </main>
  );
}

async function AdminHome({ created, error }: { created?: string; error?: string }) {
  const [invites, registrations, seated] = await Promise.all([
    listInvites(),
    listRegistrations(),
    confirmedCount(),
  ]);
  const headerStore = await headers();
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "cciint.com";
  const origin = `${proto}://${host}`;
  const fresh = created ? await getInvite(created) : null;
  const link = fresh ? `${origin}/plano#${fresh.code}` : "";

  return (
    <>
      <form action={logout}>
        <button className="quiet" type="submit">Sign out</button>
      </form>
      {error === "invite" ? <p className="warn">Enter a first name, last name, email, and who is inviting them.</p> : null}
      {error === "save" ? <p className="warn">The seat could not be held. Try again.</p> : null}
      {error === "full" ? <p className="warn">All {SEAT_CAP} seats are taken, so that person stays on the waitlist.</p> : null}
      {link ? (
        <p className="banner">
          Personal link for {fresh?.firstName} {fresh?.lastName}. Send this. It is not emailed automatically.
          <br />
          <input readOnly value={link} style={{ width: "100%", marginTop: 8 }} />
        </p>
      ) : null}

      <h2>Hold a seat</h2>
      <form action={holdSeat}>
        <div className="row">
          <label>
            First name
            <input name="first" required />
          </label>
          <label>
            Last name
            <input name="last" required />
          </label>
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <label>
            Invited by
            <select name="invitedBy" defaultValue="Beau">
              {TEAM.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>
        <button type="submit">Create personal link</button>
      </form>

      <h2>
        Registrations ({seated} of {SEAT_CAP} seated)
      </h2>
      {registrations.length === 0 ? (
        <p>No one has registered yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Guest</th>
              <th>Seat</th>
              <th>Dinner</th>
              <th>Guests</th>
            </tr>
          </thead>
          <tbody>
            {registrations.map((row) => (
              <tr key={row.code}>
                <td>
                  <strong>
                    {row.firstName} {row.lastName}
                  </strong>
                  <br />
                  {row.workEmail}
                  <br />
                  {row.title}, {row.company}
                  <br />
                  {row.mobile}
                  {row.betweenRoles ? <><br />Between roles</> : null}
                  <br />
                  <span>Invited by {row.invitedBy} · {when(row.registeredAt)} CT</span>
                  <br />
                  <code>{row.confirmationCode}</code>
                  {row.emailed ? " · emailed" : " · email not sent"}
                  {row.notionUrl ? (
                    <>
                      {" · "}
                      <a href={row.notionUrl}>Notion</a>
                    </>
                  ) : null}
                </td>
                <td>
                  {row.status === "confirmed" ? "Seated" : "Waitlist"}
                  {row.status === "waitlist" ? (
                    <form action={promote}>
                      <input type="hidden" name="code" value={row.code} />
                      <button className="quiet" type="submit">Move to seated</button>
                    </form>
                  ) : null}
                  <form action={removeRegistration}>
                    <input type="hidden" name="code" value={row.code} />
                    <button className="quiet" type="submit">Remove</button>
                  </form>
                </td>
                <td>
                  {ENTREES[row.entree] ?? row.entree}
                  {row.diet ? <><br />{row.diet}</> : null}
                  <br />
                  Cocktail: {row.cocktail || "Not answered"}
                  {row.discussion ? <><br />{row.discussion}</> : null}
                </td>
                <td>
                  {row.guests.length === 0
                    ? "None"
                    : row.guests.map((guest) => (
                        <div key={`${row.code}-${guest.email}`}>
                          {guest.name}, {guest.title}, {guest.company}
                          <br />
                          {guest.email} · {guest.mobile}
                        </div>
                      ))}
                  {row.guestApproval !== "none" ? (
                    <form className="inline" action={reviewGuests}>
                      <input type="hidden" name="code" value={row.code} />
                      <select name="approval" defaultValue={row.guestApproval}>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                      </select>
                      <button className="quiet" type="submit">Save</button>
                    </form>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Invitations</h2>
      {invites.length === 0 ? (
        <p>No personal links yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Person</th>
              <th>Link</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {invites.map((invite) => (
              <tr key={invite.code}>
                <td>
                  {invite.firstName} {invite.lastName}
                  <br />
                  {invite.email}
                  <br />
                  Invited by {invite.invitedBy}
                </td>
                <td>
                  <code>{`${origin}/plano#${invite.code}`}</code>
                </td>
                <td>
                  {invite.registered ? (invite.status === "confirmed" ? "Seated" : "Waitlist") : "Not registered"}
                  <form action={removeInvite}>
                    <input type="hidden" name="code" value={invite.code} />
                    <button className="quiet" type="submit">Remove</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
