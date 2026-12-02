
import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import "./styles/index.css";
import { initAnalytics } from './app/lib/analytics';

// The service worker (offline support / installable app) is generated and
// registered automatically by vite-plugin-pwa in production builds.

initAnalytics();

createRoot(document.getElementById("root")!).render(<App />);
