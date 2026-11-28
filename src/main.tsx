import "leaflet/dist/leaflet.css";
import "./styles.css";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { registerServiceWorker } from "./lib/pushClient";
import { installStandaloneViewportSync } from "./lib/standaloneViewport";

installStandaloneViewportSync();
registerServiceWorker().catch(() => {});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
