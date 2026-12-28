"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { AccountAuthForm, authHeadings, type AuthMode } from "@/components/page/AccountAuthForm";
import { Dialog } from "@/components/ui/Dialog";

interface AuthRequest {
  mode?: AuthMode;
  /** Why the visitor is being asked, for example "Sign in to play this quiz." */
  reason?: string;
  /** Runs after signing in. The visitor stays on the page they were using. */
  onDone?: () => void;
}

const AuthDialogContext = createContext<((request?: AuthRequest) => void) | null>(null);

export function AuthDialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<(AuthRequest & { mode: AuthMode }) | null>(null);
  const done = useRef<(() => void) | undefined>(undefined);
  const open = useCallback((next: AuthRequest = {}) => {
    done.current = next.onDone;
    setRequest({ ...next, mode: next.mode ?? "login" });
  }, []);
  const value = useMemo(() => open, [open]);

  return (
    <AuthDialogContext.Provider value={value}>
      {children}
      <Dialog
        description={request?.mode === "forgot" ? authHeadings.forgot.text : request?.reason ?? (request ? authHeadings[request.mode].text : undefined)}
        onClose={() => setRequest(null)}
        open={request !== null}
        title={request ? authHeadings[request.mode].title : ""}
      >
        {request ? (
          <AccountAuthForm
            key={request.mode}
            mode={request.mode}
            onDone={() => { setRequest(null); done.current?.(); }}
            onModeChange={(mode) => setRequest({ ...request, mode })}
          />
        ) : null}
      </Dialog>
    </AuthDialogContext.Provider>
  );
}

export function useAuthDialog() {
  const open = useContext(AuthDialogContext);
  if (!open) throw new Error("useAuthDialog must be used within AuthDialogProvider.");
  return open;
}

/** Opens the sign-in dialog in place. It is still a real link for new tabs. */
export function AuthLink({ mode = "login", reason, onDone, next, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & AuthRequest & { mode?: "login" | "register"; next?: string }) {
  const open = useAuthDialog();
  return (
    <Link
      {...props}
      href={(mode === "register" ? "/register" : "/login") + (next ? `?next=${encodeURIComponent(next)}` : "")}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open({ mode, reason, onDone });
      }}
    />
  );
}
