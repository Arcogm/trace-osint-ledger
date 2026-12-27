import { calibrate } from '../domain/calibration';
import type { Claim, Resolution } from '../domain/types';

const bucketLabel = (lower: number, upper: number): string =>
  `${lower}–${upper === 100 ? 100 : upper - 1}%`;

export default function CalibrationPanel({
  claims,
  resolutions,
}: {
  claims: Claim[];
  resolutions: Resolution[];
}) {
  const stats = calibrate(claims, resolutions);
  const populated = stats.buckets.filter((bucket) => bucket.n > 0);
  const poor = stats.meanBrier > 0.25;

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Calibration</h2>
        <span className="stamp stamp-muted">Spot check</span>
      </div>
      <div className="calibration-summary">
        <p className="calibration-score">
          Mean Brier score:{' '}
          <strong style={poor ? { color: 'var(--danger)' } : undefined}>
            {stats.meanBrier.toFixed(3)}
          </strong>
          {poor ? ' (worse than 0.25)' : ''}
        </p>
        <p className="calibration-score">Scored claims: {stats.scored}</p>
        {stats.revisedCount > 0 ? (
          <p className="calibration-score">Revised resolutions: {stats.revisedCount}</p>
        ) : null}
      </div>
      <p className="field-hint" style={{ margin: '0 0 var(--space-2)' }}>
        When you said X%, you were right Y% of the time
      </p>
      {populated.length > 0 ? (
        <table className="calibration-table">
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left' }}>
                Confidence
              </th>
              <th scope="col" style={{ textAlign: 'right' }}>
                Right
              </th>
              <th scope="col" style={{ textAlign: 'right' }}>
                n
              </th>
            </tr>
          </thead>
          <tbody>
            {populated.map((bucket) => (
              <tr key={bucket.lower}>
                <td>{bucketLabel(bucket.lower, bucket.upper)}</td>
                <td style={{ textAlign: 'right' }}>{Math.round(bucket.hitRate * 100)}%</td>
                <td style={{ textAlign: 'right' }}>{bucket.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">No resolved claims yet.</p>
      )}
    </section>
  );
}
