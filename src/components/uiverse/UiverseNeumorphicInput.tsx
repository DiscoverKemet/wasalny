/*
 * From Uiverse.io by ercnersoy - https://uiverse.io/ercnersoy/dangerous-cat-78
 * MIT License, Copyright (c) ercnersoy (Ercan Ersoy)
 */
import React, {useId} from 'react';
import './uiverse.css';

interface UiverseNeumorphicInputProps {
  id?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'tel';
  inputMode?: 'text' | 'tel';
  autoComplete?: string;
  dir?: 'rtl' | 'ltr';
  maxLength?: number;
  required?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const UiverseNeumorphicInput: React.FC<UiverseNeumorphicInputProps> = ({
  id,
  name = 'text',
  label,
  placeholder = 'اكتب هنا...',
  value,
  onChange,
  type = 'text',
  inputMode,
  autoComplete,
  dir,
  maxLength = 60,
  required = false,
  ariaLabel,
  className = '',
}) => {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className={`w-full space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-bold text-[#111827] dark:text-[#F8FAFC]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        name={name}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        dir={dir}
        maxLength={maxLength}
        required={required}
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel ?? label ?? placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="uv-neumorphic-input text-sm font-bold"
      />
    </div>
  );
};
