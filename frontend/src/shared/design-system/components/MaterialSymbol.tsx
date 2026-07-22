import React from 'react';

export type MaterialSymbolName =
  | 'person'
  | 'shield'
  | 'devices'
  | 'notifications'
  | 'palette'
  | 'history'
  | 'settings'
  | 'lock'
  | 'lock_reset'
  | 'verified_user'
  | 'badge'
  | 'edit'
  | 'logout'
  | 'schedule'
  | 'mail'
  | 'school'
  | 'business'
  | 'extension'
  | 'science'
  | 'tune'
  | 'close'
  | 'group'
  | 'trending_up'
  | 'arrow_back'
  | 'arrow_forward'
  | 'check_circle'
  | 'radio_button_unchecked'
  | 'menu_book'
  | 'cloud'
  | 'storage'
  | 'folder'
  | 'dns'
  | 'assignment'
  | 'warning'
  | 'new_releases'
  | 'sync'
  | 'schedule'
  | 'star_rate'
  | 'person'
  | 'error'
  | 'support_agent'
  | 'monitoring'
  | 'history'
  | 'notifications_active'
  | 'admin_panel_settings'
  | 'insights'
  | 'refresh'
  | 'more_vert'
  | 'search'
  | 'filter_list'
  | 'download'
  | 'upload'
  | 'delete'
  | 'add'
  | 'edit'
  | 'visibility'
  | 'block'
  | 'lock'
  | 'vpn_key'
  | 'badge'
  | 'verified_user'
  | 'cancel'
  | 'check'
  | 'close'
  | 'arrow_back'
  | 'arrow_forward'
  | 'arrow_upward'
  | 'arrow_downward'
  | 'first_page'
  | 'last_page'
  | 'chevron_left'
  | 'chevron_right'
  | 'expand_more'
  | 'expand_less'
  | 'more_horiz'
  | 'home'
  | 'dashboard'
  | 'people'
  | 'groups'
  | 'business'
  | 'apartment'
  | 'location_city'
  | 'map'
  | 'layers'
  | 'widgets'
  | 'apps'
  | 'rocket_launch'
  | 'flag'
  | 'emoji_events'
  | 'military_tech'
  | 'trending_down'
  | 'trending_flat'
  | 'calendar_today'
  | 'add_circle'
  | 'remove_circle'
  | 'person_add'
  | 'person_remove'
  | 'restore'
  | 'language'
  | 'tag'
  | 'fingerprint'
  | 'login'
  | 'logout'
  | 'database'
  | 'description'
  | 'help'
  | 'topic'
  | 'cache'
  | 'quiz'
  | 'stars'
  | 'grade'
  | 'letter'
  | 'template'
  | 'feature'
  | 'navigation'
  | 'email'
  | 'rule'
  | 'proposal'
  | 'backup'
  | 'invitation'
  | 'unknown'
  | 'server'
  | 'event'
  | 'critical'
  | 'education'
  | 'section'
  | 'lesson'
  | 'program'
  | 'curriculum';

interface MaterialSymbolProps {
  name: MaterialSymbolName;
  size?: number;
  filled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const MaterialSymbol: React.FC<MaterialSymbolProps> = ({
  name,
  size = 20,
  filled = false,
  className,
  style,
}) => {
  return (
    <span
      className={`material-symbols-rounded${className ? ` ${className}` : ''}`}
      style={{
        fontSize: size,
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' ${size}`,
        lineHeight: 1,
        ...style,
      }}
      aria-hidden
    >
      {name}
    </span>
  );
};
