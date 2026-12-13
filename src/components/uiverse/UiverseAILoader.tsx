/*
 * From Uiverse.io by andrew-manzyk - https://uiverse.io/andrew-manzyk/young-walrus-64
 * MIT License, Copyright (c) andrew-manzyk (Andrew Manzyk)
 */
import React from 'react';
import './uiverse.css';

interface UiverseAILoaderProps {
  scale?: number;
  ariaLabel?: string;
}

export const UiverseAILoader: React.FC<UiverseAILoaderProps> = ({
  scale = 0.85,
  ariaLabel = 'جاري التحميل',
}) => {
  return (
    <div
      className="uv-loader"
      role="status"
      aria-label={ariaLabel}
      style={{['--size' as string]: scale}}
    >
      <svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <mask id="uv-ai-clipping">
            <polygon points="0,0 100,0 100,100 0,100" fill="black" />
            <polygon points="25,25 75,25 50,75" fill="white" />
            <polygon points="50,25 75,75 25,75" fill="white" />
            <polygon points="35,35 65,35 50,65" fill="white" />
            <polygon points="35,35 65,35 50,65" fill="white" />
            <polygon points="35,35 65,35 50,65" fill="white" />
            <polygon points="35,35 65,35 50,65" fill="white" />
          </mask>
        </defs>
      </svg>
      <div className="uv-loader-box" />
    </div>
  );
};
