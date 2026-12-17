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
      <h2>Calibration</h2>
      <p className="muted" style={{ margin: 0 }}>
        Mean Brier score:{' '}
        <strong style={poor ? { color: 'var(--danger)' } : undefined}>
          {stats.meanBrier.toFixed(3)}
        </strong>
        {poor ? ' (worse than 0.25)' : ''}
      </p>
      <p className="muted" style={{ margin: 'var(--space-1) 0 0' }}>
        Scored claims: {stats.scored}
      </p>
      {stats.revisedCount > 0 ? (
        <p className="muted" style={{ margin: 'var(--space-1) 0 0' }}>
          Revised resolutions: {stats.revisedCount}
        </p>
      ) : null}
      <p className="field-hint" style={{ margin: 'var(--space-3) 0 var(--space-2)' }}>
        When you said X%, you were right Y% of the time
      </p>
      {populated.length > 0 ? (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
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
        <p className="muted" style={{ margin: 0 }}>
          No resolved claims yet.
        </p>
      )}
    </section>
  );
}
