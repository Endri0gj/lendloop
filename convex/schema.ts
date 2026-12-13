import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    subject: v.string(),
    name: v.string(),
    email: v.string(),
    trusted: v.boolean(),
  }).index("by_subject", ["subject"]),

  tools: defineTable({
    ownerId: v.string(),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    toolName: v.string(), // kept so history survives deleting the tool
    lenderId: v.string(),
    borrowerId: v.string(),
    startDate: v.string(), // YYYY-MM-DD (UTC)
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
    ),
  })
    .index("by_tool", ["toolId"])
    .index("by_lender", ["lenderId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status_end", ["status", "endDate"]),

  automationEvents: defineTable({
    key: v.string(),
    kind: v.union(
      v.literal("status_notification"),
      v.literal("overdue_reminder"),
      v.literal("workflow_failure"),
    ),
    loanId: v.optional(v.id("loans")),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.optional(v.string()),
    at: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"])
    .index("by_kind", ["kind"]),
});
