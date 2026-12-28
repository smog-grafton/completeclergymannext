"use client";

import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import type { RegistrationPrompt as RegistrationPromptContent } from "@/types";
import styles from "./registration-prompt.module.css";

const shownAtKey = "cc_registration_prompt_shown_at";
const dayInMilliseconds = 86_400_000;

function wasShownRecently(repeatAfterDays: number) {
  const shownAt = Number(window.localStorage.getItem(shownAtKey));
  return Date.now() - shownAt < repeatAfterDays * dayInMilliseconds;
}

/** Never interrupt someone who is typing, using the menu, or watching a video. */
function visitorIsBusy() {
  return (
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const textId = useId();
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
      // Keeps the page still when opening the dialog hides the scrollbar.
      document.documentElement.style.setProperty("--scrollbar-width", `${window.innerWidth - document.documentElement.clientWidth}px`);
      dialogRef.current?.showModal();
      // Start on the heading so a stray Enter or Space cannot trigger a button.
      headingRef.current?.focus();
    }, 1000);

    return () => window.clearInterval(timer);
  }, [delaySeconds, repeatAfterDays, state]);

  const close = () => dialogRef.current?.close();

  return (
    <dialog
      aria-describedby={textId}
      aria-labelledby={headingId}
      className={styles.dialog}
      data-registration-prompt
      // The content fills the dialog, so a click on the element itself is the backdrop.
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      ref={dialogRef}
    >
      <div className={styles.banner}>
        <h2 className={styles.heading} id={headingId} ref={headingRef} tabIndex={-1}>{prompt.heading}</h2>
        <IconButton aria-label="Close" className={styles.close} onClick={close} tone="dark">
          <Icon name="close" size={22} />
        </IconButton>
      </div>
      <div className={styles.content}>
        <p className={styles.text} id={textId}>{prompt.text}</p>
        <div className={styles.actions}>
          <Link className={styles.register} href="/register">{prompt.buttonLabel}</Link>
          <button className={styles.dismiss} onClick={close} type="button">Not now</button>
        </div>
        <p className={styles.signIn}>Already have an account? <Link href="/login">Sign in</Link></p>
      </div>
    </dialog>
  );
}
