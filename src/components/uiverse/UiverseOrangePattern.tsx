/*
 * From Uiverse.io by catraco - https://uiverse.io/catraco/strange-firefox-86
 * MIT License, Copyright (c) catraco (Catraco)
 */
import React from 'react';
import './uiverse.css';

interface UiverseOrangePatternProps {
  className?: string;
  children?: React.ReactNode;
}

export const UiverseOrangePattern: React.FC<UiverseOrangePatternProps> = ({
  className = '',
  children,
}) => {
  return <div className={`uv-orange-pattern ${className}`}>{children}</div>;
};
