import { api } from "../lib/api";
import type { Room, VideoContent } from "../types";

export interface AdminLibraryItem {
  video: VideoContent;
  room: Room | null;
}

export async function getAdminLibrary(): Promise<AdminLibraryItem[]> {
  return api<AdminLibraryItem[]>("/api/admin/library");
}

export async function publishEmbed(input: {
  url: string;
  title: string;
  category: "Football" | "Cricket";
}): Promise<AdminLibraryItem> {
  return api<AdminLibraryItem>("/api/admin/embeds", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
