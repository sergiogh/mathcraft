"use client";
import { logout, LOGOUT_FAILED } from "@/client/logout";

export function GuardianSignOut({ email }: { email: string }) {
  return <button className="btn ghost" onClick={async () => { if (!(await logout())) alert(LOGOUT_FAILED); }} title={email}>Cerrar sesión</button>;
}
