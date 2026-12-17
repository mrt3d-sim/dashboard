import logoDark from '../assets/brand/logo-dark.png';
import logoLight from '../assets/brand/logo-light.png';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/theme';

export function BrandMark() {
  const { t } = useI18n();
  const { resolved } = useTheme();
  return (
    <>
      <span className="brand-logo">
        <img src={resolved === 'dark' ? logoDark : logoLight} alt={t('brand.logo_alt')} height={22} />
      </span>
      <span className="brand-title">{t('app.title')}</span>
    </>
  );
}
