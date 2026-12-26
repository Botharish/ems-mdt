import { lazy } from 'react';
import {
  Ambulance, Award, Bell, CalendarCheck, ClipboardList, GraduationCap, LayoutDashboard, Mail as MailIcon,
  Scale, ShieldCheck, Siren, SlidersHorizontal, TrendingUp, Users,
} from 'lucide-react';

// To add a section: create its page, add it to PAGES, and put its id in a group below.
// Pages load one by one, so a broken page cannot take the others down.
// A page component gets { child, params } and draws its own <PageHead>.
export const PAGES = {
  dashboard: { label: 'Dashboard', icon: LayoutDashboard, view: lazy(() => import('./pages/Dashboard.jsx')) },
  dispatch: { label: 'Active Dispatch', icon: Siren, view: lazy(() => import('./pages/Dispatch.jsx')) },
  assignments: { label: 'My Assignments', icon: ClipboardList, view: lazy(() => import('./pages/Assignments.jsx')) },
  notifications: { label: 'Notification', icon: Bell, view: lazy(() => import('./pages/Notifications.jsx')), unread: 'notifications' },
  units: { label: 'Active Units', icon: Ambulance, view: lazy(() => import('./pages/Units.jsx')) },
  awards: { label: 'Awards', icon: Award, view: lazy(() => import('./pages/Awards.jsx')) },
  leave: { label: 'Leave', icon: CalendarCheck, view: lazy(() => import('./pages/Leave.jsx')) },
  mail: { label: 'Mail', icon: MailIcon, view: lazy(() => import('./pages/Mail.jsx')), unread: 'mail' },
  court: { label: 'Court', icon: Scale, view: lazy(() => import('./pages/Court.jsx')) },
  promotion: {
    label: 'Promotion Board', icon: TrendingUp, view: lazy(() => import('./pages/Promotion.jsx')),
    children: [{ id: 'overview', label: 'Requirements' }, { id: 'exam', label: 'My exam' }, { id: 'board', label: 'Exam board' }],
  },
  cadets: {
    label: 'Cadet Operations', icon: GraduationCap, view: lazy(() => import('./pages/Cadets.jsx')),
    children: [{ id: 'list', label: 'Cadets' }, { id: 'training', label: 'Training modules' }, { id: 'evaluations', label: 'Evaluations' }],
  },
  roster: { label: 'Roster', icon: Users, view: lazy(() => import('./pages/Roster.jsx')) },
  progression: {
    label: 'Manage Progression', icon: SlidersHorizontal, view: lazy(() => import('./pages/Progression.jsx')),
    children: [{ id: 'staff', label: 'Staff progress' }, { id: 'missions', label: 'Tasks and missions' }, { id: 'promotions', label: 'Promotions' }],
  },
  supervision: {
    label: 'Supervision Desk', icon: ShieldCheck, view: lazy(() => import('./pages/Supervision.jsx')),
    children: [
      { id: 'overview', label: 'Overview' }, { id: 'leave', label: 'Leave requests' }, { id: 'reports', label: 'Report review' },
      { id: 'conduct', label: 'Conduct' }, { id: 'log', label: 'Activity log' },
    ],
  },
  // Opened from the dashboard's quick actions
  missions: { label: 'Missions', view: lazy(() => import('./pages/Missions.jsx')), parent: 'dashboard' },
  reports: { label: 'Medical reports', view: lazy(() => import('./pages/Reports.jsx')), parent: 'dashboard' },
  training: { label: 'Training', view: lazy(() => import('./pages/Training.jsx')), parent: 'dashboard' },
  guide: { label: 'Job guide', view: lazy(() => import('./pages/Guide.jsx')), parent: 'dashboard' },
};

export const GROUPS = [
  { id: 'shift', label: 'On shift', tone: 'green', pages: ['dashboard', 'dispatch', 'assignments', 'notifications', 'units'] },
  { id: 'desk', label: 'Desk', tone: 'blue', pages: ['awards', 'leave', 'mail', 'court'] },
  { id: 'career', label: 'Career', tone: 'amber', pages: ['promotion', 'cadets'] },
  { id: 'leadership', label: 'Leadership', tone: 'plum', leader: true, pages: ['roster', 'progression', 'supervision'] },
];
