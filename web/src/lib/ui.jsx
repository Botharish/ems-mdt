import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Inbox, RefreshCw, Star, TriangleAlert, X } from 'lucide-react';
import { useApi } from './app.jsx';

export const cx = (...names) => names.filter(Boolean).join(' ');

export function Button({ kind, small, icon: Icon, label, className, children, ...rest }) {
  const iconOnly = Icon && !children;
  return (
    <button type="button" className={cx('btn', kind, small && 'sm', iconOnly && 'icon-only', className)}
      aria-label={label} title={iconOnly ? label : undefined} {...rest}>
      {Icon && <Icon aria-hidden="true" />}{children}
    </button>
  );
}

export function Panel({ title, side, tint, className, children }) {
  return (
    <section className={cx('panel', tint && 'tint', className)}>
      {(title || side) && <div className="panel-head">{title && <h2>{title}</h2>}{side && <div className="panel-side">{side}</div>}</div>}
      {children}
    </section>
  );
}

// tone: green red blue amber plum grey
export const Chip = ({ tone = 'grey', children }) => <span className={`chip t-${tone}`}>{children}</span>;

// Chip for a value from a meta list: <MetaChip list={meta.courtStatuses} value={case.status} />
export function MetaChip({ list, value, field = 'code' }) {
  const entry = list.find((item) => item[field] === value);
  return entry ? <Chip tone={entry.tone}>{entry.label}</Chip> : null;
}

export const Stat = ({ value, unit, label }) => <div className="stat"><b>{value}{unit && <small> {unit}</small>}</b><span>{label}</span></div>;

export function Bar({ value, max = 100, tone = 'green', label }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`bar t-${tone}`} role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Avatar({ staff, large }) {
  const [broken, setBroken] = useState(false);
  const className = cx('avatar', large && 'lg');
  if (staff.avatar && !broken) return <img className={className} src={staff.avatar} alt="" onError={() => setBroken(true)} />;
  const initials = staff.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <span className={className} aria-hidden="true">{initials || '?'}</span>;
}

// Avatar with name and a second line (rank and callsign unless detail is given).
export function Person({ staff, detail }) {
  if (!staff) return <span className="muted">Former staff member</span>;
  return (
    <div className="person">
      <Avatar staff={staff} />
      <div><b>{staff.name}</b><small>{detail ?? [staff.callsign, staff.rank].filter(Boolean).join(', ')}</small></div>
    </div>
  );
}

export function Stars({ value }) {
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= Math.round(value) ? 'on' : ''} />)}
    </span>
  );
}

// options: [{ value, label }]
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, children, action }) {
  return <div className="empty"><Icon aria-hidden="true" /><b>{title}</b>{children && <p>{children}</p>}{action}</div>;
}

// Shows loading and errors for a useApi result, then calls children(data).
export function Load({ from, children }) {
  if (from.error) {
    return (
      <Empty icon={TriangleAlert} title="This did not load" action={<Button small icon={RefreshCw} onClick={from.reload}>Try again</Button>}>
        {from.error}
      </Empty>
    );
  }
  if (from.data == null) return <p className="muted" role="status">Loading…</p>;
  return children(from.data);
}

// ───────── Modal ─────────

const openModals = [];

export function Modal({ title, onClose, wide, footer, children }) {
  const close = useRef(onClose);
  close.current = onClose;
  const box = useRef(null);
  useEffect(() => {
    const token = {};
    openModals.push(token);
    const previous = document.activeElement;
    box.current.querySelector('.modal-body input, .modal-body select, .modal-body textarea, .modal-foot button')?.focus();
    const onKey = (event) => {
      if (event.key !== 'Escape' || openModals[openModals.length - 1] !== token) return;
      event.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      openModals.splice(openModals.indexOf(token), 1);
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, []);
  return createPortal(
    <div className="scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={cx('modal', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="modal-head"><h2>{title}</h2><Button kind="quiet" icon={X} label="Close" onClick={onClose} /></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.getElementById('overlay'),
  );
}

// ───────── Forms ─────────
// Field types: text, textarea, number, date, datetime, select, staff, staffMany, stars, checkbox
// { name, label, type, required, value, options: [{ value, label }], placeholder, hint, min, max, maxLength, half, exclude: [staff ids] }
// Values: number -> Number, datetime -> unix seconds, staff -> id, staffMany -> [ids], stars -> 1-5

function StaffInput({ field, value, onChange, many }) {
  const staff = useApi('staff:list');
  if (staff.error) return <small>{staff.error}</small>;
  const list = (staff.data || []).filter((person) => !field.exclude?.includes(person.id));
  if (!many) {
    return (
      <select className="input" value={value ?? ''} onChange={(event) => onChange(Number(event.target.value) || null)}>
        <option value="">{staff.data ? 'Choose a staff member' : 'Loading…'}</option>
        {list.map((person) => <option key={person.id} value={person.id}>{person.name}, {person.rank}</option>)}
      </select>
    );
  }
  const picked = value || [];
  const toggle = (id) => onChange(picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id]);
  return (
    <div className="checks">
      {list.map((person) => (
        <label key={person.id} className="check"><input type="checkbox" checked={picked.includes(person.id)} onChange={() => toggle(person.id)} /><span className="clip">{person.name}</span></label>
      ))}
    </div>
  );
}

const toLocalInput = (seconds) => {
  if (!seconds) return '';
  const local = new Date(seconds * 1000);
  return new Date(local.getTime() - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function Input({ field, value, onChange }) {
  const shared = { className: 'input', placeholder: field.placeholder, min: field.min, max: field.max, maxLength: field.maxLength };
  const text = { ...shared, value: value ?? '', onChange: (event) => onChange(event.target.value) };
  switch (field.type) {
    case 'textarea': return <textarea {...text} />;
    case 'number': return <input {...text} type="number" onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))} />;
    case 'date': return <input {...text} type="date" />;
    case 'datetime':
      return <input {...shared} type="datetime-local" defaultValue={toLocalInput(value)}
        onChange={(event) => onChange(event.target.value ? Math.floor(new Date(event.target.value).getTime() / 1000) : null)} />;
    case 'select':
      return (
        <select {...text} onChange={(event) => onChange(field.options.find((option) => String(option.value) === event.target.value)?.value ?? null)}>
          {value == null && <option value="">Choose one</option>}
          {field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      );
    case 'staff': return <StaffInput field={field} value={value} onChange={onChange} />;
    case 'staffMany': return <StaffInput field={field} value={value} onChange={onChange} many />;
    case 'stars':
      return (
        <span className="stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} of 5`} aria-pressed={value === n} onClick={() => onChange(n)}><Star className={n <= (value || 0) ? 'on' : ''} /></button>
          ))}
        </span>
      );
    default: return <input {...text} type="text" />;
  }
}

const isEmpty = (value) => value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length);

// const form = useForm(fields); <Fields form={form} />; form.check() -> values or null; form.reset()
export function useForm(fields) {
  const initial = () => Object.fromEntries(fields.map((field) => [field.name, field.value ?? (field.type === 'checkbox' ? false : field.type === 'staffMany' ? [] : null)]));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [version, setVersion] = useState(0);
  return {
    fields, values, errors, version,
    set(name, value) {
      setValues((old) => ({ ...old, [name]: value }));
      setErrors((old) => ({ ...old, [name]: undefined }));
    },
    check() {
      const found = {};
      for (const field of fields) {
        const value = values[field.name];
        if (field.required && isEmpty(value)) found[field.name] = `${field.label} is required.`;
        else if (field.type === 'number' && value != null && ((field.min != null && value < field.min) || (field.max != null && value > field.max))) {
          found[field.name] = `Enter a number from ${field.min} to ${field.max}.`;
        }
      }
      setErrors(found);
      return Object.keys(found).length ? null : values;
    },
    reset() { setValues(initial()); setErrors({}); setVersion((n) => n + 1); },
  };
}

export function Fields({ form }) {
  return (
    <div className="form" key={form.version}>
      {form.fields.map((field) => {
        const value = form.values[field.name];
        const change = (next) => form.set(field.name, next);
        if (field.type === 'checkbox') {
          return <label key={field.name} className="check"><input type="checkbox" checked={!!value} onChange={(event) => change(event.target.checked)} />{field.label}</label>;
        }
        // A label must wrap one control only, so groups use a div.
        const Tag = field.type === 'stars' || field.type === 'staffMany' ? 'div' : 'label';
        const error = form.errors[field.name];
        return (
          <Tag key={field.name} className={cx('field', field.half && 'half', error && 'bad')}>
            <span>{field.label}</span>
            <Input field={field} value={value} onChange={change} />
            {error ? <em role="alert">{error}</em> : field.hint && <small>{field.hint}</small>}
          </Tag>
        );
      })}
    </div>
  );
}

// Opened through useApp().form(...). onSubmit may throw: the message shows inside the form.
export function FormModal({ title, fields, action, wide, intro, onSubmit, onClose }) {
  const form = useForm(fields);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    const values = form.check();
    if (!values || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(values);
      onClose();
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={title} wide={wide} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={submit}>{action}</Button></>}>
      <div className="stack">
        {intro && <p className="muted">{intro}</p>}
        <Fields form={form} />
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
