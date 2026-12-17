import { Laptop, LogIn, ShieldAlert, ShieldCheck, Smartphone } from "lucide-react";
import { Screen } from "@/components/layout/screen";
import { Card, CardHeader } from "@/components/ui/card";
import { ActionButton } from "@/components/forms/action-forms";
import { PasswordForm } from "@/components/forms/settings-forms";
import { SettingsTabs } from "@/components/settings/bits";
import { timeAgo } from "@/lib/format";
import { currentSessionToken, requireActor } from "@/server/auth/current";
import { hashToken } from "@/server/auth/tokens";
import { deviceName, securityOverview } from "@/server/services/settings";
import { changePasswordAction, signOutOthersAction } from "../actions";

export const metadata = { title: "Security" };

const LABEL: Record<string, string> = { "auth.login": "Signed in", "auth.login_failed": "Wrong password", "auth.locked": "Account locked after failed tries", "auth.password_change": "Password changed", "auth.password_reset": "Password reset by email", "auth.sessions_revoked": "Signed out other devices" };

export default async function SecurityPage() {
  const actor = await requireActor();
  const token = await currentSessionToken();
  const { sessions, activity } = await securityOverview(actor, token ? hashToken(token) : null);
  const others = sessions.filter((s) => !s.current).length;
  const devices = (
    <Card>
      <CardHeader title={`Signed-in devices (${sessions.length})`} />
      <ul className="divide-y divide-lavender-200">
        {sessions.map((s) => {
          const mobile = /Android|iPhone|iPad/i.test(s.userAgent ?? "");
          const Icon = mobile ? Smartphone : Laptop;
          return (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-lavender-200 text-navy-700"><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-navy-900">{deviceName(s.userAgent)}{s.current && <span className="ml-2 rounded-full bg-success-50 px-2 py-0.5 text-xs text-success-700">This device</span>}</span><span className="block text-xs text-muted">Active {timeAgo(s.lastSeenAt)}{s.ipAddress ? ` · ${s.ipAddress}` : ""}</span></span>
            </li>
          );
        })}
      </ul>
      {others > 0 && <div className="mt-4"><ActionButton action={signOutOthersAction} label={`Sign out ${others} other ${others === 1 ? "device" : "devices"}`} variant="outline" /></div>}
    </Card>
  );
  const log = (
    <Card>
      <CardHeader title="Sign-in activity" />
      {activity.length === 0 ? <p className="text-sm text-muted">No activity yet.</p> : (
        <ol className="space-y-3">
          {activity.map((a) => {
            const bad = a.action === "auth.login_failed" || a.action === "auth.locked";
            const Icon = bad ? ShieldAlert : a.action === "auth.login" ? LogIn : ShieldCheck;
            return (
              <li key={a.id} className="flex items-center gap-3 text-sm">
                <Icon className={bad ? "size-4 text-danger-600" : "size-4 text-lavender-600"} />
                <span className="min-w-0 flex-1"><span className="text-navy-900">{LABEL[a.action] ?? a.action}</span><span className="block truncate text-xs text-muted">{deviceName(a.userAgent)}{a.ipAddress ? ` · ${a.ipAddress}` : ""}</span></span>
                <span className="shrink-0 text-xs text-muted">{timeAgo(a.createdAt)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
  return (
    <Screen title="Security" subtitle="Password, signed-in devices and sign-in activity." back="/settings" mobileSearch={false}>
      <div className="mb-6 hidden lg:block"><SettingsTabs active="security" team={actor.permissions.has("team.view")} /></div>
      <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-6"><Card><CardHeader title="Change Password" /><PasswordForm action={changePasswordAction} /></Card></div>
        <div className="space-y-6">{devices}{log}</div>
      </div>
    </Screen>
  );
}
