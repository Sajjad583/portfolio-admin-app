export type Provider = "google" | "github" | string;

export type AdminUser = {
  email: string;
  name?: string;
  avatar?: string;
  provider: Provider;
};

export type MessageStatus = "new" | "read" | "archived";
export type MailStatus = "pending" | "sent" | "failed" | "skipped";

export type Message = {
  _id: string;
  name: string;
  email: string;
  company?: string;
  website?: string;
  budget?: string;
  projectTypes?: string[];
  message?: string;
  meeting?: {
    type?: string;
    durationMin?: number;
    format?: string;
    startUtc?: string;
    visitorTz?: string;
  };
  status: MessageStatus;
  mail?: { status: MailStatus; error?: string; sentAt?: string };
  createdAt: string;
};

export type Stats = {
  unread: number;
  total: number;
  last30: number;
  mailFailed: number;
  content: number;
  latest: Message[];
};

export type MessageList = {
  items: Message[];
  total: number;
  unread: number;
  page: number;
  pages: number;
};

export type CollectionSummary = {
  key: string;
  label: string;
  page: string;
  description: string;
  count: number;
};

export type JsonObject = Record<string, unknown>;

export type ContentItem = {
  id: string;
  order: number;
  published: boolean;
  data: JsonObject;
  updatedAt: string;
};

export type CollectionDetail = {
  collection: string;
  label: string;
  page: string;
  description: string;
  items: ContentItem[];
};
