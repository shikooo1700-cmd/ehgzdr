interface ClinicManagementIconProps {
  className?: string;
}

export function ClinicManagementIcon({ className = 'h-4 w-4' }: ClinicManagementIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="4" y="3.5" width="11.5" height="16.5" rx="2" stroke="#DC2626" />
      <path d="M7 3.5V20" stroke="#94A3B8" />
      <path d="M10.5 6.8V10.2M8.8 8.5H12.2" stroke="#DC2626" />
      <path d="M8.5 12.8H13.2M8.5 15.2H13.2M8.5 17.5H11.8" stroke="#94A3B8" />
      <path d="M16 8.5V12C16 13.7 17.2 15 18.8 15C20.4 15 21.5 13.7 21.5 12V8.5" stroke="#334155" />
      <path d="M18.8 15V17.8C18.8 19.2 17.7 20.2 16.3 20.2H14.8" stroke="#334155" />
      <circle cx="13.5" cy="14.5" r="1.4" fill="#DC2626" stroke="#334155" />
    </svg>
  );
}
