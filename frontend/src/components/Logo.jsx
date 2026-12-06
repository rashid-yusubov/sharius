import { useTranslation } from 'react-i18next';
import logoImage from '../assets/sharius-logo.png';
import './Logo.css';

function Logo() {
  const { t } = useTranslation();

  return (
    <span className="logo-mark">
      <img alt={t('a11y.logo_alt', { defaultValue: 'Sharius logo' })} src={logoImage} />
    </span>
  );
}

export default Logo;
