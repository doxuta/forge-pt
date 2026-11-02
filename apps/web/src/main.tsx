import "./styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { requestPersistentStorage } from "./data/db.ts";
import { lang } from "./lib/i18n.ts";
import { keepFocusOnButtons, selectNumberOnFocus, trackKeyboard } from "./lib/selectNumber.ts";
import { createAppRouter } from "./router.ts";

// Read by VoiceOver and by the system's hyphenation and spell check.
document.documentElement.lang = lang();
void requestPersistentStorage();
selectNumberOnFocus(document);
keepFocusOnButtons(document);
trackKeyboard(window);

// iOS scrolls the whole window to bring a focused field above the keyboard and leaves it there
// once the keyboard closes, pushing the sticky Navbar ("Quay lại") off screen. The app scrolls
// inside Konsta's Page, never the window, so put the window back when a field loses focus.
document.addEventListener("focusout", () => {
  if (window.scrollY !== 0) window.scrollTo(0, 0);
});

const queryClient = new QueryClient();
const router = createAppRouter(queryClient);
const root = document.getElementById("root");
if (!root) throw new Error("#root missing from index.html");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
