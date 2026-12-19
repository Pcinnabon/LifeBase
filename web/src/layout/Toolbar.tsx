import { useState, useEffect } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { UserAvatar } from '@/profile/UserAvatar'
import { ThemeToggle } from '@/theme/ThemeToggle'
import { Button } from '@/components/ui/button'

interface Props {
  title: string
  today?: boolean
  hero?: boolean
  back?: string
  close?: string
  profile?: boolean
}
export function Toolbar({ title, today, hero, back, close, profile }: Props) {
  const { t, i18n } = useTranslation()
  const user = useCurrentUser()
  const save = useSaveProfile()
  const [date, setDate] = useState(() => new Date())
  useEffect(() => {
    if (!today) return undefined
    const timer = setInterval(() => setDate(new Date()), 60000)
    return () => clearInterval(timer)
  }, [today])
  const Title = close ? 'div' : 'h1'
  return (
    <header
      data-section={hero ? 'workouts' : undefined}
      className="app-toolbar group/header sticky top-0 z-10 flex items-center gap-2 bg-card pl-5 pr-3"
    >
      {back && (
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="absolute left-1 size-11"
        >
          <Link to={back} aria-label={t('common.back')}>
            <ArrowLeft />
          </Link>
        </Button>
      )}
      <div
        className={`min-w-0 flex-1 transition-[padding] duration-(--duration-base) ease-standard ${back ? 'pl-8' : 'pl-0'}`}
      >
        <Title
          key={title}
          className={`screen-in font-heading font-bold ${back ? 'text-base leading-tight break-words' : 'truncate text-lg'}`}
        >
          {title}
        </Title>
        {today && (
          <p className="text-sm first-letter:uppercase">
            {new Intl.DateTimeFormat(i18n.language, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              timeZone: user.timezone ?? undefined,
            }).format(date)}
          </p>
        )}
      </div>
      <div className="hidden md:block">
        <ThemeToggle onChange={(theme) => save.mutate({ data: { theme } })} />
      </div>
      {close ? (
        <Button variant="ghost" asChild size="icon" className="size-11">
          <Link to={close} aria-label={t('nav.close')}>
            <X />
          </Link>
        </Button>
      ) : (
        !profile && (
          <Link to="/profile" aria-label={t('nav.profile')}>
            <UserAvatar user={user} />
          </Link>
        )
      )}
    </header>
  )
}
