import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AdminPanel } from "./components/AdminPanel";
import { CourierPanel } from "./components/CourierPanel";
import { DefenseDirector } from "./components/DefenseDirector";
import { KitchenDisplay } from "./components/KitchenDisplay";
import { PickupBoard } from "./components/PickupBoard";
import { registerServiceWorker } from "./lib/pwa";
import { installStandaloneApi, isStandaloneMode } from "./lib/standaloneApi";
import "./index.css";

if (isStandaloneMode()) {
  installStandaloneApi();
}
void registerServiceWorker();

/** Tiny hash router: "#/admin", "#/board", "#/kitchen", "#/courier", otherwise main site. */
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const view = hash.startsWith("#/admin") ? (
    <AdminPanel />
  ) : hash.startsWith("#/board") ? (
    <PickupBoard />
  ) : hash.startsWith("#/kitchen") ? (
    <KitchenDisplay />
  ) : hash.startsWith("#/courier") ? (
    <CourierPanel />
  ) : (
    <App />
  );
  return (
    <>
      {view}
      <DefenseDirector />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  
    <Root />
  
);
