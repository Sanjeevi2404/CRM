import type { Conversation, Contact, Tag } from "@/types";
import type { Department } from "@/contexts/department-context";

/**
 * Resolve which Department owns a WhatsApp channel (or conversation),
 * checking explicit `department_id` first and falling back to department
 * channel membership by `id` or `phone_number_id`.
 */
export function findDepartmentForChannel(
  departments: Department[],
  target?: {
    id?: string | null;
    channel_id?: string | null;
    phone_number_id?: string | null;
    department_id?: string | null;
  } | null,
): Department | null {
  if (!target || departments.length === 0) return null;
  if (target.department_id) {
    const byId = departments.find((d) => d.id === target.department_id);
    if (byId) return byId;
  }
  const channelId = target.channel_id ?? target.id;
  const phoneId = target.phone_number_id;
  if (!channelId && !phoneId) return null;
  return (
    departments.find((d) =>
      d.channels?.some(
        (ch) =>
          (channelId && ch.id === channelId) ||
          (phoneId && ch.phone_number_id === phoneId),
      ),
    ) ?? null
  );
}

/** Filter WhatsApp channels to those belonging to the selected department. */
export function filterChannelsByDepartment<
  T extends {
    id?: string | null;
    phone_number_id?: string | null;
    department_id?: string | null;
  },
>(channels: T[], departments: Department[], activeDepartmentId: string): T[] {
  if (activeDepartmentId === "all") return channels;
  if (activeDepartmentId === "none") return [];
  return channels.filter(
    (ch) => findDepartmentForChannel(departments, ch)?.id === activeDepartmentId,
  );
}

/** Check whether a WhatsApp conversation belongs to the active department. */
export function isConversationInDepartment(
  conv: Conversation,
  activeDepartmentId: string,
  activeDepartment: Department | null,
): boolean {
  if (activeDepartmentId === "all") return true;
  if (!activeDepartment) return false;
  const deptChannelIds = new Set(
    activeDepartment.channels?.map((ch) => ch.id) || [],
  );
  const deptPhoneIds = new Set(
    activeDepartment.channels?.map((ch) => ch.phone_number_id) || [],
  );
  return (
    (conv as Conversation & { department_id?: string | null }).department_id ===
      activeDepartmentId ||
    Boolean(conv.channel_id && deptChannelIds.has(conv.channel_id)) ||
    Boolean(conv.phone_number_id && deptPhoneIds.has(conv.phone_number_id))
  );
}

/**
 * Conversation select that embeds the contact plus its tags, so the Inbox
 * can filter conversations by contact tag without a second round-trip.
 * `contact_tags(tags(*))` returns the join rows; {@link normalizeConversation}
 * flattens them onto `contact.tags`.
 */
export const CONVERSATION_SELECT =
  "*, contact:contacts(*, contact_tags(tags(*)))";

/** Raw shape returned by {@link CONVERSATION_SELECT} before flattening. */
type RawContact = Contact & { contact_tags?: { tags: Tag | null }[] };
type RawConversation = Omit<Conversation, "contact"> & {
  contact?: RawContact | null;
};

/**
 * Flatten the embedded `contact_tags(tags(*))` join into `contact.tags`.
 * Safe to call on rows fetched with {@link CONVERSATION_SELECT}; a row with
 * no contact (e.g. a freshly-inserted conversation) passes through untouched.
 */
export function normalizeConversation(raw: RawConversation): Conversation {
  const rawContact = raw.contact;
  if (!rawContact) return raw as Conversation;

  const { contact_tags, ...contact } = rawContact;
  return {
    ...raw,
    contact: {
      ...contact,
      tags: (contact_tags ?? [])
        .map((ct) => ct.tags)
        .filter((t): t is Tag => t != null),
    },
  };
}

export function normalizeConversations(
  rows: RawConversation[],
): Conversation[] {
  return rows.map(normalizeConversation);
}

export interface ContactFilters {
  /** Tag ids; a conversation matches if its contact has ANY of them (OR). */
  tagIds: string[];
  /** Exact company match, or null for no company filter. */
  company: string | null;
}

/**
 * Whether a conversation passes the contact-based Inbox filters (issue #272).
 * Empty `tagIds` and null `company` are no-ops, so the default (no filters)
 * always matches. Tags use OR logic, consistent with Broadcast audiences.
 */
export function matchesContactFilters(
  conversation: Conversation,
  { tagIds, company }: ContactFilters,
): boolean {
  if (tagIds.length > 0) {
    const contactTagIds = conversation.contact?.tags ?? [];
    if (!contactTagIds.some((t) => tagIds.includes(t.id))) return false;
  }

  if (company !== null && conversation.contact?.company?.trim() !== company) {
    return false;
  }

  return true;
}
