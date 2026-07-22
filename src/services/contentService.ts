import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";
import type { Sport, Team, VideoContent } from "../types";

function toVideo(id: string, data: Record<string, unknown>): VideoContent {
  return {
    contentId: (data.contentId as string) || (data.contenId as string) || id,
    title: (data.title as string) ?? "",
    description: (data.description as string) ?? "",
    duration: (data.duration as number) ?? 0,
    uploadDate: (data.uploadDate as VideoContent["uploadDate"]) ?? null,
    uploaderId: (data.uploaderId as string) ?? "",
    category: (data.category as string) ?? "",
    language: (data.language as string) ?? "",
    tags: (data.tags as string[]) ?? [],
    teams: (data.teams as string[]) ?? [],
    thumbnailUrl:
      typeof data.thumbnailUrl === "string"
        ? data.thumbnailUrl
        : ((data.thumbnailUrl as Record<string, string>)?.youtube ?? ""),
    averageRating: (data.averageRating as number) ?? 0,
    videoUrls: (data.videoUrls as VideoContent["videoUrls"]) ?? "",
    detailViews: (data.detailViews as number) ?? 0,
    isFeatured: (data.isFeatured as boolean) ?? false,
  };
}

export async function getVideos(): Promise<VideoContent[]> {
  const snap = await getDocs(collection(db, "videos"));
  return snap.docs.map((d) => toVideo(d.id, d.data()));
}

export async function getVideo(contentId: string): Promise<VideoContent | null> {
  const direct = await getDoc(doc(db, "videos", contentId));
  if (direct.exists()) return toVideo(direct.id, direct.data());
  // Fall back to scanning by contentId field (legacy docs)
  const all = await getVideos();
  return all.find((v) => v.contentId === contentId) ?? null;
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
  // Already an embed URL or unknown format — return as-is
  return raw;
}

export async function getSports(): Promise<Sport[]> {
  const snap = await getDocs(collection(db, "sports"));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: (data.id as string) || (data.idSport as string) || d.id,
      name: (data.name as string) || (data.strSport as string) || "",
      logoUrl: (data.logoUrl as string) || (data.strSportThumb as string) || "",
      description: (data.description as string) ?? "",
    };
  });
}

export async function getTeams(): Promise<Team[]> {
  const snap = await getDocs(collection(db, "teams"));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: (data.id as string) || (data.idTeam as string) || d.id,
      name: (data.name as string) || (data.strTeam as string) || "",
      logoUrl: (data.logoUrl as string) || (data.strTeamBadge as string) || "",
      sport: (data.sport as string) || (data.strSport as string) || "",
      country: (data.country as string) || (data.strCountry as string) || "",
      league: (data.league as string) || (data.strLeague as string) || "",
      description: (data.description as string) ?? "",
    };
  });
}
