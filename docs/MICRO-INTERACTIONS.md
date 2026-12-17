# Micro-interactions

Built on Dan Saffer's model: a **trigger** starts it, **rules** decide what
happens, **feedback** shows it, and **loops and modes** cover what repeats or
changes state. Every motion is short (under 400 ms), never blocks input, and
switches off under `prefers-reduced-motion` (global rule in `globals.css`).

| Interaction | Trigger | Rule | Feedback | Where |
| --- | --- | --- | --- | --- |
| Show/hide password | Eye button (click, Enter, Space) | Flips the field between hidden and visible, keeps the caret, hides again when the form is sent | Eye / eye-off icon morph, `aria-pressed`, label "Show password" / "Hide password" | Every password field: sign in (staff, tenants, super admin), sign up, team invite, tenant portal join, reset password, change password (staff and portal) |
| Caps Lock warning | Typing in a password field | Shown only while Caps Lock is on and the field is focused | Amber "Caps Lock is on" | Every password field |
| Live password rules | Typing a new password | Same policy as the server (8+ characters, a letter, a number) | Checklist ticks, four-step strength bar (Too weak / Okay / Good / Strong) | Sign up, reset, join team (new account), tenant join, change password |
| Passwords match | Typing the confirm field | Quiet while the confirm is still a prefix of the password | "Passwords match" / "Passwords don't match yet" | Reset, tenant join, change password |
| Field errors calm down | Editing a field the server flagged | Red ring and message fade as soon as you edit; they come back if the server still disagrees | Fade-in error, one small shake, red to coral | All forms |
| Save confirmation | Server action redirect (`?created=1`, `?saved=1` …) | Shows once, then the flag leaves the address bar so refresh/back/shared links don't repeat it; dismissible | Slide-in strip with icon and close button | All 44 confirmation strips |
| "Money is in" tick | Payment recorded (completed), verified, or sent by a tenant | Only for money moments | Green ring pops and the tick draws itself | Payment details, portal payment details |
| Toasts | Settings saved, mark all read, copy, back online | At most three, repeats refresh instead of stacking, errors stay longer, pause on hover/focus | Navy toast, bottom-centre above the tab bar on phones, bottom-right on desktop | Settings (all tabs), notifications, copy buttons, connection |
| Copy to clipboard | Copy button | Resets after 2 s (loop) | Copy icon morphs to a tick, "Copied", toast | Team invite link, tenant account link, tenant Pay Rent page (MoMo code, MoMo number, bank account) |
| Optimistic message | Send in a thread | Your message shows at once as a "Sending…" bubble; the box locks so it can't be sent twice | Bubble slides in, send icon nudges forward | Staff messages, tenant portal messages |
| Unsaved-changes guard | Leaving a guarded form you typed in (link, reload, close tab) | Only if the form was edited and not yet sent; new tab, download and same-page links pass | Browser "Leave this page?" confirmation | Property, unit, tenant, lease (new, renew, edit), payment, expense, repair, team invite/member/role, settings (profile, organization, rent rules, payment details), new message, tenant pay and repair forms |
| Offline mode | Connection drops / returns | Banner stays while offline | "You're offline …" banner, "Back online" toast | Everywhere |
| Button press | Pressing any button or button link | Scale to 97% while held | Press-down feel | All `Button` / `ButtonLink`, bottom bar, send button |
| More sheet | "More" tab | Escape or tap outside closes it | Fades and slides up | Phone bottom bar |

Already in place before this change and kept: the coral progress bar on every
navigation, per-link spinners, instant nav highlight, page skeletons, and
spinner buttons that block double submits.

Code: `src/components/ui/password-input.tsx`, `src/components/feedback/*`,
`src/lib/{password-rules,toast,flash-params,unsaved}.ts`. Opt a form into the
guard with `data-unsaved-guard`. Call `toast.success("…")` from client code.

Tests: `tests/unit/micro-interactions.test.ts`, `tests/e2e/micro-interactions.spec.ts`.
