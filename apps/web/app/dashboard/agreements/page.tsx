import { Suspense } from "react";
import { AgreementAnalyzer } from "../../../features/agreements/agreement-analyzer";

export default function AgreementsPage() {
  return (
    <Suspense fallback={null}>
      <AgreementAnalyzer />
    </Suspense>
  );
}
