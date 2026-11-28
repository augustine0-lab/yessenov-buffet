import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AdminPanel } from "./components/AdminPanel";
import "./index.css";

/** Tiny hash router: "#/admin" opens the staff panel, everything else is the site. */
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash.startsWith("#/admin") ? <AdminPanel /> : <App />;
}

createRoot(document.getElementById("root")!).render(
  
    <Root />
  
);
