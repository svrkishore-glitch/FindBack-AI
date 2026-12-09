import { Suspense } from "react";
import { ItemDirectoryView } from "@/components/ItemDirectoryView";

export default function LostItemsPage() {
  return (
    <Suspense fallback={null}>
      <ItemDirectoryView reportType="lost" />
    </Suspense>
  );
}
