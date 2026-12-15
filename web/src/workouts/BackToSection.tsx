import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

/** "← Workouts": back to the section from one of its pages. */
export function BackToSection() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="link" className="h-auto px-0">
      <Link to="/workouts">{t('workouts.backToSection')}</Link>
    </Button>
  )
}
