import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, Plus, TriangleAlert, X } from 'lucide-react';
import { call, closeTablet, inGame, onMessage } from './lib/nui.js';
import { AppContext, useAction, useApp } from './lib/app.jsx';
import { Button, Chip, Empty, FormModal, Modal } from './lib/ui.jsx';
import { GROUPS, PAGES } from './nav.js';

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time className="clock">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>;
}

function StatusPicker() {
  const { me, meta, refreshMe } = useApp();
  const [run, busy] = useAction();
  const current = meta.statuses.find((status) => status.code === me.status);
  const change = (code) => run(() => call('units:status', { code: code || null }), null, refreshMe);
  return (
    <label className={`status-select t-${current?.tone || 'grey'}`}>
      <span className="dot" />
      <select aria-label="My status" value={me.status || ''} disabled={busy} onChange={(event) => change(event.target.value)}>
        <option value="">No status</option>
        {meta.statuses.map((status) => <option key={status.code} value={status.code}>{status.label} ({status.tag})</option>)}
      </select>
    </label>
  );
}

function IndexTabs() {
  const { me, meta, unread, route, go } = useApp();
  const active = PAGES[route.page].parent || route.page;
  return (
    <nav className="index" aria-label="Sections">
      {GROUPS.filter((group) => !group.leader || me.leader).map((group) => (
        <div key={group.id} className={`index-group t-${group.tone}`}>
          <div className="index-title">{group.leader ? `${meta.department.name} ${group.label}` : group.label}</div>
          {group.pages.map((id) => {
            const { label, icon: Icon, unread: counter } = PAGES[id];
            return (
              <button key={id} type="button" className="index-tab" aria-current={id === active ? 'page' : undefined} onClick={() => go(id)}>
                <Icon aria-hidden="true" /><span className="clip">{label}</span>
                {unread[counter] > 0 && <span className="count" aria-label={`${unread[counter]} unread`}>{unread[counter] > 99 ? '99+' : unread[counter]}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

// Keeps the rest of the tablet usable, and closable, when one page fails.
class PageGuard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  retry = () => (inGame ? this.setState({ failed: false }) : window.location.reload());
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Empty icon={TriangleAlert} title="This page could not open" action={<Button onClick={this.retry}>Try again</Button>}>
        The other sections still work.
      </Empty>
    );
  }
}

const START = { page: 'dashboard', child: undefined, params: undefined };

export default function App() {
  const [visible, setVisible] = useState(!inGame);
  const [session, setSession] = useState(null); // { me, meta, unread }
  const [problem, setProblem] = useState(null);
  const [route, setRoute] = useState(START);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const toastId = useRef(0);

  const load = useCallback(async () => {
    setProblem(null);
    try {
      setSession(await call('bootstrap'));
    } catch (error) {
      setProblem(error.message);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const fresh = await call('me');
      setSession((old) => old && { ...old, ...fresh });
    } catch { /* the next refresh will catch up */ }
  }, []);

  const toast = useCallback((message, tone = 'good', detail) => {
    const id = ++toastId.current;
    setToasts((list) => [...list.slice(-2), { id, message, tone, detail }]);
    setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), 4500);
  }, []);

  const go = useCallback((page, child, params) => {
    if (PAGES[page]) setRoute({ page, child: child || PAGES[page].children?.[0].id, params });
  }, []);

  const close = useCallback(() => {
    setVisible(false);
    setDialog(null);
    closeTablet();
  }, []);

  useEffect(() => { if (visible) load(); }, [visible, load]);

  useEffect(() => onMessage((message) => {
    if (message.action === 'open') setVisible(true);
    if (message.action === 'close') { setVisible(false); setDialog(null); }
    if (message.action !== 'push' || !visible) return;
    if (['me', 'notifications', 'mail'].includes(message.topic)) refreshMe();
    if (message.topic === 'notifications' && message.data?.title) toast(message.data.title, 'good', message.data.body);
  }), [visible, refreshMe, toast]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (event) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, close]);

  const app = useMemo(() => session && {
    ...session, route, go, refreshMe, toast,
    confirm: (options) => new Promise((resolve) => setDialog({ type: 'confirm', ...options, resolve })),
    form: (options) => setDialog({ type: 'form', ...options }),
  }, [session, route, go, refreshMe, toast]);

  if (!visible) {
    return inGame ? null : <div className="stage browser"><Button kind="primary" onClick={() => setVisible(true)}>Open the tablet</Button></div>;
  }

  const answer = (value) => { dialog.resolve(value); setDialog(null); };
  const View = PAGES[route.page].view;

  return (
    <div className={inGame ? 'stage' : 'stage browser'}>
      <div className="tablet">
        {!app ? (
          <div style={{ gridRow: '1 / -1', placeSelf: 'center' }}>
            {problem
              ? <Empty icon={TriangleAlert} title="The tablet could not open" action={<div className="row"><Button onClick={close}>Close</Button><Button kind="primary" onClick={load}>Try again</Button></div>}>{problem}</Empty>
              : <p className="muted" role="status">Opening tablet…</p>}
          </div>
        ) : (
          <AppContext.Provider value={app}>
            <header className="topbar">
              <div className="brand"><span className="brand-mark"><Plus aria-hidden="true" /></span>{app.meta.department.name} Tablet</div>
              <div className="who"><span className="clip">{app.me.name}</span><Chip tone="green">{app.me.rank}</Chip></div>
              <div className="spacer" />
              <StatusPicker />
              <Clock />
              <Button kind="quiet" icon={X} label="Close tablet" onClick={close} />
            </header>
            <div className="workspace">
              <main className="sheet">
                <PageGuard key={route.page}>
                  <Suspense fallback={<div className="page muted" role="status">Loading…</div>}><View child={route.child} params={route.params} /></Suspense>
                </PageGuard>
              </main>
              <IndexTabs />
            </div>
            <footer className="footer"><span>{[app.meta.department.name, app.meta.department.full].filter(Boolean).join(', ')}</span>{!inGame && <span>Preview with sample data</span>}</footer>
            {dialog?.type === 'form' && <FormModal {...dialog} onClose={() => setDialog(null)} />}
            {dialog?.type === 'confirm' && (
              <Modal title={dialog.title} onClose={() => answer(false)}
                footer={<><Button onClick={() => answer(false)}>Cancel</Button><Button kind={dialog.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{dialog.action}</Button></>}>
                <p>{dialog.body}</p>
              </Modal>
            )}
          </AppContext.Provider>
        )}
        <div id="overlay" />
        <div className="toasts" role="status">
          {toasts.map((item) => (
            <div key={item.id} className={`toast ${item.tone}`}>
              {item.tone === 'bad' ? <TriangleAlert aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
              <div>{item.message}{item.detail && <small>{item.detail}</small>}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
