import { useI18n } from '../i18n';
import { IconDice, IconShield, IconSparkles, IconSwords } from './Icons';
import { Modal } from './Modal';

export function HowToPlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();

  const sections = [
    {
      icon: <IconSparkles size={19} />,
      title: t('howObjectiveTitle'),
      body: t('howObjectiveBody'),
    },
    {
      icon: <IconSwords size={19} />,
      title: t('howTurnTitle'),
      body: t('howTurnBody'),
    },
    {
      icon: <IconDice size={19} />,
      title: t('howBattleTitle'),
      body: t('howBattleBody'),
    },
    {
      icon: <IconDice size={19} />,
      title: t('howExtraTitle'),
      body: t('howExtraBody'),
    },
    {
      icon: <IconShield size={19} />,
      title: t('howMultiplierTitle'),
      body: t('howMultiplierBody'),
    },
    {
      icon: <IconSwords size={19} />,
      title: t('howWinTitle'),
      body: t('howWinBody'),
    },
    {
      icon: <IconShield size={19} />,
      title: t('howAI_title'),
      body: t('howAIBody'),
    },
  ];

  return (
    <Modal open={open} onClose={onClose} className="how-modal" labelledBy="how-title">
      <div className="how-head">
        <span className="eyebrow">{t('howTitle')}</span>
        <h2 id="how-title">{t('howTitle')}</h2>
        <p>{t('howIntro')}</p>
      </div>
      <div className="how-grid">
        {sections.map((section) => (
          <article className="how-card" key={section.title}>
            <span className="how-icon">{section.icon}</span>
            <div>
              <h3>{section.title}</h3>
              <p>{section.body}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="how-table-wrap">
        <table className="how-table">
          <caption>{t('howMultiplierTitle')}</caption>
          <thead>
            <tr>
              <th>{lang === 'ca' ? 'Població del municipi' : 'Población del municipio'}</th>
              <th>{t('multiplier')}</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>0 – 4.999</td><td>×1,0</td></tr>
            <tr><td>5.000 – 19.999</td><td>×1,1</td></tr>
            <tr><td>20.000 – 49.999</td><td>×1,2</td></tr>
            <tr><td>50.000 – 149.999</td><td>×1,3</td></tr>
            <tr><td>150.000 +</td><td>×1,4</td></tr>
          </tbody>
        </table>
        <div className="how-credit">{t('howCredits')}</div>
      </div>
      <div className="how-actions">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t('howClose')}
        </button>
      </div>
    </Modal>
  );
}
