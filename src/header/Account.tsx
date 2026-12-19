import { LogIn, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { appUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { signInUrl } from '../session/session';
import { useReturnUrl } from '../session/useSession';
import { useTheme } from '../theme/theme';

/** "Masuk": the sign-in page of auth, which comes back to this view. Nothing without an auth service. */
export function SignInLink({ className, icon = false }: { className: string; icon?: boolean }) {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { authUrl } = useAppContext().config;
  const here = useReturnUrl();
  if (!authUrl) return null;
  return (
    <a className={className} href={appUrl(signInUrl(authUrl, here), pref, lang)}>
      {icon ? <LogIn size={18} aria-hidden="true" /> : null}
      {t('account.sign_in')}
    </a>
  );
}

/** Who is signed in, after language and theme (decision 225): the name, the admin for those who may open it, and the way out. */
export function Account() {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { config, session } = useAppContext();
  const here = useReturnUrl();
  const { user } = session;
  if (user === undefined) return null;
  if (user === null) return <SignInLink className="header-control account-tool" icon />;
  return (
    <>
      <a
        className="header-control account-tool account-name"
        href={appUrl(`${config.authUrl}/account`, pref, lang)}
        title={user.display_name}
        aria-label={t('account.name', { name: user.display_name })}
      >
        <UserRound size={18} aria-hidden="true" />
        <span className="account-label">{user.display_name}</span>
      </a>
      {user.admin_url ? (
        <a className="header-control account-tool" href={appUrl(user.admin_url, pref, lang)} aria-label={t('account.admin')} title={t('account.admin')}>
          <ShieldCheck size={18} aria-hidden="true" />
          <span className="account-label">{t('account.admin')}</span>
        </a>
      ) : null}
      <form method="post" action={`${config.authUrl}/v1/session/sign-out`}>
        <input type="hidden" name="return_to" value={here} />
        <button type="submit" className="header-control account-tool" aria-label={t('account.sign_out')} title={t('account.sign_out')}>
          <LogOut size={18} aria-hidden="true" />
          <span className="account-label">{t('account.sign_out')}</span>
        </button>
      </form>
    </>
  );
}
