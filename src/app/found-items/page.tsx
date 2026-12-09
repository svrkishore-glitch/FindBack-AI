import { Suspense } from "react";
import { ItemDirectoryView } from "@/components/ItemDirectoryView";

export default function FoundItemsPage() {
  return (
    <Suspense fallback={null}>
      <ItemDirectoryView reportType="found" />
    </Suspense>
  );
}
