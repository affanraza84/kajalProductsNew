import { GlobalSpinner } from "../components/ui/GlobalSpinner";

export default function AdminLoading() {
  return (
    <div className="py-24 flex items-center justify-center">
      <GlobalSpinner size="lg" label="Loading admin workspace..." />
    </div>
  );
}
