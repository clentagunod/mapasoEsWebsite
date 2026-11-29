import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { NavItem } from '../../config/navigation';
import { Icon } from '../ui/Icon';

export function NavDropdown({ item }: { item: NavItem }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const { pathname } = useLocation();
  const active = pathname === item.to || pathname.startsWith(item.to + '/');
  const expanded = open || hovered;
  const menuId = `menu-${item.to.replace(/\W/g, '')}`;
  const closeTimer = useRef(0);

  // A short grace period lets the pointer travel from the button to the menu
  // (or briefly overshoot its edge) without the menu disappearing.
  const hoverOpen = () => { window.clearTimeout(closeTimer.current); setHovered(true); };
  const hoverClose = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setHovered(false), 250);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    window.clearTimeout(closeTimer.current);
    setOpen(false);
    setHovered(false);
  }, [pathname]);

  useEffect(() => {
    if (!expanded) return;
    const close = () => { setOpen(false); setHovered(false); };
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      ref.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  return (
    <li
      className="dropdown"
      ref={ref}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') hoverOpen(); }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') hoverClose(); }}
    >
      <button
        type="button"
        className={active ? 'nav-link active' : 'nav-link'}
        aria-expanded={expanded}
        aria-controls={menuId}
        onClick={() => { if (!hovered) setOpen(!open); }}
      >
        {item.label} <Icon name="chevronDown" size={16} className="dropdown-caret" />
      </button>
      {expanded && (
        <ul className="dropdown-menu" id={menuId}>
          <li>
            <NavLink to={item.to} end>Overview</NavLink>
          </li>
          {item.children?.map((child) => (
            <li key={child.to}>
              <NavLink to={child.to}>{child.label}</NavLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
