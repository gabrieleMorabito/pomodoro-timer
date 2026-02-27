import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { getAssetUrl } from '../lib/assetUrl';

type HeaderProps = {
  view: 'focus' | 'stats';
  onOpenSettings: () => void;
  onOpenStats: () => void;
  onOpenFocus: () => void;
};

const Header = ({ view, onOpenSettings, onOpenStats, onOpenFocus }: HeaderProps) => {
  const { user, logout, loading } = useAuthStore();
  const userLabel = user?.displayName || user?.email || 'User';
  const logoSrc = getAssetUrl('/icons/icon.png');
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileMenuId = 'mobile-navigation-menu';

  useEffect(() => {
    const root = document.documentElement;
    const updateHeaderHeight = () => {
      const height = headerRef.current?.getBoundingClientRect().height;
      if (!height || Number.isNaN(height)) return;
      root.style.setProperty('--header-block-size', `${Math.round(height)}px`);
    };

    updateHeaderHeight();
    window.addEventListener('resize', updateHeaderHeight);

    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateHeaderHeight)
      : null;
    if (observer && headerRef.current) {
      observer.observe(headerRef.current);
    }

    return () => {
      window.removeEventListener('resize', updateHeaderHeight);
      observer?.disconnect();
      root.style.removeProperty('--header-block-size');
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (menuButtonRef.current?.contains(target)) return;
      setMenuOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  const handleOpenSettings = () => {
    setMenuOpen(false);
    onOpenSettings();
  };

  const handleOpenStats = () => {
    setMenuOpen(false);
    onOpenStats();
  };

  const handleOpenFocus = () => {
    setMenuOpen(false);
    onOpenFocus();
  };

  const handleLogout = () => {
    setMenuOpen(false);
    void logout();
  };

  return (
    <header className="app-header" ref={headerRef}>
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <img className="brand-logo" src={logoSrc} alt="" />
        </span>
        <div className="brand-copy">
          <h2 className="brand-title">Temporal Horizon</h2>
          <p className="subtle brand-tagline">Focus command center</p>
        </div>
      </div>
      <div className="header-actions">
        <div className="user-chip desktop-only" title={userLabel} aria-label={`${userLabel}. Stable session.`}>
          <span className="user-dot" aria-hidden="true"></span>
          <p className="user-line">
            <span className="user-name">{userLabel}</span>
            <span className="user-sep" aria-hidden="true">|</span>
            <span className="user-status">Stable session</span>
          </p>
        </div>
        <button className="header-menu-link desktop-only" onClick={onOpenSettings} type="button">
          Settings
        </button>
        {view === 'focus' ? (
          <button className="header-menu-link desktop-only" onClick={onOpenStats} type="button">
            Statistics
          </button>
        ) : (
          <button className="header-menu-link desktop-only" onClick={onOpenFocus} type="button">
            Workspace
          </button>
        )}
        <button className="header-menu-link header-menu-link--danger desktop-only" type="button" onClick={() => logout()} disabled={loading}>
          Sign out
        </button>
        <button
          className="ghost-btn icon-btn mobile-only"
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls={mobileMenuId}
          onClick={() => setMenuOpen((value) => !value)}
          ref={menuButtonRef}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              fill="currentColor"
              d="M4 6.5c0-.55.45-1 1-1h14a1 1 0 1 1 0 2H5c-.55 0-1-.45-1-1Zm0 5.5c0-.55.45-1 1-1h14a1 1 0 1 1 0 2H5c-.55 0-1-.45-1-1Zm1 4.5a1 1 0 1 0 0 2h14a1 1 0 1 0 0-2H5Z"
            />
          </svg>
        </button>
      </div>
      {menuOpen && (
        <>
          <div className="menu-backdrop" role="presentation" onClick={() => setMenuOpen(false)}></div>
          <div className="mobile-menu surface" role="dialog" aria-modal="true" id={mobileMenuId} ref={menuRef}>
            <div className="mobile-menu-header">
              <p className="overline">Menu</p>
              <button className="ghost-btn icon-btn" type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    fill="currentColor"
                    d="M18.3 5.71a1 1 0 0 0-1.41 0L12 10.59 7.11 5.7a1 1 0 0 0-1.41 1.42L10.59 12l-4.9 4.89a1 1 0 1 0 1.41 1.42L12 13.41l4.89 4.9a1 1 0 0 0 1.42-1.41L13.41 12l4.9-4.89a1 1 0 0 0-.01-1.4Z"
                  />
                </svg>
              </button>
            </div>
            <div className="user-chip mobile-user" title={userLabel} aria-label={`${userLabel}. Stable session.`}>
              <span className="user-dot" aria-hidden="true"></span>
              <p className="user-line">
                <span className="user-name">{userLabel}</span>
                <span className="user-sep" aria-hidden="true">|</span>
                <span className="user-status">Stable session</span>
              </p>
            </div>
            <div className="mobile-menu-actions">
              {view === 'focus' ? (
                <button className="ghost-btn" type="button" onClick={handleOpenStats}>
                  Statistics
                </button>
              ) : (
                <button className="ghost-btn" type="button" onClick={handleOpenFocus}>
                  Workspace
                </button>
              )}
              <button className="ghost-btn" type="button" onClick={handleOpenSettings}>
                Settings
              </button>
              <button className="ghost-btn" type="button" onClick={handleLogout} disabled={loading}>
                Sign out
              </button>
            </div>
          </div>
        </>
      )}
    </header>
  );
};

export default Header;
