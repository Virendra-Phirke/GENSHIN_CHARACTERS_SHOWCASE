'use client';

import './Dock.css';

export default function Dock({
  items = [],
  position = 'left',
  baseItemSize = 40,
  gap = 6,
  showLabels = true,
  showIndicators = true,
  accentColor = '#c8a96e',
  className = '',
  style
}) {
  const vertical = position === 'left' || position === 'right';
  const size = Math.max(28, Math.min(baseItemSize, 48));

  return (
    <nav
      aria-label="Character quick switcher"
      className={`astra-dock ${vertical ? 'astra-dock--vertical' : 'astra-dock--horizontal'} ${className}`.trim()}
      style={{
        '--dock-size': `${size}px`,
        '--dock-gap': `${Math.max(4, gap)}px`,
        '--dock-accent': accentColor,
        ...style
      }}
    >
      <div className="astra-dock__rail">
        {items.map((item, index) => {
          if (!item) return null;
          if (item.separator) {
            return <span key={`sep-${index}`} className="astra-dock__sep" role="separator" />;
          }

          return (
            <button
              key={item.id ?? item.label ?? index}
              type="button"
              disabled={item.disabled}
              aria-label={typeof item.label === 'string' ? item.label : undefined}
              aria-current={item.active ? 'true' : undefined}
              title={showLabels && typeof item.label === 'string' ? item.label : undefined}
              className={`astra-dock__item${item.active ? ' is-active' : ''}${item.className ? ` ${item.className}` : ''}`}
              onClick={
                item.disabled
                  ? undefined
                  : (event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      item.onClick?.();
                    }
              }
            >
              <span className="astra-dock__icon">{item.icon}</span>
              {showIndicators && item.active ? <span className="astra-dock__dot" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
