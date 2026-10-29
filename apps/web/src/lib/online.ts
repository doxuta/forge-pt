import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

// Never navigator.onLine: the installed iOS app reads false there while the network works. TanStack
// Query's flag starts true and flips only on the window's "online"/"offline" events, so a request
// that really fails is what tells a card it is offline. Arrow wrappers: isOnline reads a private field.
const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);

/** True unless an "offline" event came after the last "online" one. */
export const isOnline = (): boolean => onlineManager.isOnline();

/** isOnline() as React state, re-rendering on the online/offline events. */
export const useOnline = (): boolean => useSyncExternalStore(subscribe, isOnline, () => true);
