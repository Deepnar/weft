import type { Metadata } from "next";
import { CopyCode } from "@/components/site/CopyCode";
import { Reading } from "@/components/site/Reading";
import { REPO } from "@/lib/site";

export const metadata: Metadata = { title: "Run it yourself", description: "Host the open-source timetable generator on your own computer or server, with two commands." };

export default function InstallPage() {
  return (
    <Reading
      path="/install"
      narrow="Your own"
      wide="loom"
      lead="The same Weft, on your own computer or on a server of your college. Nothing leaves it."
      sections={[
        {
          id: "start", title: "Start it",
          body: (
            <>
              <p>You need <a href="https://docs.docker.com/get-docker/" className="link">Docker</a>. In an empty folder:</p>
              <CopyCode className="mt-4" code={"curl -fsSLO https://raw.githubusercontent.com/Deepnar/weft/main/docker-compose.yml\ndocker compose up"} />
              <p className="mt-4">Then open <strong>http://localhost:3000</strong> and create your college. The first start takes a few minutes, because it downloads everything.</p>
            </>
          ),
        },
        {
          id: "stop", title: "Stop, update, remove",
          body: (
            <>
              <p>Stop it with Ctrl+C. Your data stays. To get the newest version:</p>
              <CopyCode className="mt-4" code={"docker compose pull && docker compose up"} />
              <p className="mt-4">This removes it together with everything you entered:</p>
              <CopyCode className="mt-4" code={"docker compose down --volumes"} />
            </>
          ),
        },
        {
          id: "server", title: "For a whole college",
          body: (
            <p>
              On a server it needs its own address, HTTPS, a secret key and backups. The{" "}
              <a href={`${REPO}/blob/main/documentation/hosting.md`} className="link">hosting page</a> lists each step, also for
              free services that ask for no card.
            </p>
          ),
        },
      ]}
    />
  );
}
