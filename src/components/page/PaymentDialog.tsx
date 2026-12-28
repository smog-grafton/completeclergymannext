"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { PaymentCheckout, type PaymentCheckoutProps } from "./PaymentCheckout";

type PaymentDialogProps = Omit<PaymentCheckoutProps, "onFinished" | "onProviderWindow"> & { open: boolean; onClose: () => void; heading?: string };

/** Checkout without leaving the page. It steps aside for the provider's window. */
export function PaymentDialog({ open, onClose, heading = "Checkout", ...checkout }: PaymentDialogProps) {
  const [providerOpen, setProviderOpen] = useState(false);
  const close = () => { setProviderOpen(false); onClose(); };
  return (
    <Dialog onClose={close} open={open} suspended={providerOpen} title={heading}>
      <PaymentCheckout {...checkout} onFinished={close} onProviderWindow={setProviderOpen} />
    </Dialog>
  );
}
