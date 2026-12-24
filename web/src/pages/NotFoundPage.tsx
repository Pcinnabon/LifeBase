import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { Page } from '@/layout/Page'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <Page title="LifeBase" heading={false} profile>
      <Summary
        art={<UnavailableArt />}
        title={t('notFound.title')}
        text={t('notFound.text')}
      >
        <Button asChild>
          <Link to="/">{t('notFound.home')}</Link>
        </Button>
      </Summary>
    </Page>
  )
}
