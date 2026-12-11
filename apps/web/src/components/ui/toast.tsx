import type {ReactNode} from "react";
import {Toast} from "@base-ui/react/toast";
import {Cancel01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";

import {buttonVariants} from "@/components/ui/button";
import {componentsText} from "@/i18n/messages/components";
import {cn} from "@/lib/utils";

/*
 * One notification system (ARTSV-59.4, after the 21st Sonner toast, built on
 * the base-ui Toast that the product already ships): toasts stack at the
 * bottom centre, a newer one never hides an older Undo, each may carry one
 * action, and every toast can be dismissed. Hover or focus pauses the timer.
 */

function Toaster() {
  const {toasts} = Toast.useToastManager();
  return (
    <Toast.Portal>
      <Toast.Viewport className="as-toast-viewport">
        {toasts.map((toast) => (
          <Toast.Root
            className={cn("as-toast", toast.type === undefined ? undefined : `as-toast--${toast.type}`)}
            data-slot="toast"
            key={toast.id}
            toast={toast}
          >
            <Toast.Content className="as-toast__content">
              <Toast.Title className="as-toast__title" />
              {toast.description === undefined ? null : <Toast.Description className="as-toast__description" />}
            </Toast.Content>
            {toast.actionProps === undefined ? null : (
              <Toast.Action className={cn(buttonVariants({size: "xs", variant: "outline"}), "as-toast__action")} />
            )}
            <Toast.Close aria-label={componentsText.states.dismiss} className="as-toast__close">
              <HugeiconsIcon aria-hidden="true" icon={Cancel01Icon} strokeWidth={1.8} />
            </Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

/** Mount once above every surface that raises a toast. */
function ToastProvider({children}: {readonly children: ReactNode}) {
  return (
    <Toast.Provider limit={3} timeout={6_000}>
      {children}
      <Toaster />
    </Toast.Provider>
  );
}

const useToast = Toast.useToastManager;

export {ToastProvider, useToast};
