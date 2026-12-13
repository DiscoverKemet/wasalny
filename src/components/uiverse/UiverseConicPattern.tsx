/*
 * From Uiverse.io by catraco - https://uiverse.io/catraco/smart-lizard-28
 * MIT License, Copyright (c) catraco (Catraco), catraco (Catraco)
 */
import React from 'react';
import './uiverse.css';

interface UiverseConicPatternProps {
  className?: string;
}

export const UiverseConicPattern: React.FC<UiverseConicPatternProps> = ({className = ''}) => {
  return <div className={`uv-conic-pattern ${className}`} aria-hidden="true" />;
};
