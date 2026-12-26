import { ArrowLeft } from 'lucide-react';
import { useApp } from './app.jsx';
import { Button } from './ui.jsx';
import { GROUPS, PAGES } from '../nav.js';

// Every page starts with this, then puts its content in <div className="page">.
export default function PageHead({ title, note, children }) {
  const { route, go } = useApp();
  const page = PAGES[route.page];
  const tabId = page.parent || route.page;
  const tone = GROUPS.find((group) => group.pages.includes(tabId))?.tone;
  return (
    <>
      <header className="page-head">
        {page.parent && <Button icon={ArrowLeft} label="Back" onClick={() => go(page.parent)} />}
        <div><h1>{title || page.label}</h1>{note && <p>{note}</p>}</div>
        <div className="page-actions">{children}</div>
      </header>
      {page.children && (
        <nav className={`subtabs t-${tone}`} aria-label={page.label}>
          {page.children.map((child) => (
            <button key={child.id} type="button" aria-current={child.id === route.child ? 'page' : undefined} onClick={() => go(route.page, child.id)}>{child.label}</button>
          ))}
        </nav>
      )}
    </>
  );
}
