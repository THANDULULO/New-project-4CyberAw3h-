export function RouteFallback({ label }: { label: string }) {
  return (
    <div className="route-loading" role="status">
      {label}
    </div>
  );
}
