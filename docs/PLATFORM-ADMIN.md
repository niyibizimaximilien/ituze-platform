# Platform super admin (`/admin`)

A platform admin sits above every organization. They work in their own console
at `/admin`, separate from the organization roles (owner, manager, finance...).

| Screen | What it does |
| --- | --- |
| Overview | Platform-wide figures from real records: organizations (active, suspended, new this month), staff accounts, tenants with a login, occupancy, rent collected this month and over 6 months, recent admin actions. Sample (demo) organizations are left out and the page says so. |
| Organizations | Every organization with its owner, staff, properties, units, tenants, owner's last sign-in and status. Search by name, owner email or phone. Filter active / suspended / sample. |
| Organization page | Read-only view (no impersonation): stats, team, recent activity, contact, standing history. **Suspend** (reason required) or **Reactivate**. |
| People | Every account in every organization, with roles and status. Filter staff / tenants / suspended / platform admins. |
| Person page | Organizations and roles, recent sign-ins, open sessions. **Suspend** (reason required) or **Reactivate**. |
| Audit log | Every console action: who, what, to whom, why, when, from which IP. Entries can't be edited or deleted (database trigger). |

## What suspension does

**Organization suspended**
- All its sessions are ended at once; its staff and tenants can't sign in.
- Staff see: "*Org*'s Ituze account has been suspended, so its team can't sign in right now. The account owner should contact Ituze support."
- Tenants see: "*Org*'s Ituze account is paused right now, so the tenant portal is closed. Your lease and payment records are safe. Please pay and contact your landlord directly until it reopens."
- Pending team invitations and tenant join links stop working.
- Nothing is deleted. Reactivating restores everything as it was.
- Someone who also belongs to another, active organization signs in to that one.

**Person suspended**: signed out everywhere, can't sign in to any organization,
sees "Your Ituze account has been suspended... Contact Ituze support". Platform
admins can't be suspended from the console (revoke their rights first), and no
admin can suspend themselves or an organization they belong to.

The reason is an internal note for platform admins (audit log + detail page);
the person or organization only sees the standard message. Set `SUPPORT_EMAIL`
to add a contact address to those messages. Standing is only revealed after a
correct password, so the login form can't be used to probe accounts.

## Making the first super admin

There is no screen, API or default password that grants admin rights. It is
done from a computer that has the database credentials (`DATABASE_URL`):

```bash
npm run admin:grant -- you@example.com "Your Name"   # promote or create
npm run admin:list
npm run admin:revoke -- someone@example.com          # also ends their sessions
```

- An existing account is promoted; it sees the console at `/admin` on next sign-in.
- A new email gets an account with an unusable random password and a one-time
  link (24 hours) to choose their own. Set `APP_URL` so the link points at the live site.
- Grants and revocations are written to the audit log as "Command line".
