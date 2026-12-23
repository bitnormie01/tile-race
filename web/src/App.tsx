import { useEffect, useState } from "react";
import { Demo } from "./components/Demo.tsx";
import { Home } from "./components/Home.tsx";
import { IdentityBar } from "./components/IdentityBar.tsx";
import { JobView } from "./components/JobView.tsx";
import { NewJob } from "./components/NewJob.tsx";
import { useIdentity } from "./identity.ts";

/** Hash routes work on any static host. */
function useRoute(): string {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const change = () => setRoute(location.hash);
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  return route.replace(/^#\/?/, "");
}

export function App() {
  const identity = useIdentity();
  const route = useRoute();
  const job = /^job\/(\d{1,19})$/.exec(route)?.[1];
  return (
    <>
      <nav className="top">
        <a href="#/" className="brand">
          <img src="./favicon.svg" alt="" width={22} height={22} /> Tile Race
        </a>
        <a href="#/demo">Demo</a>
        <a href="#/new">New job</a>
        <span className="net">Stellar Testnet</span>
      </nav>
      <IdentityBar identity={identity} />
      <main>
        {job ? (
          <JobView key={job} id={BigInt(job)} identity={identity} />
        ) : route === "new" ? (
          <NewJob identity={identity} />
        ) : route === "demo" ? (
          <Demo identity={identity} />
        ) : (
          <Home />
        )}
      </main>
    </>
  );
}
