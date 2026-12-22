import type { ComponentProps, SyntheticEvent } from 'react';
import { useAppContext } from '../AppContext';
import { appUrl, VIEWER_TAB } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/theme';

/** A link to the viewer in the one 3D tab (decision 133), on what this tab shows: the live stream, or the recording at the moment of the press. */
export function ViewerLink({ focus, ...rest }: { focus?: string } & ComponentProps<'a'>) {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { config, player } = useAppContext();
  const href = () => appUrl(config.viewerUrl, pref, lang, { ...(focus && { focus }), replay: player ? player.t0() : 'off' });
  // Pause, speed and jumps move the recording without a render here. A press of any button, the keyboard's click and the context menu all come before the browser reads the address.
  const refresh = (e: SyntheticEvent<HTMLAnchorElement>) => {
    e.currentTarget.href = href();
  };
  return <a href={href()} target={VIEWER_TAB} title={t('link.viewer.tab')} onPointerDown={refresh} onClick={refresh} onContextMenu={refresh} {...rest} />;
}
