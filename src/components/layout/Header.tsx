import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { publicNav } from '../../config/navigation';
import { Brand } from '../ui/Brand';
import { Icon } from '../ui/Icon';
import { NavDropdown } from './NavDropdown';

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <header className={scrolled ? 'header is-scrolled' : 'header'}>
      <div className="header-inner">
        <Brand />
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="main-nav"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
          <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
        </button>
        <nav id="main-nav" className={menuOpen ? 'nav open' : 'nav'} aria-label="Main">
          <ul>
            {publicNav.map((item) =>
              item.children ? (
                <NavDropdown key={item.to} item={item} />
              ) : (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.to === '/'} className="nav-link">{item.label}</NavLink>
                </li>
              ),
            )}
          </ul>
          <Link to="/login" className="button button-small nav-login">
            <Icon name="lock" size={16} /> Staff login
          </Link>
        </nav>
      </div>
    </header>
  );
}
