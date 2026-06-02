import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthMode } from "@/lib/market-types";
import { cn } from "@/lib/utils";

export function AuthPanel({
  authMode,
  email,
  password,
  isSubmitting,
  onAuthModeChange,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: {
  authMode: AuthMode;
  email: string;
  password: string;
  isSubmitting: boolean;
  onAuthModeChange: (mode: AuthMode) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Card className="bg-slate-950/80">
      <CardHeader>
        <CardTitle>{authMode === "register" ? "Create account" : "Welcome back"}</CardTitle>
        <CardDescription>Sign in before managing owned Prime parts.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/10 p-1">
          {(["login", "register"] as AuthMode[]).map((mode) => (
            <Button key={mode} type="button" variant="ghost" onClick={() => onAuthModeChange(mode)} className={cn("capitalize", authMode === mode && "bg-cyan-300 text-slate-950 hover:bg-cyan-200 hover:text-slate-950")}> 
              {mode}
            </Button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="auth-email">Email or username</Label>
            <Input id="auth-email" value={email} onChange={(event) => onEmailChange(event.target.value)} autoComplete="username" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="auth-password">Password</Label>
            <Input id="auth-password" value={password} onChange={(event) => onPasswordChange(event.target.value)} type="password" autoComplete={authMode === "register" ? "new-password" : "current-password"} required />
          </div>
          <Button className="w-full" type="submit" disabled={isSubmitting}>{isSubmitting ? (authMode === "register" ? "Creating account..." : "Logging in...") : authMode === "register" ? "Create account" : "Login"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
