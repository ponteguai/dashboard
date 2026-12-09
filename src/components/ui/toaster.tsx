"use client";

import * as ToastPrimitive from "@radix-ui/react-toast";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { dismissToast, useToasts, type ToastVariant } from "@/hooks/use-toast";

const icons: Record<ToastVariant, React.ReactNode> = {
  success: <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />,
  destructive: <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />,
  default: <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-info" />,
};

/** Mount once in the root layout. */
export function Toaster() {
  const toasts = useToasts();

  return (
    <ToastPrimitive.Provider swipeDirection="right" duration={6000} label="Notificação">
      {toasts.map((item) => (
        <ToastPrimitive.Root
          key={item.id}
          type={item.variant === "destructive" ? "foreground" : "background"}
          onOpenChange={(open) => {
            if (!open) dismissToast(item.id);
          }}
          className="flex w-[22rem] max-w-[calc(100vw-2rem)] items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-lg [animation:toast-in_0.2s_ease-out]"
        >
          {icons[item.variant]}
          <div className="min-w-0 flex-1">
            <ToastPrimitive.Title className="text-sm font-semibold leading-tight">{item.title}</ToastPrimitive.Title>
            {item.description ? (
              <ToastPrimitive.Description className="mt-1 break-words text-xs text-muted-foreground">{item.description}</ToastPrimitive.Description>
            ) : null}
          </div>
          <ToastPrimitive.Close aria-label="Fechar notificação" className="rounded text-muted-foreground hover:text-foreground">
            <X aria-hidden="true" className="size-4" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="fixed bottom-4 right-4 z-[100] m-0 flex list-none flex-col gap-2 p-0 outline-none" />
    </ToastPrimitive.Provider>
  );
}
