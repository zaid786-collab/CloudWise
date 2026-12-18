import React from "react";

export function CloudWiseMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#315C48" />
      <path
        d="M11.2 23.5h13.1a4.2 4.2 0 0 0 .58-8.36A5.6 5.6 0 0 0 14.05 13.7a3.9 3.9 0 0 0-2.85 9.8Z"
        stroke="#F5F2E9"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 26.8c3.6-1.5 9.8-1.5 14 0"
        stroke="#D98B55"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
