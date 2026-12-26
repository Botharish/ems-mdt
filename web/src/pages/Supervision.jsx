import InTray from './supervision/InTray.jsx';
import LeaveRequests from './supervision/LeaveRequests.jsx';
import ReportReview from './supervision/ReportReview.jsx';
import Conduct from './supervision/Conduct.jsx';
import ActivityLog from './supervision/ActivityLog.jsx';
import './supervision/supervision.css';

const VIEWS = { overview: InTray, leave: LeaveRequests, reports: ReportReview, conduct: Conduct, log: ActivityLog };

export default function Supervision({ child }) {
  const View = VIEWS[child] || InTray;
  return <View />;
}
