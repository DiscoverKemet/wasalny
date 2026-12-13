/*
 * From Uiverse.io by mamyapro123 - https://uiverse.io/mamyapro123/brown-penguin-49
 * MIT License, Copyright (c) mamyapro123 (Hari Bro)
 */
import React, {useId, useState} from 'react';
import './uiverse.css';

interface UiverseRadialMenuProps {
  onSelectItem?: (tooltip: string) => void;
}

export const UiverseRadialMenu: React.FC<UiverseRadialMenuProps> = ({onSelectItem}) => {
  const toggleId = useId();
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="uv-radial-menu-container" dir="ltr">
      <svg className="uv-doodle-decorations" viewBox="0 0 400 400" aria-hidden="true">
        <g
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        >
          <path d="M 50 80 Q 60 80 60 70 Q 60 80 70 80 Q 60 80 60 90 Q 60 80 50 80" fill="#ffdf70" />
          <path d="M 330 60 Q 340 60 340 50 Q 340 60 350 60 Q 340 60 340 70 Q 340 60 330 60" fill="#89ffb4" />
          <path d="M 80 320 Q 90 320 90 310 Q 90 320 100 320 Q 90 320 90 330 Q 90 320 80 320" fill="#ff8989" />
          <path d="M 320 330 Q 330 330 330 320 Q 330 330 340 330 Q 330 330 330 340 Q 330 330 320 330" fill="#89b4ff" />
          <path d="M 40 200 Q 50 180 60 210 T 80 190" />
          <path d="M 320 200 Q 330 220 340 190 T 360 210" />
          <circle cx="120" cy="80" r="3" fill="var(--ink)" />
          <circle cx="280" cy="340" r="2.5" fill="var(--ink)" />
          <circle cx="280" cy="90" r="4" fill="var(--ink)" />
          <circle cx="130" cy="310" r="3" fill="var(--ink)" />
          <path d="M 180 30 L 180 40 M 175 35 L 185 35" />
          <path d="M 220 360 L 220 370 M 215 365 L 225 365" />
        </g>
      </svg>

      <input
        type="checkbox"
        id={toggleId}
        className="uv-menu-toggle"
        checked={expanded}
        onChange={(e) => setExpanded(e.target.checked)}
      />

      <label
        htmlFor={toggleId}
        className="uv-center-icon"
        tabIndex={0}
        role="button"
        aria-label="Toggle menu"
        aria-expanded={expanded}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((prev) => !prev);
          }
        }}
      >
        <svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" fill="none">
          <path
            fill="#4285F4"
            d="M14.9 8.161c0-.476-.039-.954-.121-1.422h-6.64v2.695h3.802a3.24 3.24 0 01-1.407 2.127v1.75h2.269c1.332-1.22 2.097-3.02 2.097-5.15z"
          />
          <path
            fill="#34A853"
            d="M8.14 15c1.898 0 3.499-.62 4.665-1.69l-2.268-1.749c-.631.427-1.446.669-2.395.669-1.836 0-3.393-1.232-3.952-2.888H1.85v1.803A7.044 7.044 0 008.14 15z"
          />
          <path
            fill="#FBBC04"
            d="M4.187 9.342a4.17 4.17 0 010-2.68V4.859H1.849a6.97 6.97 0 000 6.286l2.338-1.803z"
          />
          <path
            fill="#EA4335"
            d="M8.14 3.77a3.837 3.837 0 012.7 1.05l2.01-1.999a6.786 6.786 0 00-4.71-1.82 7.042 7.042 0 00-6.29 3.858L4.186 6.66c.556-1.658 2.116-2.89 3.952-2.89z"
          />
        </svg>
      </label>

      <svg
        className="uv-connection-lines"
        viewBox="0 0 400 400"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <defs>
          <filter id="uv-radial-handdrawn" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" result="noise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="4"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>

        <path className="uv-line uv-line-1" d="M 200 200 Q 230 130 200 60" />
        <path className="uv-line uv-line-2" d="M 200 200 Q 271 172 299 101" />
        <path className="uv-line uv-line-3" d="M 200 200 Q 270 230 340 200" />
        <path className="uv-line uv-line-4" d="M 200 200 Q 228 271 299 299" />
        <path className="uv-line uv-line-5" d="M 200 200 Q 170 270 200 340" />
        <path className="uv-line uv-line-6" d="M 200 200 Q 129 228 101 299" />
        <path className="uv-line uv-line-7" d="M 200 200 Q 130 170 60 200" />
        <path className="uv-line uv-line-8" d="M 200 200 Q 172 129 101 101" />
      </svg>

      {[
        {cls: 'uv-item-1', label: 'Google Mail', tooltip: 'Mail', svg: (
          <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M22.0515 8.52295L16.0644 13.1954L9.94043 8.52295V8.52421L9.94783 8.53053V15.0732L15.9954 19.8466L22.0515 15.2575V8.52295Z" fill="#EA4335" />
            <path d="M23.6231 7.38639L22.0508 8.52292V15.2575L26.9983 11.459V9.17074C26.9983 9.17074 26.3978 5.90258 23.6231 7.38639Z" fill="#FBBC05" />
            <path d="M22.0508 15.2575V23.9924H25.8428C25.8428 23.9924 26.9219 23.8813 26.9995 22.6513V11.459L22.0508 15.2575Z" fill="#34A853" />
            <path d="M9.94014 8.52404L8.37646 7.39382C5.60179 5.91001 5 9.17692 5 9.17692V11.4651L9.94014 15.0667V8.52404Z" fill="#C5221F" />
            <path d="M5 11.4668V22.6591C5.07646 23.8904 6.15673 24.0003 6.15673 24.0003H9.94877L9.94014 15.0671L5 11.4668Z" fill="#4285F4" />
          </svg>
        )},
        {cls: 'uv-item-2', label: 'Google Share', tooltip: 'Share', svg: (
          <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="18" cy="5" r="3" fill="#4285F4" />
            <circle cx="6" cy="12" r="3" fill="#EA4335" />
            <circle cx="18" cy="19" r="3" fill="#FBBC04" />
            <line x1="8.5" y1="11" x2="15.5" y2="6" stroke="#34A853" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="8.5" y1="13" x2="15.5" y2="18" stroke="#34A853" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        )},
        {cls: 'uv-item-3', label: 'Google Docs', tooltip: 'Docs', svg: (
          <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="#4285F4" stroke="#4285F4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="14,2 14,8 20,8" fill="#fff" stroke="#fff" strokeLinejoin="round" />
            <line x1="8" y1="13" x2="16" y2="13" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="8" y1="17" x2="16" y2="17" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        )},
        {cls: 'uv-item-4', label: 'Google PlayStore', tooltip: 'Play', svg: (
          <svg viewBox="0 0 511.999 511.999" xmlns="http://www.w3.org/2000/svg">
            <path fill="#32BBFF" d="M382.369,175.623C322.891,142.356,227.427,88.937,79.355,6.028 C69.372-0.565,57.886-1.429,47.962,1.93l254.05,254.05L382.369,175.623z" />
            <path fill="#32BBFF" d="M47.962,1.93c-1.86,0.63-3.67,1.39-5.401,2.308C31.602,10.166,23.549,21.573,23.549,36v439.96 c0,14.427,8.052,25.834,19.012,31.761c1.728,0.917,3.537,1.68,5.395,2.314L302.012,255.98L47.962,1.93z" />
            <path fill="#29CC5E" d="M79.355,6.028C67.5-1.8,53.52-1.577,42.561,4.239l255.595,255.596l84.212-84.212 C322.891,142.356,227.427,88.937,79.355,6.028z" />
            <path fill="#D93F21" d="M298.158,252.126L42.561,507.721c10.96,5.815,24.939,6.151,36.794-1.789 c143.598-80.41,237.986-133.196,298.152-166.746c1.675-0.941,3.316-1.861,4.938-2.772L298.158,252.126z" />
            <path fill="#FFD500" d="M488.45,255.98c0-12.19-6.151-24.492-18.342-31.314c0,0-22.799-12.721-92.682-51.809l-83.123,83.123 l83.204,83.205c69.116-38.807,92.6-51.892,92.6-51.892C482.299,280.472,488.45,268.17,488.45,255.98z" />
          </svg>
        )},
        {cls: 'uv-item-5', label: 'Google Podcasts', tooltip: 'Podcasts', svg: (
          <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path fill="#f9a825" d="M24.5,12L24.5,12c-1.381,0-2.5-1.119-2.5-2.5v-3C22,5.119,23.119,4,24.5,4h0 C25.881,4,27,5.119,27,6.5v3C27,10.881,25.881,12,24.5,12z" />
            <path fill="#f9a825" d="M24.5,33L24.5,33c-1.381,0-2.5-1.119-2.5-2.5v-13c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v13C27,31.881,25.881,33,24.5,33z" />
            <path fill="#f9a825" d="M24.5,44L24.5,44c-1.381,0-2.5-1.119-2.5-2.5v-3c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v3C27,42.881,25.881,44,24.5,44z" />
            <path fill="#e53935" d="M15.5,36L15.5,36c-1.381,0-2.5-1.119-2.5-2.5v-3c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v3C18,34.881,16.881,36,15.5,36z" />
            <path fill="#43a047" d="M33.5,20L33.5,20c-1.381,0-2.5-1.119-2.5-2.5v-3c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v3C36,18.881,34.881,20,33.5,20z" />
            <path fill="#e53935" d="M15.5,25L15.5,25c-1.381,0-2.5-1.119-2.5-2.5v-9c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v9C18,23.881,16.881,25,15.5,25z" />
            <path fill="#43a047" d="M33.5,37L33.5,37c-1.381,0-2.5-1.119-2.5-2.5v-9c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v9C36,35.881,34.881,37,33.5,37z" />
            <path fill="#1565c0" d="M6.5,28L6.5,28C5.119,28,4,26.881,4,25.5v-3C4,21.119,5.119,20,6.5,20h0C7.881,20,9,21.119,9,22.5v3 C9,26.881,7.881,28,6.5,28z" />
            <path fill="#1e88e5" d="M42.5,28L42.5,28c-1.381,0-2.5-1.119-2.5-2.5v-3c0-1.381,1.119-2.5,2.5-2.5h0 c1.381,0,2.5,1.119,2.5,2.5v3C45,26.881,43.881,28,42.5,28z" />
          </svg>
        )},
        {cls: 'uv-item-6', label: 'Google Home', tooltip: 'Home', svg: (
          <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path fill="#fafafa" d="M22.586,4.414L5.879,21.121C5.316,21.684,5,22.447,5,23.243V41c0,1.105,0.895,2,2,2h34 c1.105,0,2-0.895,2-2V23.243c0-0.796-0.316-1.559-0.879-2.121L25.414,4.414C24.633,3.633,23.367,3.633,22.586,4.414z" />
            <path fill="#43a047" d="M12 35H36V43H12z" />
            <path fill="#fbc02d" d="M13,24v19H7c-1.1,0-2-0.9-2-2V24H13z" />
            <path fill="#1e88e5" d="M42.12,21.12L29.59,8.59l-5.55,5.55L35,25.1V43h6c1.1,0,2-0.9,2-2V23.24 C43,22.45,42.68,21.68,42.12,21.12z" />
            <path fill="#e64a19" d="M29.59,8.59L5,33.18v-9.94c0-0.79,0.32-1.56,0.88-2.12L22.59,4.41c0.78-0.78,2.04-0.78,2.82,0 L29.59,8.59z" />
          </svg>
        )},
        {cls: 'uv-item-7', label: 'Google Map', tooltip: 'Maps', svg: (
          <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path fill="#48b564" d="M35.76,26.36h0.01c0,0-3.77,5.53-6.94,9.64c-2.74,3.55-3.54,6.59-3.77,8.06 C24.97,44.6,24.53,45,24,45s-0.97-0.4-1.06-0.94c-0.23-1.47-1.03-4.51-3.77-8.06c-0.42-0.55-0.85-1.12-1.28-1.7L28.24,22l8.33-9.88 C37.49,14.05,38,16.21,38,18.5C38,21.4,37.17,24.09,35.76,26.36z" />
            <path fill="#fcc60e" d="M28.24,22L17.89,34.3c-2.82-3.78-5.66-7.94-5.66-7.94h0.01c-0.3-0.48-0.57-0.97-0.8-1.48L19.76,15 c-0.79,0.95-1.26,2.17-1.26,3.5c0,3.04,2.46,5.5,5.5,5.5C25.71,24,27.24,23.22,28.24,22z" />
            <path fill="#2c85eb" d="M28.4,4.74l-8.57,10.18L13.27,9.2C15.83,6.02,19.69,4,24,4C25.54,4,27.02,4.26,28.4,4.74z" />
            <path fill="#ed5748" d="M19.83,14.92L19.76,15l-8.32,9.88C10.52,22.95,10,20.79,10,18.5c0-3.54,1.23-6.79,3.27-9.3 L19.83,14.92z" />
            <path fill="#5695f6" d="M28.24,22c0.79-0.95,1.26-2.17,1.26-3.5c0-3.04-2.46-5.5-5.5-5.5c-1.71,0-3.24,0.78-4.24,2L28.4,4.74 c3.59,1.22,6.53,3.91,8.17,7.38L28.24,22z" />
          </svg>
        )},
        {cls: 'uv-item-8', label: 'Google Meet', tooltip: 'Meet', svg: (
          <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <rect width="16" height="16" x="12" y="16" fill="#fff" transform="rotate(-90 20 24)" />
            <polygon fill="#1e88e5" points="3,17 3,31 8,32 13,31 13,17 8,16" />
            <path fill="#4caf50" d="M37,24v14c0,1.657-1.343,3-3,3H13l-1-5l1-5h14v-7l5-1L37,24z" />
            <path fill="#fbc02d" d="M37,10v14H27v-7H13l-1-5l1-5h21C35.657,7,37,8.343,37,10z" />
            <path fill="#1565c0" d="M13,31v10H6c-1.657,0-3-1.343-3-3v-7H13z" />
            <polygon fill="#e53935" points="13,7 13,17 3,17" />
            <polygon fill="#2e7d32" points="38,24 37,32.45 27,24 37,15.55" />
            <path fill="#4caf50" d="M46,10.11v27.78c0,0.84-0.98,1.31-1.63,0.78L37,32.45v-16.9l7.37-6.22C45.02,8.8,46,9.27,46,10.11z" />
          </svg>
        )},
      ].map((item) => (
        <div key={item.cls} className={`uv-menu-item ${item.cls}`}>
          <button
            type="button"
            className="uv-icon-circle"
            tabIndex={0}
            aria-label={item.label}
            data-tooltip={item.tooltip}
            onClick={() => onSelectItem?.(item.tooltip)}
          >
            {item.svg}
          </button>
        </div>
      ))}
    </div>
  );
};
