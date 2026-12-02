import { useSyncExternalStore } from "react";
import type {
  BinderItemsStatusRequest,
  BinderItemsStatusResponse,
  OutlineReadingsRequest,
  OutlineReadingsResponse,
} from "@scholarkit/contracts";

/**
 * Writing to Binder from Outline: adding a course's readings to a binder
 * (POST /api/outline/readings), and setting an item to Processed when its
 * reading is done (POST /api/binders/items/status). The browser and the
 * desktop app hand over their server once someone is signed in; without
 * it, Outline doesn't offer either.
 */
export interface BinderWriter {
  addReadings(request: OutlineReadingsRequest): Promise<OutlineReadingsResponse>;
  setStatus(
    items: BinderItemsStatusRequest["items"],
  ): Promise<BinderItemsStatusResponse>;
}

let writer: BinderWriter | null = null;
const listeners = new Set<() => void>();

export function setBinderWriter(next: BinderWriter | null) {
  writer = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The way to write to Binder, while someone is signed in. */
export const useBinderWriter = () =>
  useSyncExternalStore(
    subscribe,
    () => writer,
    () => writer,
  );

/** Writing to Binder through the app's server. */
export const serverBinderWriter = (server: {
  addReadings: BinderWriter["addReadings"];
  setBinderStatus: BinderWriter["setStatus"];
}): BinderWriter => ({
  addReadings: (request) => server.addReadings(request),
  setStatus: (items) => server.setBinderStatus(items),
});
