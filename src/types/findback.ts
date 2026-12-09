export type ReportType = "lost" | "found";

export type ItemStatus = "open" | "matched" | "resolved" | "withdrawn";

export type ItemCategory =
  | "Electronics"
  | "Bags"
  | "IDs & Cards"
  | "Keys"
  | "Accessories"
  | "Documents"
  | "Other";

export type ContactMethod = "email" | "phone" | "campus_desk" | "other";

export type ClaimStatus = "pending" | "approved" | "rejected";

export interface PublicItem {
  id: string;
  report_type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  incident_at: string;
  image_path: string | null;
  status: ItemStatus;
  created_at: string;
  updated_at: string;
}

export interface OwnedItem extends PublicItem {
  owner_id: string;
}

export interface ItemPrivateDetails {
  id: string;
  item_id: string;
  owner_id: string;
  distinguishing_features: string;
  contact_method: ContactMethod;
  contact_value: string;
  created_at: string;
  updated_at: string;
}

export interface ClaimRecord {
  id: string;
  found_item_id: string;
  lost_item_id: string | null;
  claimant_id: string;
  proof_description: string;
  additional_message: string;
  status: ClaimStatus;
  created_at: string;
  updated_at: string;
}

export interface ApprovedClaimContact {
  contact_method: ContactMethod;
  contact_value: string;
}

export interface ItemAiAnalysis {
  item_id: string;
  model_name: string;
  detected_category: string;
  object_type: string;
  dominant_colors: string[];
  brand_model: string | null;
  distinctive_features: string[];
  summary: string;
  created_at?: string;
}

export interface VerificationQuestionItem {
  question: string;
  purpose: string;
}

export interface MatchEvidence {
  categoryScore: number;
  categoryReason: string;
  descriptionScore: number;
  descriptionReason: string;
  locationScore: number;
  locationReason: string;
  timeScore: number;
  timeReason: string;
  visualScore?: number;
  visualReason?: string;
}

export interface MatchCandidate {
  id: string;
  lostItem: PublicItem;
  foundItem: PublicItem;
  score: number;
  mode?: "ai_assisted" | "deterministic_fallback";
  evidence: MatchEvidence;
  explanation: string;
  visualSimilarityNote: string;
}

export interface ActivityEvent {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  category: "report" | "match" | "verification" | "recovery";
  href?: string;
}

export interface StatMetric {
  id: string;
  label: string;
  value: string;
  change: string;
  accent: "violet" | "cyan" | "emerald" | "amber";
}
