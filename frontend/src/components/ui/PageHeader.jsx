/**
 * En-tête commun des pages de l'app (AXE-1566) : titre h1, sous-titre, actions.
 * Même marge et même place du titre sur Adapter mon CV, Candidatures, Profil et Paramètres.
 *
 * @param {object} props
 * @param {React.ReactNode} props.title
 * @param {React.ReactNode} [props.titleExtra] à côté du titre (ex. bouton d'aide)
 * @param {string} [props.subtitle] une ligne, coupée si la place manque
 * @param {React.ReactNode} [props.actions]
 * @param {string} [props.actionsClassName]
 * @param {string} [props.className]
 * @param {React.ReactNode} [props.children] sous la ligne de titre (ex. bandeau)
 */
export default function PageHeader({ title, titleExtra, subtitle, actions, actionsClassName = '', className = '', children }) {
  return (
    <header className={`page-header ${className}`.trim()}>
      <div className="page-title-row">
        <div className="page-title-row-left">
          <h1 className="page-title">{title}</h1>
          {titleExtra}
        </div>
        {subtitle && <p className="page-subtitle" title={subtitle}>{subtitle}</p>}
        {actions && <div className={`page-title-row-actions ${actionsClassName}`.trim()}>{actions}</div>}
      </div>
      {children}
    </header>
  );
}
