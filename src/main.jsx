import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import PathPickr from "./PathPickr.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <PathPickr />
  </StrictMode>
);
