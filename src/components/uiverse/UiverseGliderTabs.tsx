/*
 * From Uiverse.io by Pradeepsaranbishnoi - https://uiverse.io/Pradeepsaranbishnoi/heavy-dragonfly-92
 * MIT License, Copyright (c) Pradeepsaranbishnoi (Pradeep Saran)
 */
import React, {useId} from 'react';
import './uiverse.css';

export interface GliderTabOption<T extends string = string> {
  id: T;
  label: string;
  badge?: string | number;
}

interface UiverseGliderTabsProps<T extends string = string> {
  options: GliderTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}

export function UiverseGliderTabs<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'اختيار الوضع',
}: UiverseGliderTabsProps<T>) {
  const groupName = useId();

  return (
    <div className="uv-tabs-container" role="radiogroup" aria-label={ariaLabel}>
      <div className="uv-tabs">
        {options.slice(0, 3).map((option, idx) => {
          const inputId = `${groupName}-radio-${idx}`;
          const checked = value === option.id;
          return (
            <React.Fragment key={option.id}>
              <input
                type="radio"
                id={inputId}
                name={groupName}
                data-uv-idx={idx}
                checked={checked}
                onChange={() => onChange(option.id)}
              />
              <label className="uv-tab" htmlFor={inputId}>
                <span>{option.label}</span>
                {option.badge !== undefined && (
                  <span className="uv-notification">{option.badge}</span>
                )}
              </label>
            </React.Fragment>
          );
        })}
        <span className="uv-glider" aria-hidden="true" />
      </div>
    </div>
  );
}
