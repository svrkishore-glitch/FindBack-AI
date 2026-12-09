import type { ContactMethod, ItemCategory, ReportType } from "@/types/findback";

export const ITEM_CATEGORIES: ItemCategory[] = [
  "Electronics",
  "Bags",
  "IDs & Cards",
  "Keys",
  "Accessories",
  "Documents",
  "Other",
];

export const CONTACT_METHODS: Array<{ value: ContactMethod; label: string }> = [
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone / SMS" },
  { value: "campus_desk", label: "Campus Security / Info Desk" },
  { value: "other", label: "Other" },
];

export interface ReportFormInput {
  reportType: ReportType;
  title: string;
  category: ItemCategory | "";
  description: string;
  location: string;
  incidentAt: string;
  distinguishingFeatures?: string;
  contactMethod?: ContactMethod;
  contactValue?: string;
}

export interface ReportValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ReportFormInput, string>>;
}

export function validateReportForm(
  input: ReportFormInput
): ReportValidationResult {
  const errors: Partial<Record<keyof ReportFormInput, string>> = {};

  const title = input.title.trim();
  if (title.length < 2 || title.length > 140) {
    errors.title = "Item title must be between 2 and 140 characters.";
  }

  if (!input.category || !ITEM_CATEGORIES.includes(input.category)) {
    errors.category = "Please select a valid category.";
  }

  const description = input.description.trim();
  if (description.length < 5 || description.length > 2000) {
    errors.description = "Description must be between 5 and 2000 characters.";
  }

  const location = input.location.trim();
  if (location.length < 2 || location.length > 200) {
    errors.location = "Location must be between 2 and 200 characters.";
  }

  if (!input.incidentAt || Number.isNaN(Date.parse(input.incidentAt))) {
    errors.incidentAt = "Please provide a valid date and time.";
  }

  if (input.reportType === "found") {
    const features = (input.distinguishingFeatures ?? "").trim();
    if (features.length < 3 || features.length > 1000) {
      errors.distinguishingFeatures =
        "Provide at least 3 characters of private distinguishing features for ownership verification.";
    }

    const contactValue = (input.contactValue ?? "").trim();
    if (contactValue.length < 2 || contactValue.length > 200) {
      errors.contactValue =
        "Provide private contact details (released only after claim approval).";
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
