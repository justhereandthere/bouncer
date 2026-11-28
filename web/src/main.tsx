import "./styles.css";

import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "./pages/Landing.js";

const Pass = lazy(() => import("./pages/Pass.js"));
const Setup = lazy(() => import("./pages/Setup.js"));
const Doors = lazy(() => import("./pages/Doors.js"));
const Door = lazy(() => import("./pages/Door.js"));
const Lab = lazy(() => import("./pages/Lab.js"));
const Cover = lazy(() => import("./pages/Cover.js"));

function route() {
  const p = location.pathname.replace(/\/+$/, "") || "/";
  if (p === "/") return <Landing />;
  if (p === "/pass") return <Pass />;
  if (p === "/setup") return <Setup />;
  if (p === "/doors") return <Doors />;
  if (p === "/lab") return <Lab />;
  if (p === "/cover") return <Cover />;
  const door = p.match(/^\/door\/(\d{17,20})$/);
  if (door) return <Door guild={door[1]} />;
  return <Landing notFound />;
}

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
createRoot(root).render(
  <React.StrictMode>
    <Suspense fallback={<div style={{ minHeight: "100vh" }} />}>{route()}</Suspense>
  </React.StrictMode>,
);
