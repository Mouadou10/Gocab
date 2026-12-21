import React from "react";

export default function InDriveIcon({
  className = "w-5 h-5",
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#C0F11C" />
      <g fill="#111827">
        <circle cx="8.5" cy="8.5" r="2.2" />
        <rect x="6.5" y="13" width="4" height="12.2" rx="0.9" />
        <path d="M13.8 13.9C13.8 13.4 14.2 13 14.7 13H16.8C17.3 13 17.6 13.35 17.65 13.8L17.7 14.4C18.35 13.45 19.5 12.7 21.05 12.7C23.75 12.7 25.5 14.65 25.5 17.95V24.3C25.5 24.8 25.1 25.2 24.6 25.2H22.5C22 25.2 21.6 24.8 21.6 24.3V18.45C21.6 16.95 20.9 16.05 19.65 16.05C18.45 16.05 17.7 16.95 17.7 18.45V24.3C17.7 24.8 17.3 25.2 16.8 25.2H14.7C14.2 25.2 13.8 24.8 13.8 24.3Z" />
      </g>
    </svg>
  );
}
