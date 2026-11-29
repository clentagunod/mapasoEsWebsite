import { Link } from 'react-router';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';

export function Brand() {
  const { logo, shortName, nameSuffix } = config.school;
  return (
    <Link to="/" className="brand">
      <img src={asset(logo.src)} alt="" width={52} height={52} />
      <span>
        <strong>{shortName}</strong>
        <small>{nameSuffix}</small>
      </span>
    </Link>
  );
}
