import React from "react";

export default function GarageIcon({
  className = "w-4 h-4",
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Garage building & roof */}
      <path d="M2 10.5 12 3l10 7.5" />
      <path d="M4 9.5V20a1 1 0 0 0 1 1h1v-8a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v8h1a1 1 0 0 0 1-1V9.5" />
      {/* Garage shutter line */}
      <path d="M8 14h8" />
      {/* Car parked inside garage */}
      <path d="M8.5 19v-1.5l1-2h5l1 2V19" />
      <path d="M8 19h8" />
      <circle cx="9.5" cy="20" r="0.75" />
      <circle cx="14.5" cy="20" r="0.75" />
    </svg>
  );
}
