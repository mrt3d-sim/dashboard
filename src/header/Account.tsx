import { ChevronDown, LogIn, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { useAppContext } from '../AppContext';
import { appUrl } from '../config';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { initials, signInUrl, type SessionUser } from '../session/session';
import { useReturnUrl } from '../session/useSession';
import { useTheme } from '../theme/theme';
import { useMenuButton } from './Menu';

/** The roles auth starts with; one that the owner made has no name here and shows its code. */
const ROLE_NAMES: Partial<Record<string, MessageKey>> = {
  owner: 'role.owner',
  editor: 'role.editor',
  operator: 'role.operator',
  viewer: 'role.viewer',
};

/** "Masuk": the sign-in page of auth, which comes back to this view. Nothing without an auth service. */
export function SignInLink({ className, icon = false }: { className: string; icon?: boolean }) {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { authUrl } = useAppContext().config;
  const here = useReturnUrl();
  if (!authUrl) return null;
  return (
    <a className={className} href={appUrl(signInUrl(authUrl, here), pref, lang)}>
      {icon ? <LogIn size={16} aria-hidden="true" /> : null}
      {t('account.sign_in')}
    </a>
  );
}

/** A link answers Enter only; an item of a menu answers Space too. */
const pressOnSpace = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key !== ' ') return;
  e.preventDefault();
  e.currentTarget.click();
};

/** Account menu (DESIGN "Shared controls", decision 252): who is signed in, their account, the admin for those who may open it, and the way out. */
function AccountMenu({ user }: { user: SessionUser }) {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { authUrl } = useAppContext().config;
  const here = useReturnUrl();
  const { open, root, buttonProps, menuProps } = useMenuButton();
  const { id } = menuProps;
  const name = user.display_name;
  const label = t('account.name', { name });
  // Only a picture that auth serves (contract 0.4.0); the initials stay below it.
  const picture = user.avatar_url?.startsWith(`${authUrl}/avatars/`) ? user.avatar_url : null;
  // An auth from before contract 0.2.0 sends no roles.
  const roles = ((user.roles as string[] | undefined) ?? []).map((code) => (ROLE_NAMES[code] ? t(ROLE_NAMES[code]) : code)).join(', ');
  return (
    <div className="menu-root" ref={root}>
      <button {...buttonProps} className="header-control account-button" aria-label={label}>
        <span className="avatar" aria-hidden="true">
          {initials(name)}
          {picture ? <img src={picture} alt="" onError={(e) => (e.currentTarget.hidden = true)} /> : null}
        </span>
        <span className="tool-label" aria-hidden="true">
          {name}
        </span>
        <ChevronDown className="menu-chevron" size={16} aria-hidden="true" />
        <span className="tip" aria-hidden="true">
          {label}
        </span>
      </button>
      {open ? (
        <div className="menu account-menu">
          <p id={`${id}-who`} className="account-who">
            <b>{name}</b>{' '}
            {roles ? <span>{roles}</span> : null}
          </p>
          <div {...menuProps} aria-label={label} aria-describedby={`${id}-who`}>
            <a role="menuitem" tabIndex={-1} className="menu-item" href={appUrl(`${authUrl}/account?${new URLSearchParams({ return_to: here })}`, pref, lang)} onKeyDown={pressOnSpace}>
              <UserRound size={16} aria-hidden="true" />
              {t('account.mine')}
            </a>
            {user.admin_url ? (
              <a role="menuitem" tabIndex={-1} className="menu-item" href={appUrl(user.admin_url, pref, lang)} onKeyDown={pressOnSpace}>
                <ShieldCheck size={16} aria-hidden="true" />
                {t('account.admin')}
              </a>
            ) : null}
            <form role="none" method="post" action={appUrl(`${authUrl}/v1/session/sign-out`, pref, lang)}>
              <input type="hidden" name="return_to" value={here} />
              <button type="submit" role="menuitem" tabIndex={-1} className="menu-item">
                <LogOut size={16} aria-hidden="true" />
                {t('account.sign_out')}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Last in the header: "Masuk" for a visitor, the account menu for a signed-in person, nothing before auth has answered. */
export function Account() {
  const { user } = useAppContext().session;
  if (user === undefined) return null;
  return user === null ? <SignInLink className="btn sign-in" icon /> : <AccountMenu user={user} />;
}
