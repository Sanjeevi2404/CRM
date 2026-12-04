import { describe, it, expect } from "vitest";
import {
  filterChannelsByDepartment,
  findDepartmentForChannel,
  isConversationInDepartment,
  matchesContactFilters,
  normalizeConversation,
} from "./conversations";
import type { Department } from "@/contexts/department-context";
import type { Conversation } from "@/types";

function makeConversation(
  contact: Partial<Conversation["contact"]> | null,
): Conversation {
  return {
    id: "c1",
    user_id: "u1",
    contact_id: "ct1",
    status: "open",
    unread_count: 0,
    created_at: "",
    updated_at: "",
    contact: contact
      ? {
          id: "ct1",
          user_id: "u1",
          account_id: "a1",
          phone: "123",
          created_at: "",
          updated_at: "",
          ...contact,
        }
      : undefined,
  };
}

const tag = (id: string, name = id) => ({
  id,
  user_id: "u1",
  name,
  color: "#fff",
  created_at: "",
});

describe("matchesContactFilters", () => {
  it("matches everything when no filters are set", () => {
    const conv = makeConversation({ company: "Acme", tags: [tag("t1")] });
    expect(matchesContactFilters(conv, { tagIds: [], company: null })).toBe(
      true,
    );
    expect(makeConversation(null)).toBeDefined();
    expect(
      matchesContactFilters(makeConversation(null), {
        tagIds: [],
        company: null,
      }),
    ).toBe(true);
  });

  it("uses OR logic across tags", () => {
    const conv = makeConversation({ tags: [tag("t1"), tag("t2")] });
    expect(
      matchesContactFilters(conv, { tagIds: ["t2", "t9"], company: null }),
    ).toBe(true);
    expect(
      matchesContactFilters(conv, { tagIds: ["t9"], company: null }),
    ).toBe(false);
  });

  it("excludes conversations whose contact has no tags when a tag filter is active", () => {
    const conv = makeConversation({ tags: [] });
    expect(
      matchesContactFilters(conv, { tagIds: ["t1"], company: null }),
    ).toBe(false);
    expect(
      matchesContactFilters(makeConversation(null), {
        tagIds: ["t1"],
        company: null,
      }),
    ).toBe(false);
  });

  it("matches company exactly, trimming whitespace", () => {
    const conv = makeConversation({ company: "  Acme  " });
    expect(
      matchesContactFilters(conv, { tagIds: [], company: "Acme" }),
    ).toBe(true);
    expect(
      matchesContactFilters(conv, { tagIds: [], company: "Other" }),
    ).toBe(false);
  });

  it("requires both tag and company to match when both are set (AND across facets)", () => {
    const conv = makeConversation({ company: "Acme", tags: [tag("t1")] });
    expect(
      matchesContactFilters(conv, { tagIds: ["t1"], company: "Acme" }),
    ).toBe(true);
    expect(
      matchesContactFilters(conv, { tagIds: ["t1"], company: "Other" }),
    ).toBe(false);
    expect(
      matchesContactFilters(conv, { tagIds: ["tX"], company: "Acme" }),
    ).toBe(false);
  });
});

describe("normalizeConversation", () => {
  it("flattens embedded contact_tags into contact.tags", () => {
    const raw = {
      id: "c1",
      user_id: "u1",
      contact_id: "ct1",
      status: "open" as const,
      unread_count: 0,
      created_at: "",
      updated_at: "",
      contact: {
        id: "ct1",
        user_id: "u1",
        account_id: "a1",
        phone: "123",
        created_at: "",
        updated_at: "",
        contact_tags: [{ tags: tag("t1", "VIP") }, { tags: null }],
      },
    };
    const normalized = normalizeConversation(raw);
    expect(normalized.contact?.tags).toEqual([tag("t1", "VIP")]);
    // The raw join key is dropped from the flattened contact.
    expect(
      (normalized.contact as unknown as Record<string, unknown>).contact_tags,
    ).toBeUndefined();
  });

  it("passes through a conversation with no contact", () => {
    const raw = {
      id: "c1",
      user_id: "u1",
      contact_id: "ct1",
      status: "open" as const,
      unread_count: 0,
      created_at: "",
      updated_at: "",
      contact: null,
    };
    // A contactless row passes through untouched (consumers use `?.`).
    expect(normalizeConversation(raw).contact).toBeNull();
  });
});

describe("department channel and conversation scoping", () => {
  const departments: Department[] = [
    {
      id: "dept-sales",
      account_id: "a1",
      name: "Sales",
      color: "#10b981",
      member_count: 1,
      created_at: "",
      updated_at: "",
      channels: [
        {
          id: "ch-sales",
          channel_name: "Do365 Primary",
          phone_number_id: "pn-sales",
          is_default: true,
        },
      ],
    },
    {
      id: "dept-billing",
      account_id: "a1",
      name: "Billing",
      color: "#3b82f6",
      member_count: 1,
      created_at: "",
      updated_at: "",
      channels: [
        {
          id: "ch-bill-1",
          channel_name: "Test Number",
          phone_number_id: "pn-bill-1",
          is_default: false,
        },
        {
          id: "ch-bill-2",
          channel_name: "Test Number",
          phone_number_id: "pn-bill-2",
          is_default: false,
        },
      ],
    },
  ];

  const channels = [
    { id: "ch-sales", phone_number_id: "pn-sales", department_id: "dept-sales" },
    { id: "ch-bill-1", phone_number_id: "pn-bill-1", department_id: null },
    { id: "ch-bill-2", phone_number_id: "pn-bill-2", department_id: "dept-billing" },
  ];

  it("resolves channel department via department_id or linked department channels", () => {
    expect(findDepartmentForChannel(departments, channels[0])?.name).toBe("Sales");
    expect(findDepartmentForChannel(departments, channels[1])?.name).toBe("Billing");
    expect(findDepartmentForChannel(departments, { id: "unknown" })).toBeNull();
  });

  it("returns all channels for 'all' and only matching department channels when filtered", () => {
    expect(filterChannelsByDepartment(channels, departments, "all")).toHaveLength(3);
    expect(filterChannelsByDepartment(channels, departments, "dept-sales")).toEqual([
      channels[0],
    ]);
    expect(filterChannelsByDepartment(channels, departments, "dept-billing")).toHaveLength(2);
    expect(filterChannelsByDepartment(channels, departments, "none")).toEqual([]);
  });

  it("scopes conversations to the active department", () => {
    const salesConv = { ...makeConversation(null), phone_number_id: "pn-sales" };
    const billingConv = { ...makeConversation(null), channel_id: "ch-bill-1" };
    expect(isConversationInDepartment(salesConv, "all", null)).toBe(true);
    expect(isConversationInDepartment(salesConv, "dept-sales", departments[0])).toBe(true);
    expect(isConversationInDepartment(billingConv, "dept-sales", departments[0])).toBe(false);
    expect(isConversationInDepartment(salesConv, "none", null)).toBe(false);
  });
});
