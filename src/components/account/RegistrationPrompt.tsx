"use client";

import { useEffect, useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import { Dialog } from "@/components/ui/Dialog";
import type { RegistrationPrompt as RegistrationPromptContent } from "@/types";
import styles from "./registration-prompt.module.css";

const shownAtKey = "cc_registration_prompt_shown_at";
const dayInMilliseconds = 86_400_000;

function wasShownRecently(repeatAfterDays: number) {
  const shownAt = Number(window.localStorage.getItem(shownAtKey));
  return Date.now() - shownAt < repeatAfterDays * dayInMilliseconds;
}

/** Never interrupt someone who is typing, using a menu or dialog, or watching a video. */
function visitorIsBusy() {
  return (
    Boolean(document.querySelector("dialog[open]")) ||
    document.body.classList.contains("cc-navigation-drawer-open") ||
    Boolean(document.activeElement?.matches("input, textarea, select")) ||
    Boolean(document.querySelector('[data-playing-video="true"]'))
  );
}

/**
 * Invites a signed-out visitor to register once they have spent the configured
 * time on the homepage. Only time with the tab in view counts. The invitation
 * is then withheld on that device for `repeatAfterDays`.
 */
export function RegistrationPrompt({ prompt }: { prompt: RegistrationPromptContent }) {
  const { state } = useAccountAuth();
  const [open, setOpen] = useState(false);
  const openAuth = useAuthDialog();
  const { delaySeconds, repeatAfterDays } = prompt;

  useEffect(() => {
    if (state !== "unauthenticated" || wasShownRecently(repeatAfterDays)) return;

    let secondsInView = 0;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      secondsInView += 1;
      if (secondsInView < delaySeconds || visitorIsBusy()) return;

      window.clearInterval(timer);
      // Another tab may have shown it while this one was counting.
      if (wasShownRecently(repeatAfterDays)) return;
      window.localStorage.setItem(shownAtKey, String(Date.now()));
      setOpen(true);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [delaySeconds, repeatAfterDays, state]);

  const close = () => setOpen(false);
  const leaveFor = (mode: "register" | "login") => {
    close();
    openAuth({ mode });
  };

  return (
    <Dialog closeOnBackdrop onClose={close} open={open} title={prompt.heading}>
      <div data-registration-prompt>
        <p className={styles.text}>{prompt.text}</p>
        <div className={styles.actions}>
          <button className="button" onClick={() => leaveFor("register")} type="button">{prompt.buttonLabel}</button>
          <button className="button--secondary" onClick={close} type="button">Not now</button>
        </div>
        <p className={styles.signIn}>Already have an account? <button className="inline-link" onClick={() => leaveFor("login")} type="button">Sign in</button></p>
      </div>
    </Dialog>
  );
}
