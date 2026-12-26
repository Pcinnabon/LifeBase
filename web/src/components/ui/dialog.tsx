import * as React from 'react'
import { cn } from 'cn'
import { Dialog as DialogPrimitive } from 'radix-ui'

import { XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { swipeToClose } from '@/components/swipeToClose'
import { useTone } from '@/components/useTone'
import { Button } from '@/components/ui/button'
import { shadeStatusBar } from '@/layout/statusBar'
import { useMediaQuery } from '@/lib/useMediaQuery'

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'fixed inset-0 isolate z-50 bg-black/47 duration-(--duration-base) ease-standard data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        className,
      )}
      {...props}
    />
  )
}

/** Where a sheet lies on the bottom edge (the breakpoint `md`). */
const PHONE = '(width < 47.5rem)'

/**
 * A window over the page. A question is a narrow window in the middle. A form or a list
 * is a `sheet`: it rises from the bottom edge of a phone and stands in the middle of a
 * wider screen. Buttons go one under another, the main one first.
 *
 * On a phone a sheet follows the finger down and closes. Its handle shows that and is
 * also the button that closes it for a screen reader, a keyboard or a tap. Elsewhere a
 * window without a button that closes it has a cross (`showCloseButton`).
 */
function DialogContent({
  className,
  children,
  sheet = false,
  showCloseButton = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  sheet?: boolean
  showCloseButton?: boolean
}) {
  const { t } = useTranslation()
  const section = useTone()
  const phone = useMediaQuery(PHONE)
  const handle = phone && sheet
  return (
    <DialogPortal>
      {/* Given here: the portal joins it with a ref of its own. */}
      <DialogOverlay ref={shadeStatusBar} />
      <DialogPrimitive.Content
        ref={handle ? swipeToClose : undefined}
        data-slot="dialog-content"
        data-section={section}
        data-sheet={sheet || undefined}
        // The window itself takes the focus, not its first field: that would open the
        // keyboard of a phone. A field with autoFocus keeps it.
        onOpenAutoFocus={
          sheet
            ? (event) => {
                event.preventDefault()
                if (event.currentTarget instanceof HTMLElement) {
                  event.currentTarget.focus()
                }
              }
            : undefined
        }
        className={cn(
          'fixed top-1/2 left-1/2 z-50 grid max-h-[94dvh] -translate-x-1/2 -translate-y-1/2 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto overscroll-contain rounded-xl bg-popover p-6 text-base text-popover-foreground duration-(--duration-base) ease-standard outline-none data-closed:duration-(--duration-fast) data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
          // The last button is only text: it brings its own air.
          'has-[[data-slot=dialog-footer]>[data-variant=ghost]:last-child]:pb-3',
          sheet
            ? 'flex w-[min(30rem,92vw)] flex-col *:shrink-0 max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none max-md:px-4 max-md:pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-md:duration-(--duration-sheet) max-md:ease-sheet max-md:data-open:fade-in-100 max-md:data-open:slide-in-from-bottom max-md:data-closed:fade-out-100 max-md:data-closed:slide-out-to-bottom md:data-open:zoom-in-[0.96] md:data-closed:zoom-out-[0.96]'
            : 'w-[min(22.5rem,90%)] data-open:zoom-in-[0.96] data-closed:zoom-out-[0.96]',
          className,
        )}
        {...props}
      >
        {handle ? (
          // Stays at the top edge while a long sheet is scrolled under it.
          <DialogPrimitive.Close
            data-slot="sheet-handle"
            aria-label={t('common.close')}
            className="sticky -top-6 z-10 -mx-4 -mt-6 -mb-4 grid h-6 place-items-center bg-popover outline-none before:h-1 before:w-9 before:rounded-full before:bg-(--outline) focus-visible:before:outline-2 focus-visible:before:outline-offset-3 focus-visible:before:outline-focus"
          />
        ) : null}
        {children}
        {showCloseButton && !handle && (
          <DialogPrimitive.Close data-slot="dialog-close" asChild>
            <Button
              variant="ghost"
              className="absolute top-3 right-2 text-muted-foreground"
              size="icon"
            >
              <XIcon />
              <span className="sr-only">{t('common.close')}</span>
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('grid gap-2', className)}
      {...props}
    />
  )
}

/** The buttons of a window, full width: the main one first, the way out last. */
function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('mt-1 grid gap-3', className)}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        'text-xl/6.5 font-bold text-balance break-words in-data-[slot=dialog-content]:has-[~[data-slot=dialog-close]]:pr-10',
        className,
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-[0.9375rem]/5.5 text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
