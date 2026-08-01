import { api } from "../lib/api";
import type { Sport, Team, VideoContent } from "../types";

export async function getVideos(): Promise<VideoContent[]> {
  return api<VideoContent[]>("/api/videos");
}

export async function getVideo(contentId: string): Promise<VideoContent | null> {
  try {
    return await api<VideoContent>(`/api/videos/${encodeURIComponent(contentId)}`);
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}

/** Extract a YouTube embed URL from a video's videoUrls (map or string). */
export function getYouTubeEmbedUrl(video: VideoContent | null): string | null {
  if (!video) return null;
  const raw =
    typeof video.videoUrls === "string"
      ? video.videoUrls
      : (video.videoUrls?.youtube ?? Object.values(video.videoUrls ?? {})[0]);
  if (!raw) return null;
  const match = raw.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([\w-]{11})/
  );
  const id = match?.[1];
  if (id) return `https://www.youtube.com/embed/${id}?autoplay=0&rel=0`;
  return raw;
}

export async function getSports(): Promise<Sport[]> {
  return api<Sport[]>("/api/sports");
}

export async function getTeams(): Promise<Team[]> {
  return api<Team[]>("/api/teams");
}
