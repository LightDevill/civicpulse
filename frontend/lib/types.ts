// Shared contract with the Flask backend — keep in sync with
// backend/civicpulse/model.py.

export type IssueCategory =
  | "Infrastructure"
  | "Sanitation"
  | "Utilities"
  | "Public Safety"
  | "Transportation"
  | "Environment"
  | "Other"

export type Priority = "Low" | "Medium" | "High" | "Critical"

export type IssueStatus = "Submitted" | "Triaged" | "In Progress" | "Resolved"

export type Department =
  | "Public Works Department"
  | "Sanitation Bureau"
  | "Water Utilities"
  | "Electrical Services"
  | "Transportation Department"
  | "Parks and Environment"
  | "General Administration"

export interface Profile {
  id: string
  email: string
  role: "citizen" | "admin"
  displayName?: string
}

export interface Report {
  id: string
  reportedBy: string
  title: string
  description: string
  imageUrl?: string | null
  transcript?: string | null
  latitude?: number | null
  longitude?: number | null
  neighborhood: string
  category: IssueCategory
  priority: Priority
  severityScore: number
  department: Department
  aiSummary: string
  aiReasoning: string
  recommendedAction: string
  estResponseTime: string
  status: IssueStatus
  createdAt: string
  updatedAt: string
  upvotes: number
  fieldNotes?: string | null
  notificationLog?: string[]
}

export interface TriageResult {
  category: IssueCategory
  priority: Priority
  severityScore: number
  department: Department
  aiSummary: string
  aiReasoning: string
  recommendedAction: string
  estResponseTime: string
  engine: string
}

export interface Metrics {
  total: number
  open: number
  resolved: number
  critical: number
  byStatus: Record<string, number>
  byCategory: Record<string, number>
  byPriority: Record<string, number>
  byDepartment: Record<string, number>
}

export const CATEGORIES: IssueCategory[] = [
  "Infrastructure", "Sanitation", "Utilities", "Public Safety",
  "Transportation", "Environment", "Other",
]

export const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Critical"]

export const STATUSES: IssueStatus[] = ["Submitted", "Triaged", "In Progress", "Resolved"]

export const DEPARTMENTS: Department[] = [
  "Public Works Department", "Sanitation Bureau", "Water Utilities",
  "Electrical Services", "Transportation Department", "Parks and Environment",
  "General Administration",
]
