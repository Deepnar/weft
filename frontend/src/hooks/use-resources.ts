"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet, apiList, type ListParams } from "@/lib/api";
import type {
  AppNotification, AvailableFaculty, Batch, BatchDetail, Faculty, Instance, InstanceView, OverrideDetail,
  Overview, Profile, ProfileParameter, ProfileResource, Room, SiteOptions, StudentGroup, Subject, SubjectAssignment,
} from "@/lib/types";

// Query keys
export const qk = {
  rooms: (p: ListParams) => ["rooms", p] as const,
  faculty: (p: ListParams) => ["faculty", p] as const,
  groups: (p: ListParams) => ["groups", p] as const,
  subjects: (p: ListParams) => ["subjects", p] as const,
  allInstances: (p: ListParams) => ["instances", p] as const,
  profiles: (p: ListParams) => ["profiles", p] as const,
  assignments: (p: ListParams) => ["assignments", p] as const,
  profile: (id: number) => ["profile", id] as const,
  profileResources: (id: number) => ["profile", id, "resources"] as const,
  profileParameters: (id: number) => ["profile", id, "parameters"] as const,
  overrides: (id: number, resolved: boolean) => ["instance", id, "overrides", resolved] as const,
  availableFaculty: (id: number, p: Record<string, unknown>) => ["instance", id, "available-faculty", p] as const,
  notifications: (unreadOnly: boolean) => ["notifications", unreadOnly] as const,
  unreadCount: () => ["notifications", "unread-count"] as const,
};

// Resources
export function useRooms(params: ListParams) {
  return useQuery({ queryKey: qk.rooms(params), queryFn: () => apiList<Room>("/api/v1/rooms/", params) });
}
export function useFaculty(params: ListParams) {
  return useQuery({ queryKey: qk.faculty(params), queryFn: () => apiList<Faculty>("/api/v1/faculty/", params) });
}
export function useGroups(params: ListParams) {
  return useQuery({ queryKey: qk.groups(params), queryFn: () => apiList<StudentGroup>("/api/v1/groups/", params) });
}
export function useSubjects(params: ListParams) {
  return useQuery({ queryKey: qk.subjects(params), queryFn: () => apiList<Subject>("/api/v1/subjects/", params) });
}

// Timetables
export function useAllInstances(params: ListParams) {
  return useQuery({ queryKey: qk.allInstances(params), queryFn: () => apiList<Instance>("/api/v1/instances/", params) });
}
/** One timetable with names, grid and sibling options, in one request. */
export function useInstanceView(instanceId: number | null | undefined) {
  return useQuery({
    queryKey: ["instance", instanceId, "view"],
    queryFn: () => apiGet<InstanceView>(`/api/v1/instances/${instanceId}/view`),
    enabled: instanceId != null,
  });
}

/** What this installation offers and allows. */
export function useSiteOptions() {
  return useQuery({ queryKey: ["site-options"], queryFn: () => apiGet<SiteOptions>("/auth/options"), staleTime: Infinity });
}

export function useOverview() {
  return useQuery({ queryKey: ["instances", "overview"], queryFn: () => apiGet<Overview>("/api/v1/overview/") });
}

// Planning many classes together
const isRunning = (status?: string) => status === "PENDING" || status === "RUNNING";

export function useBatches() {
  return useQuery({
    queryKey: ["batches"],
    queryFn: () => apiList<Batch>("/api/v1/batches/", { limit: 20 }),
  });
}
export function useBatch(id: number) {
  return useQuery({
    queryKey: ["batches", id],
    queryFn: () => apiGet<BatchDetail>(`/api/v1/batches/${id}`),
    refetchInterval: (query) => (isRunning(query.state.data?.status) ? 500 : false),
  });
}

// Profiles
export function useProfiles(params: ListParams) {
  return useQuery({ queryKey: qk.profiles(params), queryFn: () => apiList<Profile>("/api/v1/profiles/", params) });
}

// Subject assignments (who teaches what to which group)
export function useAssignments(params: ListParams) {
  return useQuery({ queryKey: qk.assignments(params), queryFn: () => apiList<SubjectAssignment>("/api/v1/assignments/", params) });
}

// Profile detail (single profile + its resources/parameters)
export function useProfile(id: number | undefined) {
  return useQuery({
    queryKey: qk.profile(id ?? -1),
    queryFn: () => apiGet<Profile>(`/api/v1/profiles/${id}`),
    enabled: id != null,
  });
}
export function useProfileResources(profileId: number | undefined) {
  return useQuery({
    queryKey: qk.profileResources(profileId ?? -1),
    queryFn: () => apiGet<ProfileResource[]>(`/api/v1/profiles/${profileId}/resources`),
    enabled: profileId != null,
  });
}
export function useProfileParameters(profileId: number | undefined) {
  return useQuery({
    queryKey: qk.profileParameters(profileId ?? -1),
    queryFn: () => apiGet<ProfileParameter[]>(`/api/v1/profiles/${profileId}/parameters`),
    enabled: profileId != null,
  });
}

// Mid-year change loop (timetable_overrides, DD-026)
export function useOverrides(instanceId: number | undefined, resolved = false) {
  return useQuery({
    queryKey: qk.overrides(instanceId ?? -1, resolved),
    queryFn: () =>
      apiGet<OverrideDetail[]>(`/api/v1/instances/${instanceId}/overrides`, {
        resolved: resolved ? "true" : "false",
      }),
    enabled: instanceId != null,
  });
}
export function useAvailableFaculty(instanceId: number | undefined, params: ListParams | null) {
  return useQuery({
    queryKey: qk.availableFaculty(instanceId ?? -1, params ?? {}),
    queryFn: () =>
      apiGet<AvailableFaculty[]>(`/api/v1/instances/${instanceId}/overrides/available-faculty`, params ?? {}),
    enabled: instanceId != null && params != null,
  });
}

// In-app notifications (DD-027)
export function useNotifications(unreadOnly = false) {
  return useQuery({
    queryKey: qk.notifications(unreadOnly),
    queryFn: () =>
      apiGet<AppNotification[]>(`/api/v1/notifications`, {
        unread_only: unreadOnly ? "true" : "false",
        limit: 50,
      }),
  });
}
export function useUnreadCount() {
  return useQuery({
    queryKey: qk.unreadCount(),
    queryFn: () => apiGet<{ unread: number }>("/api/v1/notifications/unread-count"),
    refetchInterval: 60_000,
  });
}
