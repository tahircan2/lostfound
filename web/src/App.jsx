import Landing from "./Landing";
import Board from "./Board";

export default function App({ account }) {
  return (
    <div className="page">
      <div className="aurora" aria-hidden="true" />
      {account ? <Board account={account} /> : <Landing />}
    </div>
  );
}
