# Design coverage

Every screen in the brief, the mockup it follows, and when it is built. Nothing
in the 27 mockups is dropped. Where a screen has no mockup, it is designed in
the same visual language (navy + coral + lavender, S-curve panels, icon tiles,
pill badges) and listed as "designed".

Mockup numbers are the files `ituze platform (N).png` (1–20 mobile, 21–26 desktop, 27 logo).

| # | Screen (brief §5) | Mobile | Desktop | Phase | Status |
|---|---|---|---|---|---|
| 1 | Login | designed (onboarding style) | designed (split panel) | 1 | ✅ built |
| 2 | Registration / invitation | designed | designed | 1 | ✅ built |
| 3 | Forgot password | designed | designed | 1 | ✅ built |
| 4 | Password reset | designed | designed | 1 | ✅ built |
| – | Welcome / onboarding | **4** | designed | 1 | ✅ built |
| 5 | Portfolio dashboard | **3** | designed (21/23 language) | 1 | ✅ built, live figures |
| 6 | Properties overview | **10** | designed (table) | 2 | ✅ built |
| 7 | Property details | **7** | designed | 2 | ✅ built |
| 8 | Add property | **2** | designed | 2 | ✅ built |
| 9 | Edit property | 2 (prefilled) | designed | 2 | ✅ built |
| 10 | Rental unit setup | **9** | designed | 2 | ✅ built |
| 11 | Rental unit details | designed | designed | 2 | ✅ built |
| 12 | Occupied unit overview | **8** | designed | 2 | ✅ built |
| 13 | Tenant management | **6** | designed | 2 | ✅ built |
| 14 | Add tenant | **1** | designed | 2 | ✅ built |
| 15 | Tenant profile | **5** | designed | 2 | ✅ built |
| 16 | Tenant rental account | designed (5 extended) | designed | 3 | ✅ built (tenant profile + /arrears/[tenant]) |
| 17 | Lease overview | **11** | **25** | 3 | ✅ built |
| 18 | Create lease | designed | designed | 3 | ✅ built |
| 19 | Lease details | **17** | designed | 3 | ✅ built |
| 20 | Edit / renew lease | 17 → form | designed | 3 | ✅ built |
| 21 | Rent collection | **15** | **21** | 3 | ✅ built |
| 22 | Payment details | **14** | designed | 3 | ✅ built |
| 23 | Payment receipt | designed (printable) | designed | 3 | ✅ built |
| 24 | Outstanding rent & arrears | designed (15 "Due" tab) | designed | 3 | ✅ built |
| – | Record payment | **13** | 21 side panel | 3 | ✅ built |
| – | Transaction history | **12** | 21 table | 3 | ✅ built |
| 25 | Expense overview | designed | **26** | 4 | ✅ built |
| 26 | Add expense | designed | designed | 4 | ✅ built |
| 27 | Expense details | designed | designed | 4 | ✅ built |
| 28 | Financial reports | **20** | **23** | 4 | ✅ built |
| 29 | Maintenance overview | **18** | **22** | 4 | ✅ built |
| 30 | Create maintenance request | designed | designed | 4 | ✅ built |
| 31 | Maintenance request details | **19** | 22 side panel | 4 | ✅ built |
| 32 | Assign maintenance task | designed | 22 "Assign Technician" | 4 | ✅ built |
| 33 | Maintenance history | designed | designed | 4 | ✅ built |
| 34 | Notifications | designed | designed | 5 | ✅ built |
| 35 | Tenant messaging | designed | designed (23 "Messages") | 5 | ✅ built |
| 36 | Team management | designed | **24** team card | 5 | ✅ built |
| 37 | Staff profile | designed | designed | 5 | ✅ built |
| 38 | Roles & permissions | designed | 24 → designed | 5 | ✅ built |
| 39 | Account settings | **16** | **24** | 5 | ✅ built |
| 40 | Organization settings | 16 → designed | **24** org card | 5 | ✅ built |

## Phase 6: testing and deployment

Every screen above is opened by the browser tests on a 1440×900 desktop and an
iPhone 13, for the role that uses it, and must fit the screen with the right
layout (sidebar on desktop, bottom bar on phone). Screenshots of all of them
are produced on each run (`test-results/screens/`). Added screens: a branded
"Page not found" (staff, portal and public versions), used both for missing
records and for records of another organization. Operations route:
`/api/health`. See `docs/TESTING.md` and `docs/DEPLOYMENT.md`.

## Tenant portal routes

No mockup covers the tenant side, so these screens are designed in the same language (navy hero cards, white card rows, coloured bottom tiles) with a full-width desktop layout.

| Route | Screen |
|---|---|
| `/join?token=` | Tenant opens their account from the manager's link and chooses a password |
| `/portal` | Home: rent due or overdue (or paid up), lease summary, payments waiting for confirmation, quick actions, recent payments, repairs |
| `/portal/lease` (`?id=`) | Lease terms, deposit, documents, rent schedule with live status |
| `/portal/payments` (`?show=pending/paid`), `/portal/payments/[id]` | Payment history with receipts; one payment with what it paid for, status and balance |
| `/portal/pay` | Where to send money (org MoMo / bank details) and the "I paid" form: method, amount, transaction ID, date, optional screenshot |
| `/portal/repairs` (`?tab=open/done`), `/portal/repairs/new`, `/portal/repairs/[id]` | Report a problem with urgency and photos; follow it Sent → Approved → Being fixed → Done |
| `/portal/messages` | One conversation with the management team |
| `/portal/notifications`, `/portal/account` | Updates on payments, repairs and messages; profile, manager contacts, password, notification choices, sign out |
| `/receipts/[id]` | Same printable receipt, for the tenant's own payments |

Staff side: the tenant profile has a "Tenant account" card (open account, share the one-time link by WhatsApp / SMS / copy, new link, close access). Payments a tenant sends arrive as Pending with their screenshot for a verifier; repairs arrive as new requests; messages arrive in Messages, and the WhatsApp / SMS hand-off is replaced by a note that the tenant reads it in the app.

Rules: tenants sign in with their email, or their phone number when they have no email. A tenant only ever reaches their own lease, payments, receipts, repairs, files and conversation; staff pages and staff actions refuse tenant accounts, and tenants never receive staff alerts or appear in staff pickers. A payment sent from the portal is never counted until someone with "verify payments" confirms it.

## Phase 5 routes

| Route | Screen | Mockup |
|---|---|---|
| `/notifications` (`?tab=unread`), `/notifications/[id]` | Alerts grouped Today / Yesterday / Earlier, mark all read; opening one marks it read and goes to the record | designed |
| `/messages` (`?filter=tenants/team/unread`, `?q=`), `/messages/new` (`?tenant=`), `/messages/[id]` | Conversations with tenants (one thread per tenant, sent on with one tap by WhatsApp / SMS) and private team threads; unread per person | 23 "Messages" |
| `/team`, `/team/invite`, `/team/[id]` | Team members, pending invitations (link to copy or share on WhatsApp), staff profile with role, property access, open jobs, activity; deactivate / reactivate | 24 team card |
| `/team/roles`, `/team/roles/new`, `/team/roles/[id]` | Roles with member counts; permission matrix by module; custom roles; reset built-in roles | 24 "Roles & Permissions" |
| `/settings` | General: profile, organization, team, links (phone list from 16) | 16, 24 |
| `/settings/profile`, `/settings/security` | Profile and photo; change password; signed-in devices; sign-in activity | 24 "Security" |
| `/settings/notifications`, `/settings/organization`, `/settings/payments`, `/settings/legal` | Notification choices; organization details, logo and default grace days; MoMo / bank details printed on receipts; data policy | 16, 24 |
| `/search?q=` | Global search across tenants, properties, units, leases, payments, repairs and expenses, within the role's rights | designed |

Rules: alerts go to the people who can act (verifiers for pending payments, approvers for leases and expenses, managers for new and completed repairs, the technician for an assignment, the recorder when their expense is decided, team managers when someone joins), never to the person who caused them, and each person can turn types off. Role changes apply on the next page load. There is always at least one Admin, nobody can change their own role, and deactivating someone signs them out at once.

## Phase 4 routes

| Route | Screen | Mockup |
|---|---|---|
| `/maintenance` (`?tab=open/progress/done`, `?q=`) | Requests: KPI cards, tabs, table with technician, priority, status | 18, 22 |
| `/maintenance/new` (`?unit=`, `?property=`) | Log a repair: property, unit, category, priority, estimate, up to 4 photos | designed |
| `/maintenance/[id]` | Request details: facts, call tenant / technician, Reported → Assigned → Completed tracker, photos, costs booked, full status history, assign / update status | 19, 22 side panel |
| `/expenses` (`?status=`, `?category=`, `?property=`, `?month=`) | Expenses: this month / year / pending, monthly spending, categories, filtered table | 26 |
| `/expenses/new` (`?repair=`, `?property=`), `/expenses/[id]`, `/expenses/[id]/edit` | Add, view (receipt photo), approve / reject / void, edit while pending | designed |
| `/reports` (`?tab=income/expenses/properties`, `?range=` or `?from=&to=`) | Financial reports: KPI cards vs previous period, revenue & expenses, income by property type, property performance, categories, recent expenses | 20, 23 |
| `/reports/export?format=xlsx|pdf` | Excel workbook (Summary, Monthly, Properties, Categories, Payments, Expenses) or PDF summary for the period | 23 "Export Report" |

Rules: income in reports is completed payments received in the period; expenses are approved expenses paid in the period; pending, rejected and voided expenses never count. Completing a repair can book its cost as an expense once (approved at once for approvers, else pending). Technicians see only the jobs assigned to them, and can start and finish them; only managers approve, reject or reopen. Status changes and expense decisions are guarded so two people acting at once can't both win. The dashboard quick actions include "Log repair".

## Phase 3 routes

| Route | Screen | Mockup |
|---|---|---|
| `/leases` | Lease overview: tabs All / Active / Expiring Soon / Renewal / Pending / Ended, KPI cards, expiring list | 11, 25 |
| `/leases/new` (`?tenant=`, `?unit=`) | Create lease (active at once for approvers, else pending + unit reserved) | designed |
| `/leases/[id]` | Lease details: rent, deposit, dates, renewal status, terms, schedule, payments, approve / terminate | 17 |
| `/leases/[id]/renew`, `/leases/[id]/edit` | Renew (new lease from old end + 1 day), edit terms | 17 → form |
| `/payments` | Overview: collected (vs last month), pending, overdue, month due, recent, Collect Rent panel | 15, 21 |
| `/payments/new` (`?lease=`) | Record payment: tenant → unit → billing period, MoMo/bank transaction ID required | 13 |
| `/payments/[id]` | Payment details, allocations, verify / reject / reverse, Send Receipt (WhatsApp / SMS / print) | 14 |
| `/receipts/[id]` | Printable receipt (outside the app shell) | designed |
| `/payments/history`, `/payments/export` | Transaction history grouped Today / This Week / Earlier, filters, CSV | 12 |
| `/payments/due` | Rent due this week / 30 days / overdue with reminders | 15 "Due" |
| `/arrears`, `/arrears/[tenantId]` | Arrears by tenant, ageing 0–30 / 31–60 / 60+, follow-up log, promises to pay | designed |

Rules: payments are allocated to rent periods inside one transaction with the rows locked; a payment larger than the lease still owes is refused; a transaction ID can be recorded once per method; a repeated submit returns the first payment. Reversal restores the rent owed and voids the receipt but keeps the record. Every reminder press is logged as a follow-up. A renewed lease stays Active until its end date, then closes as Renewed.

## Phase 2 routes

| Route | Mockup | Notes |
|---|---|---|
| `/properties` | 10 | Phone list; desktop card grid with occupancy bar and rent roll |
| `/properties/new`, `/properties/[id]/edit` | 2 | Photo upload, unit-count stepper, rent range; archive from edit |
| `/properties/[id]` | 7 | Occupancy, monthly income, due payments, open repairs, units |
| `/units` | 9 | Unit Setup; desktop table with status tabs and property filter |
| `/units/new`, `/units/[id]/edit` | designed | Add one unit or several (A1–A4) at once |
| `/units/[id]` | designed | Current tenant, balance, lease history, repairs |
| `/units/occupied` | 8 | Due soon / recently paid; WhatsApp and SMS reminders on desktop |
| `/tenants` | 6 | All / Active / New (last 30 days); rent state per tenant |
| `/tenants/new` | 1 | With a unit: starts the lease, rent schedule, marks unit occupied |
| `/tenants/[id]`, `/tenants/[id]/edit` | 5 | Latest payment, balance, lease end, notes, reminders |

Dashboard extras (approved 2026-12-16): today's to-do, collection rate vs
last month, arrears ageing, vacancy cost, net income per property, rent
calendar, quick actions and WhatsApp/SMS reminders. Each panel prints its
data source. Record payment and log repair join Quick actions in Phases 3–4.

## Decisions on mockup inconsistencies

- **Currency.** Mobile mockups show `$`; desktop and Property Details show RWF.
  Everything uses RWF (`RWF 1,250,000`), as agreed.
- **Logo.** App screens use a coral house outline; mockup 27 is a four-part
  mark. Screens use the house (as the mockups do); the four-part mark is kept
  in `components/brand/logo.tsx` for when an SVG master is supplied.
- **Mobile navigation.** Mockup 5 shows four bottom tiles (Home, Properties,
  Tenants, Payments). A fifth "More" tile opens the remaining modules so no
  page is unreachable on a phone.
- **"Upgrade Plan" cards** in the desktop sidebar become "Add Property", since
  there's no paid plan in the brief.
- **Add Tenant creates the lease.** Mockup 1 asks for unit, move-in date and
  rent, so saving with a unit starts a 12-month lease (end date editable)
  and its monthly rent schedule. Without a unit the tenant is a prospect.
- **Avatars.** Mockups show illustrated faces; the app shows the uploaded
  photo, or the person's initials on a soft colour.
- **Sample counts** in the mockups (12 tenants, 41/48 units...) are design
  placeholders; real screens show database counts.
