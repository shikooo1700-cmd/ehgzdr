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
      <path d="M3 9.5L12 3.5L21 9.5" />
      <path d="M17.5 5.5V7.2" />
      <path d="M6.8 11.4C6.8 9.6 8.2 8.7 9.6 8.7C10.5 8.7 11.3 9.2 12 9.8C12.7 9.2 13.5 8.7 14.4 8.7C15.8 8.7 17.2 9.6 17.2 11.4C17.2 13.8 16 15.8 15.5 18.6C15.2 20 14.6 21 13.7 21C12.9 21 12.6 19.3 12 19.3C11.4 19.3 11.1 21 10.3 21C9.4 21 8.8 20 8.5 18.6C8 15.8 6.8 13.8 6.8 11.4Z" />
      <path d="M12 12.6V16.2M10.2 14.4H13.8" />
    </svg>
  );
}
