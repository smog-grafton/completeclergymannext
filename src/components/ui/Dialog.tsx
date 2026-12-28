"use client";

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./button";
import { Icon } from "./icons";
import styles from "./dialog.module.css";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** A sentence under the title, on the coloured band. */
  description?: ReactNode;
  children: ReactNode;
  size?: "regular" | "wide" | "stage";
  /** Off for forms, so a stray tap outside never throws away typed text. */
  closeOnBackdrop?: boolean;
  /**
   * Hides the dialog but keeps its content alive. A payment provider's own
   * window cannot appear above an open modal dialog.
   */
  suspended?: boolean;
  /** The content supplies its own heading and close button. */
  bare?: boolean;
}

/** The site's one modal: centred on large screens, a bottom sheet on phones. */
export function Dialog({ open, ...props }: DialogProps) {
  return open ? createPortal(<OpenDialog {...props} />, document.body) : null;
}

function OpenDialog({ onClose, title, description, children, size = "regular", closeOnBackdrop = false, suspended = false, bare = false }: Omit<DialogProps, "open">) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pressedOutside = useRef(false);
  const hiding = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (suspended) {
      if (dialog.open) {
        hiding.current = true;
        dialog.close();
      }
      return;
    }
    if (dialog.open) return;
    // Keeps the page still when opening the dialog hides the scrollbar.
    if (!document.querySelector("dialog[data-modal][open]"))
      document.documentElement.style.setProperty("--scrollbar-width", `${window.innerWidth - document.documentElement.clientWidth}px`);
    dialog.showModal();
    // Start on the heading so a stray Enter or Space cannot trigger a button.
    (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? headingRef.current)?.focus();
  }, [suspended]);

  return (
    <dialog
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={[styles.dialog, styles[size]].join(" ")}
      data-modal
      onClick={(event) => {
        // The content fills the dialog, so a click on the element itself is the backdrop.
        if (closeOnBackdrop && pressedOutside.current && event.target === event.currentTarget) onClose();
      }}
      onClose={(event) => {
        if (event.target !== event.currentTarget) return;
        if (hiding.current) {
          hiding.current = false;
          return;
        }
        onClose();
        // The page may have asked "are you sure?" and kept it open.
        requestAnimationFrame(() => {
          if (ref.current && !ref.current.open && !hiding.current) ref.current.showModal();
        });
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => { pressedOutside.current = event.target === event.currentTarget; }}
      ref={ref}
    >
      {bare ? (
        <h2 className="sr-only" id={titleId} ref={headingRef} tabIndex={-1}>{title}</h2>
      ) : (
        <div className={styles.banner}>
          <div>
            <h2 className={styles.heading} id={titleId} ref={headingRef} tabIndex={-1}>{title}</h2>
            {description ? <p className={styles.description} id={descriptionId}>{description}</p> : null}
          </div>
          <IconButton aria-label="Close" className={styles.close} onClick={onClose} tone="dark">
            <Icon name="close" size={22} />
          </IconButton>
        </div>
      )}
      {bare ? children : <div className={styles.content}>{children}</div>}
    </dialog>
  );
}
