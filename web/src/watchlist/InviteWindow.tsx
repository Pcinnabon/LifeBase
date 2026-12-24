import { Mail } from 'lucide-react'
import type { ReactNode } from 'react'
import { Tone } from '@/components/Tone'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'

/** The window of an invitation: whoever invites, where to, and the answers. */
export function InviteWindow({
  picture,
  title,
  who,
  text,
  error,
  brand = false,
  answers = false,
  onClose,
  children,
}: {
  picture?: ReactNode
  title: string
  who?: string
  text?: string
  error?: string
  /** It is about LifeBase itself, not about a watchlist. */
  brand?: boolean
  /** Every button answers, so there is a cross to leave it for later. */
  answers?: boolean
  onClose: () => void
  /** Buttons. */
  children: ReactNode
}) {
  return (
    <Tone section={brand ? undefined : 'watchlist'}>
      <Dialog open onOpenChange={onClose}>
        <DialogContent
          className="text-center"
          showCloseButton={answers}
          {...(who || text ? {} : { 'aria-describedby': undefined })}
        >
          {picture ?? (
            <span className="mx-auto grid size-18 place-items-center rounded-full bg-tone-container text-on-tone-container">
              <Mail aria-hidden="true" className="size-7" />
            </span>
          )}
          <DialogTitle>{title}</DialogTitle>
          {who || text ? (
            <DialogDescription asChild>
              <div className="-mt-2 grid gap-3">
                {who ? (
                  <p className="font-semibold break-words text-foreground">
                    {who}
                  </p>
                ) : null}
                {text ? <p>{text}</p> : null}
              </div>
            </DialogDescription>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>{children}</DialogFooter>
        </DialogContent>
      </Dialog>
    </Tone>
  )
}
