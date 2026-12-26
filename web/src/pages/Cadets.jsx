import CadetList from './cadets/CadetList.jsx';
import Curriculum from './cadets/Curriculum.jsx';
import Evaluations from './cadets/Evaluations.jsx';
import './cadets/cadets.css';

const VIEWS = { list: CadetList, training: Curriculum, evaluations: Evaluations };

export default function Cadets({ child, params }) {
  const View = VIEWS[child] || CadetList;
  return <View params={params} />;
}
