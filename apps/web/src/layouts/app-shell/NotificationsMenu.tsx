import { Bell } from 'lucide-react';
import { useState } from 'react';
import { usePopover } from '../../shared/hooks/usePopover';
import { formatTimeAgo } from '../../shared/format';
import { DEMO_NOTIFICATIONS } from './shell.demo-data';
import styles from './NotificationsMenu.module.css';

const MENU_ID = 'notifications-menu';

export function NotificationsMenu() {
  const { isOpen, toggle, containerRef, triggerRef } = usePopover();
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const unreadCount = DEMO_NOTIFICATIONS.filter(({ id }) => !readIds.has(id)).length;

  function markAllAsRead() {
    setReadIds(new Set(DEMO_NOTIFICATIONS.map(({ id }) => id)));
  }

  return (
    <div ref={containerRef} className="popover-anchor">
      <button
        ref={triggerRef}
        type="button"
        className="icon-button icon-button--bordered"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={MENU_ID}
        aria-label={unreadCount > 0 ? `Notificações (${unreadCount} não lidas)` : 'Notificações'}
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && <span className={styles.indicator} aria-hidden="true" />}
      </button>

      {isOpen && (
        <div id={MENU_ID} className={`popover ${styles.panel}`}>
          <div className={styles.header}>
            <p className={styles.title}>Notificações</p>
            <button
              type="button"
              className={styles.markAll}
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
            >
              Marcar todas como lidas
            </button>
          </div>
          <ul className={styles.list}>
            {DEMO_NOTIFICATIONS.map(({ id, title, description, minutesAgo, icon: Icon }) => {
              const isUnread = !readIds.has(id);
              return (
                <li key={id} className={styles.item} data-unread={isUnread}>
                  <span className={styles.icon} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div className={styles.body}>
                    <p className={styles.itemTitle}>
                      {title}
                      {isUnread && <span className="sr-only"> (não lida)</span>}
                    </p>
                    <p className={styles.itemDescription}>{description}</p>
                    <p className={styles.time}>{formatTimeAgo(minutesAgo)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className={styles.footnote}>Notificações de demonstração</p>
        </div>
      )}
    </div>
  );
}
