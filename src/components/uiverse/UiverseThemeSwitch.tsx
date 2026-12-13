/*
 * From Uiverse.io by Madflows - https://uiverse.io/Madflows/fresh-fireant-15
 * MIT License, Copyright (c) Madflows (Folarin Lawal)
 */
import React, {useId} from 'react';
import './uiverse.css';

interface UiverseThemeSwitchProps {
  isLight: boolean;
  onToggle: () => void;
  compact?: boolean;
  ariaLabel?: string;
}

export const UiverseThemeSwitch: React.FC<UiverseThemeSwitchProps> = ({
  isLight,
  onToggle,
  compact = false,
  ariaLabel = 'تبديل المظهر الفاتح والداكن',
}) => {
  const switchId = useId();

  return (
    <div className={`uv-toggle-switch ${compact ? 'uv-toggle-compact' : ''}`}>
      <label className="uv-switch-label" htmlFor={switchId}>
        <input
          id={switchId}
          type="checkbox"
          className="uv-switch-checkbox"
          checked={isLight}
          onChange={onToggle}
          aria-label={ariaLabel}
        />
        <span className="uv-switch-slider" aria-hidden="true" />
      </label>
    </div>
  );
};
