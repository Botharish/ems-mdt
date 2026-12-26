import StaffProgress from './progression/StaffProgress.jsx';
import MissionEditor from './progression/MissionEditor.jsx';
import Promotions from './progression/Promotions.jsx';
import './progression/progression.css';

const VIEWS = { staff: StaffProgress, missions: MissionEditor, promotions: Promotions };

export default function Progression({ child }) {
  const View = VIEWS[child] || StaffProgress;
  return <View />;
}
