import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="wrap">
      <div className="hero solo">
        <div>
          <div className="eyebrow">
            <span className="dot" /> 404
          </div>
          <h1>Nothing here.</h1>
          <p className="lede">
            That page does not exist. Press <kbd>Ctrl K</kbd> to find a tool, or{' '}
            <Link to="/" style={{ textDecoration: 'underline' }}>
              see all tools
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
