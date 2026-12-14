import { GlobalSpinner } from "./components/ui/GlobalSpinner";

export default function Loading() {
  return (
    <GlobalSpinner
      size="lg"
      fullScreen
      label="Preparing your freshly baked experience..."
    />
  );
}
