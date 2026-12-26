import Overview from './promotion/Overview.jsx';
import ExamRoom from './promotion/ExamRoom.jsx';
import Board from './promotion/Board.jsx';
import './promotion/promotion.css';

const VIEWS = { overview: Overview, exam: ExamRoom, board: Board };

export default function Promotion({ child }) {
  const View = VIEWS[child] || Overview;
  return <View />;
}
