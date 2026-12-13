/*
 * From Uiverse.io by VijinV - https://uiverse.io/VijinV/mean-goose-92
 * MIT License, Copyright (c) VijinV (Vijin Vinod)
 */
import React from 'react';
import './uiverse.css';

interface UiverseAnimatedInputProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  dir?: 'rtl' | 'ltr';
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
  maxLength?: number;
  required?: boolean;
  ariaLabel?: string;
}

export const UiverseAnimatedInput: React.FC<UiverseAnimatedInputProps> = ({
  id,
  label,
  value,
  onChange,
  type = 'text',
  dir,
  inputMode,
  autoComplete,
  maxLength,
  required = true,
  ariaLabel,
}) => {
  return (
    <div className="uv-inputbox">
      <input
        id={id}
        type={type}
        dir={dir}
        inputMode={inputMode}
        autoComplete={autoComplete}
        maxLength={maxLength}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel ?? label}
        className={value.trim().length > 0 ? 'uv-has-value' : ''}
      />
      <span>{label}</span>
      <i aria-hidden="true" />
    </div>
  );
};
