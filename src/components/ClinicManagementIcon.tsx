interface ClinicManagementIconProps {
  className?: string;
}

export function ClinicManagementIcon({ className = 'h-4 w-4' }: ClinicManagementIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M9 4.5H13.5V8.5H17.5V10.5" />
      <path d="M9 4.5V8.5H4.5V13.5H9V19.5H13.5V15.5" />
      <rect x="13" y="10" width="8" height="8.5" rx="2" />
      <path d="M15.2 8.8V10.5M18.8 8.8V10.5" />
      <path d="M15.2 14.4L16.5 15.7L19 13" />
    </svg>
  );
}
